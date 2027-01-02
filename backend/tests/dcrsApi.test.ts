// THE DCRS API'S ASK ROUTES (REQUIREMENTS §501), backend/dcrsApi.ts inside backend/scoresApi.ts:
//   * no key, a wrong key, an expired key and a removed key all get 401; a broken or unreadable key list lets no key in;
//   * a key without the submodule gets 403; GET /me shows only what was ticked;
//   * any other path or method is 404; the full key is never in an answer, a refusal or a log line;
//   * the answer is the submodule reader's data, the very data the sender sends; a removed key stops at once.
// Run: node --test tests/dcrsApi.test.ts (from backend)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import { scopeReaders } from "../dcrsApi.ts";
import { addApiKey, removeApiKey, type ApiKey } from "../dcrsApiKeys.ts";
import { addKey } from "../developerKitKeys.ts";
import type { EngineAnswer, EngineCaller } from "../engineHost.ts";
import { createScoresApi } from "../scoresApi.ts";

const SECRET = crypto.randomBytes(32);
const NOW = new Date("2027-01-02T10:00:00Z");
let clock = NOW.getTime();
let apiKeys: ApiKey[] = [];
const make = (name: string, scopes: string[], lasts = "90d"): string => {
  const out = addApiKey(apiKeys, { name, scopes, lasts, address: "" }, "admin@gpp.local", new Date(clock), SECRET);
  if ("wrong" in out) throw new Error(out.wrong);
  apiKeys = out.keys;
  return out.key;
};
const BOTH = make("Scores portal", ["scores.this-month", "scores.last-month"]);
const THIS = make("This month only", ["scores.this-month"]);
const SHORT = make("Short key", ["scores.this-month"], "30d");
const GONE = make("Gone key", ["scores.this-month"]);
const kit = addKey({ keys: [], publicAddress: "", apiKeys: [] }, { name: "QC portal", modules: ["QC", "SCORES"] }, "admin@gpp.local", NOW);
if ("wrong" in kit) throw new Error(kit.wrong);

let stored: string | null = null;
let unreadable = false;
const store = (): void => {
  stored = JSON.stringify({ keys: kit.list.keys, publicAddress: "", apiKeys });
};
store();

const people = [
  { gp3No: "GP3.0001", name: "Example Person", departments: [{ code: "QC", name: "Quality Control" }], score: -20, scoreText: "−20", due: 10, done: 8, onTime: 7, late: 1, neverDone: 2, pending: 3 },
  { gp3No: null, name: "No Id Person", departments: [], score: null, scoreText: "—", due: 0, done: 0, onTime: 0, late: 0, neverDone: 0, pending: 0 },
];
const asked: string[] = [];
async function read(_caller: EngineCaller, op: string, args: Record<string, unknown>): Promise<EngineAnswer> {
  asked.push(`${op}:${String(args.period)}`);
  const period = args.period === "last-month" ? { key: "last-month", from: "2026-12-01", to: "2026-12-31" } : { key: "this-month", from: "2027-01-01", to: "2027-01-31" };
  return { status: 200, body: { today: "2027-01-02", period, people } } as EngineAnswer;
}
const readScope = scopeReaders({ read, accounts: async () => [], now: () => clock });
const logs: string[] = [];
const used: string[] = [];

