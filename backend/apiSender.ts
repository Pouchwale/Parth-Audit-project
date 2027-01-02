// THE DCRS API'S SENDER (REQUIREMENTS §501): for every working DCRS API key that has the other app's address, the Scores
// API program sends each ticked submodule there, the way OneDesk CRM sends (the owner's "API master prompt").
//
//   * 2 minutes after the program starts, then every 10 minutes, and when the super admin presses Send now.
//   * Each submodule is read through the same reader as its GET route (backend/dcrsApi.ts), its `revision` is the SHA-256
//     of that data's JSON with the keys in a fixed order, and only a submodule whose revision the other app has not
//     confirmed is sent, whole.
//   * Before any data leaves (after every start, every failure and every change of key, address or submodules) the
//     connection is proved: a test message with a deliberately WRONG key must be refused (401 or 403), then a test message
//     with the right key must be confirmed.
//   * A message counts as taken only when the reply is HTTP 2xx JSON repeating its id (or "test") and revision; anything
//     else, even a 200 web page, is not taken. 30 s timeout, redirects never followed, at most 64 KB of a reply read,
//     one run per key at a time. On any problem the run stops, the reason is kept in plain words for the page, and the
//     next run tries again; nothing is lost.
//   * `sequence` only goes up: the larger of the last one + 1 and the time in milliseconds, saved BEFORE sending.
//
// Its state (per key: a hash of the address, the last sequence, each submodule's confirmed revision; and when each key was
// last used) is a file of the program's own folder, written whole to a temporary file and renamed over the old one. A new
// address forgets the confirmed revisions (everything goes again) but keeps the sequence going up.
//
// The full key comes from its seal in the key list (backend/dcrsApiKeys.ts); it is sent only as X-API-Key to the saved
// address and never logged. createSenderControl() is the program's second, local-only port (never tunnelled), which DCRS's
// server asks for the page's sending status and Send now.
import crypto from "node:crypto";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import express, { type Express, type Request, type Response } from "express";
import { API_KEY_PREFIX, API_SOURCE, scopeById } from "../frontend/src/data/apiScopes.ts";
import { apiKeyState, unseal, type ApiKey } from "./dcrsApiKeys.ts";
import type { ReadScope } from "./dcrsApi.ts";
import { isBrokenKitList, parseKitList } from "./developerKitKeys.ts";

export const FIRST_RUN_MS = 2 * 60_000;
export const EVERY_MS = 10 * 60_000;
const TIMEOUT_MS = 30_000;
const MOST_REPLY_BYTES = 64 * 1024;
const USED_SAVED_EVERY_MS = 60_000;

export const WHY = {
  refusedKey: "The other app refused the API key. Both apps must have the same key.",
  wrongKeyAccepted: "The other app accepted a wrong API key, so nothing was sent. It must answer 401.",
  webPage: "This address opens a web page, not the place that receives data.",
  notHere: "The other app does not take data at this address.",
  noAnswer: "The other app did not answer in 30 seconds.",
  notConfirmed: "The other app did not confirm it, so it will be sent again.",
  redirect: "This address sends DCRS on to another address. Redirects are not followed, so the key cannot go elsewhere: save the final address.",
  unreachable: "The other app could not be reached at this address.",
  locked: "The saved key cannot be unlocked on this PC (the file api-key-secret is missing or changed). Make a new key.",
} as const;

interface KeyState {
  addressHash: string;
  sequence: number;
  confirmed: Record<string, { revision: string; at: string }>;
  lastTriedAt: string | null;
  lastOkAt: string | null;
  problem: string | null;
  confirmedCount: number;
  waitingCount: number;
}
interface SenderState {
  keys: Record<string, KeyState>;
  lastUsed: Record<string, string>;
}

export interface KeySendStatus {
  /** true: the last run worked; false: it stopped on `problem`; null: not tried yet. */
  working: boolean | null;
  sending: boolean;
  lastTriedAt: string | null;
  lastOkAt: string | null;
  confirmed: number;
  waiting: number;
  problem: string | null;
  lastUsedAt: string | null;
}
export interface SenderStatus {
  /** The key list is stored but cannot be read, or the database did not answer: no key works. */
  listBroken: boolean;
  keys: Record<string, KeySendStatus>;
}

export interface SenderDeps {
  kitList: () => Promise<string | null>;
  readScope: ReadScope;
  /** The seal's secret (the DCRS folder's backend/data/api-key-secret), or null when it is missing. */
  secret: () => Buffer | null;
  stateFile: string;
  now?: () => number;
  log?: (line: string) => void;
  timeoutMs?: number;
}

export interface Sender {
  runAll(): Promise<void>;
  /** Send now for one key: its status after the run, or null when there is no such working key with an address. */
  runKey(id: string): Promise<KeySendStatus | null>;
  status(): Promise<SenderStatus>;
  used(keyId: string): void;
  /** Starts the timer (2 minutes, then every 10); the function it gives back stops it. */
  start(): () => void;
}

const sha256 = (s: string): string => crypto.createHash("sha256").update(s).digest("hex");

/** JSON with every object's keys in a fixed order, so the same data always gives the same revision. */
export function stableJson(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stableJson).join(",")}]`;
  if (v && typeof v === "object")
    return `{${Object.keys(v)
      .sort()
      .filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${stableJson((v as Record<string, unknown>)[k])}`)
      .join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
export const revisionOf = (data: unknown): string => sha256(stableJson(data));

type Reply = { status: number; type: string; text: string } | { failed: "timeout" | "unreachable" };

const isPage = (r: { type: string; text: string }): boolean => /html/i.test(r.type) || /^\s*</.test(r.text);
const json = (text: string): Record<string, unknown> | null => {
  try {
    const o = JSON.parse(text);
    return o && typeof o === "object" ? (o as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

/** Why a reply is not the one wanted, in the page's words. */
function reasonFor(reply: Reply, rightKey: boolean): string {
  if ("failed" in reply) return reply.failed === "timeout" ? WHY.noAnswer : WHY.unreachable;
  const s = reply.status;
  if (s >= 300 && s < 400) return WHY.redirect;
  if (s === 404 || s === 405) return WHY.notHere;
  if (isPage(reply)) return WHY.webPage;
  if ((s === 401 || s === 403) && rightKey) return WHY.refusedKey;
  if (s >= 200 && s < 300) return rightKey ? WHY.notConfirmed : WHY.wrongKeyAccepted;
  if (s >= 500) return `The other app had a problem (HTTP ${s}). It will be tried again in 10 minutes.`;
  return `The other app turned the message down (HTTP ${s}).`;
}

async function post(address: string, key: string, message: unknown, timeoutMs: number): Promise<Reply> {
  try {
    const res = await fetch(address, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-API-Key": key },
      body: JSON.stringify(message),
      redirect: "manual",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const chunks: Buffer[] = [];
    let size = 0;
    const reader = res.body?.getReader();
    if (reader) {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(Buffer.from(value));
        size += value.byteLength;
        if (size >= MOST_REPLY_BYTES) {
          await reader.cancel().catch(() => undefined);
          break;
        }
      }
    }
    return { status: res.status, type: res.headers.get("content-type") ?? "", text: Buffer.concat(chunks).subarray(0, MOST_REPLY_BYTES).toString("utf-8") };
  } catch (err) {
    const name = (err as { name?: string })?.name;
    return { failed: name === "TimeoutError" || name === "AbortError" ? "timeout" : "unreachable" };
  }
}

class Stop extends Error {}

export function createSender(deps: SenderDeps): Sender {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((line: string) => console.log(line));
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;
  const running = new Set<string>();
  /** What was proved for each key since the program started: the key, its address and its submodules. */
  const proved = new Map<string, string>();
  const usedSavedAt = new Map<string, number>();

  let state: SenderState = { keys: {}, lastUsed: {} };
  try {
    if (existsSync(deps.stateFile)) {
      const o = JSON.parse(readFileSync(deps.stateFile, "utf-8")) as Partial<SenderState>;
      state = { keys: o.keys && typeof o.keys === "object" ? o.keys : {}, lastUsed: o.lastUsed && typeof o.lastUsed === "object" ? o.lastUsed : {} };
    }
  } catch (err) {
    log(`[dcrs api sender] the state file could not be read, starting afresh: ${err instanceof Error ? err.message : String(err)}`);
  }

  const save = (): void => {
    const tmp = `${deps.stateFile}.tmp`;
    writeFileSync(tmp, JSON.stringify(state, null, 1), { mode: 0o600 });
    renameSync(tmp, deps.stateFile);
  };
  const iso = (): string => new Date(now()).toISOString();

  const stateOf = (k: ApiKey): KeyState => {
    const addressHash = sha256(k.address ?? "");
    let st = state.keys[k.id];
    if (!st) st = state.keys[k.id] = { addressHash, sequence: 0, confirmed: {}, lastTriedAt: null, lastOkAt: null, problem: null, confirmedCount: 0, waitingCount: k.scopes.length };
    if (st.addressHash !== addressHash) {
      st.addressHash = addressHash;
      st.confirmed = {};
    }
    return st;
  };

  /** The next sequence, saved before it is used, so a restart can never send a number twice. */
  const nextSequence = (st: KeyState): number => {
    st.sequence = Math.max(st.sequence + 1, now());
    save();
    return st.sequence;
  };

  async function run(k: ApiKey): Promise<void> {
    const st = stateOf(k);
    const address = k.address as string;
    st.lastTriedAt = iso();
    try {
      const secret = deps.secret();
      const key = secret ? unseal(k.sealed, k.id, secret) : null;
      if (!key) throw new Stop(WHY.locked);

      const current: { id: string; revision: string; data: unknown }[] = [];
      for (const s of k.scopes) {
        let data: unknown;
        try {
          data = await deps.readScope(s.id);
        } catch {
          throw new Stop(`DCRS could not read ${scopeById(s.id)?.label ?? s.id} just now. It will be tried again in 10 minutes.`);
        }
        current.push({ id: s.id, revision: revisionOf(data), data });
      }
      const changed = current.filter((c) => st.confirmed[c.id]?.revision !== c.revision);
      st.confirmedCount = current.length - changed.length;
      st.waitingCount = changed.length;

      const fingerprint = sha256(`${k.digest}|${address}|${k.scopes.map((s) => `${s.id}:${s.access}`).sort().join(",")}`);
      if (proved.get(k.id) !== fingerprint) {
        const wrong = API_KEY_PREFIX + crypto.randomBytes(32).toString("hex");
        const refused = await post(address, wrong, { version: 1, source: API_SOURCE, type: "test", sequence: nextSequence(st), sentAt: iso(), revision: crypto.randomBytes(16).toString("hex") }, timeoutMs);
        if ("failed" in refused || (refused.status !== 401 && refused.status !== 403)) throw new Stop(reasonFor(refused, false));
        const revision = crypto.randomBytes(16).toString("hex");
        const test = await post(address, key, { version: 1, source: API_SOURCE, type: "test", sequence: nextSequence(st), sentAt: iso(), revision }, timeoutMs);
        const body = "failed" in test || test.status < 200 || test.status >= 300 ? null : json(test.text);
        if (!body || body.ok !== true || body.type !== "test" || body.revision !== revision) throw new Stop(reasonFor(test, true));
        proved.set(k.id, fingerprint);
      }

      for (const c of changed) {
        const scope = scopeById(c.id);
        const access = k.scopes.find((s) => s.id === c.id)?.access ?? "read";
        const message = {
          version: 1,
          source: API_SOURCE,
          type: "submodule",
          sequence: nextSequence(st),
          sentAt: iso(),
          revision: c.revision,
          submodule: { id: c.id, module: scope?.module ?? "", label: scope?.label ?? "", access },
          data: c.data,
        };
        const reply = await post(address, key, message, timeoutMs);
        const body = "failed" in reply || reply.status < 200 || reply.status >= 300 ? null : json(reply.text);
        if (!body || body.ok !== true || body.id !== c.id || body.revision !== c.revision) throw new Stop(reasonFor(reply, true));
        st.confirmed[c.id] = { revision: c.revision, at: iso() };
        st.confirmedCount += 1;
        st.waitingCount -= 1;
        save();
        log(`[dcrs api sender] ${k.id} ${k.name}: ${c.id} confirmed`);
      }
      st.problem = null;
      st.lastOkAt = iso();
    } catch (err) {
      proved.delete(k.id);
      st.problem = err instanceof Stop ? err.message : `Sending stopped: ${err instanceof Error ? err.message : String(err)}`;
      log(`[dcrs api sender] ${k.id} ${k.name}: ${st.problem}`);
    }
    save();
  }

  async function sendable(): Promise<ApiKey[]> {
    const value = await deps.kitList();
    if (isBrokenKitList(value)) return [];
    return parseKitList(value).apiKeys.filter((k) => k.address && apiKeyState(k, new Date(now())) === "active");
  }

  async function runOne(k: ApiKey): Promise<void> {
    if (running.has(k.id)) return;
    running.add(k.id);
    try {
      await run(k);
    } finally {
      running.delete(k.id);
    }
  }

  const statusOf = (id: string): KeySendStatus => {
    const st = state.keys[id];
    return {
      working: st?.lastTriedAt ? st.problem === null : null,
      sending: running.has(id),
      lastTriedAt: st?.lastTriedAt ?? null,
      lastOkAt: st?.lastOkAt ?? null,
      confirmed: st?.confirmedCount ?? 0,
      waiting: st?.waitingCount ?? 0,
      problem: st?.problem ?? null,
      lastUsedAt: state.lastUsed[id] ?? null,
    };
  };

  const sender: Sender = {
    async runAll() {
      let keys: ApiKey[];
      try {
        keys = await sendable();
      } catch (err) {
        log(`[dcrs api sender] could not read the key list: ${err instanceof Error ? err.message : String(err)}`);
        return;
      }
      for (const k of keys) await runOne(k);
    },
    async runKey(id) {
      const k = (await sendable()).find((x) => x.id === id);
      if (!k) return null;
      await runOne(k);
      return statusOf(id);
    },
    async status() {
      let value: string | null;
      try {
        value = await deps.kitList();
      } catch {
        return { listBroken: true, keys: {} };
      }
      const keys: Record<string, KeySendStatus> = {};
      for (const k of parseKitList(value).apiKeys) keys[k.id] = statusOf(k.id);
      return { listBroken: isBrokenKitList(value), keys };
    },
    used(keyId) {
      const at = now();
      if (at - (usedSavedAt.get(keyId) ?? 0) < USED_SAVED_EVERY_MS) return;
      usedSavedAt.set(keyId, at);
      state.lastUsed[keyId] = new Date(at).toISOString();
      try {
        save();
      } catch (err) {
        log(`[dcrs api sender] could not save last used: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    start() {
      let every: NodeJS.Timeout | null = null;
      const first = setTimeout(() => {
        void sender.runAll();
        every = setInterval(() => void sender.runAll(), EVERY_MS);
      }, FIRST_RUN_MS);
      return () => {
        clearTimeout(first);
        if (every) clearInterval(every);
      };
    },
  };
  return sender;
}

/** The program's local-only control port: DCRS's server asks it for the sending status and Send now. */
export function createSenderControl(sender: Sender): Express {
  const app = express();
  app.disable("x-powered-by");
  app.get("/status", async (_req: Request, res: Response) => {
    res.set("Cache-Control", "no-store").json(await sender.status());
  });
  app.post("/send-now/:id", async (req: Request, res: Response) => {
    const got = await sender.runKey(String(req.params.id));
    if (!got) res.status(404).json({ error: "There is no working key with an address by that id." });
    else res.set("Cache-Control", "no-store").json(got);
  });
  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: "There is nothing at this address." });
  });
  return app;
}