let base = "";
let server: Server;
before(async () => {
  const app = createScoresApi({
    key: "old-scores-key-0123456789-0123456789-0123",
    accounts: async () => [],
    read,
    kitList: async () => {
      if (unreadable) throw new Error("database down");
      return stored;
    },
    readScope,
    used: (id) => used.push(id),
    now: () => clock,
    log: (line) => logs.push(line),
  });
  server = await new Promise<Server>((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => server.close());

const get = async (path: string, key?: string, how: "x-api-key" | "bearer" | "link" = "x-api-key") => {
  const headers: Record<string, string> = {};
  if (key && how === "x-api-key") headers["X-API-Key"] = key;
  if (key && how === "bearer") headers.Authorization = `Bearer ${key}`;
  const res = await fetch(base + path + (key && how === "link" ? `?key=${key}` : ""), { headers });
  return { status: res.status, body: (await res.json()) as Record<string, unknown>, text: "" };
};
const tick = (ms: number): void => {
  clock += ms;
};

describe("the DCRS API's ask routes", () => {
  it("GET /me shows the key's name, expiry and only the submodules ticked on it", async () => {
    const me = await get("/api/v1/me", THIS);
    assert.equal(me.status, 200);
    assert.deepEqual(me.body, { name: "This month only", expiresAt: "2027-04-02T10:00:00.000Z", scopes: [{ id: "scores.this-month", access: "read", module: "Scores", label: "This month", path: "/scores/this-month" }] });
    const both = await get("/api/v1/me", BOTH, "bearer");
    assert.deepEqual((both.body.scopes as { id: string }[]).map((s) => s.id), ["scores.this-month", "scores.last-month"]);
  });

  it("answers a submodule with { count, period, rows }, each row with an id, and nothing that changes on every read", async () => {
    const got = await get("/api/v1/scores/this-month", BOTH);
    assert.equal(got.status, 200);
    assert.equal(got.body.count, 2);
    assert.deepEqual(got.body.period, { from: "2027-01-01", to: "2027-01-31" });
    const rows = got.body.rows as Record<string, unknown>[];
    assert.equal(rows[0].id, "GP3.0001");
    assert.equal(rows[1].id, "No Id Person");
    assert.equal(rows[0].score, -20);
    assert.ok(!("generatedAt" in got.body) && !("today" in got.body));
    assert.deepEqual(got.body, JSON.parse(JSON.stringify(await readScope("scores.this-month"))), "the same data the sender reads");
    assert.equal((await get("/api/v1/scores/last-month", BOTH)).body.count, 2);
  });

  it("refuses no key, a wrong key, a misshapen key, a key in the link and a §499 kit key with 401", async () => {
    for (const [key, how] of [[undefined, "x-api-key"], [`DcrsApi${"0".repeat(64)}`, "x-api-key"], ["nonsense", "x-api-key"], [THIS, "link"]] as const) {
      const got = await get("/api/v1/me", key, how);
      assert.equal(got.status, 401, `${key} ${how}`);
      assert.equal(got.body.code, "bad-key");
    }
    assert.equal((await get("/api/v1/scores/this-month", kit.key)).status, 401);
    assert.equal((await get("/api/v1/scores", kit.key, "bearer")).status, 200, "the §499 key keeps its own scores address");
  });

  it("refuses a key without that submodule with 403", async () => {
    const got = await get("/api/v1/scores/last-month", THIS);
    assert.equal(got.status, 403);
    assert.equal(got.body.code, "not-allowed");
  });

  it("answers 404 to any other path or method", async () => {
    assert.equal((await get("/api/v1/scores/next-month", BOTH)).status, 404);
    assert.equal((await get("/api/v1/approvals", BOTH)).status, 404);
    for (const method of ["POST", "PUT", "DELETE"]) {
      const res = await fetch(`${base}/api/v1/me`, { method, headers: { "X-API-Key": BOTH } });
      assert.equal(res.status, 404, method);
    }
  });

  it("refuses an expired key and a removed one at once (within a second), with 401", async () => {
    assert.equal((await get("/api/v1/me", GONE)).status, 200);
    apiKeys = removeApiKey(apiKeys, apiKeys.find((k) => k.name === "Gone key")!.id, "admin@gpp.local", new Date(clock)) as ApiKey[];
    store();
    tick(1_001);
    assert.equal((await get("/api/v1/me", GONE)).status, 401);

    assert.equal((await get("/api/v1/me", SHORT)).status, 200);
    tick(31 * 86_400_000);
    assert.equal((await get("/api/v1/me", SHORT)).status, 401);
    assert.equal((await get("/api/v1/me", BOTH)).status, 200);
  });

  it("lets no key in while the key list cannot be read, or is broken", async () => {
    unreadable = true;
    tick(1_001);
    assert.equal((await get("/api/v1/me", BOTH)).status, 401);
    unreadable = false;
    const good = stored;
    stored = "{broken";
    tick(1_001);
    assert.equal((await get("/api/v1/me", BOTH)).status, 401);
    stored = good;
    tick(1_001);
    assert.equal((await get("/api/v1/me", BOTH)).status, 200);
  });

  it("logs each use with the key's id and name, never the key; tells `used` of each admitted call", async () => {
    const all = logs.join("\n");
    for (const key of [BOTH, THIS, SHORT, GONE]) assert.ok(!all.includes(key), "no key in a log line");
    const id = apiKeys.find((k) => k.name === "Scores portal")!.id;
    assert.ok(logs.some((l) => l.includes(id) && l.includes("Scores portal") && l.includes("GET /api/v1/me 200")));
    assert.ok(logs.some((l) => l.includes("GET /api/v1/scores/last-month 403")));
    assert.ok(used.includes(id));
  });
});
