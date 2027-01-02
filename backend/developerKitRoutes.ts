// THE DEVELOPER KIT'S ROUTES ON DCRS'S SERVER (REQUIREMENTS §499), for the super admin's Developer kit page.
//
//   GET    /api/developer-kit                    the keys (never a key, never a digest) and the public address
//   POST   /api/developer-kit/keys               { name, modules } -> 201 { key, made }: the key shown this once
//   POST   /api/developer-kit/keys/:id/active    { active }
//   DELETE /api/developer-kit/keys/:id
//   PUT    /api/developer-kit/address            { address }: the tunnel's https address, for the page's links
//   POST   /api/developer-kit/try                { key, path }: one GET to the API program on this PC, answered back
//
// The DCRS API's keys (§501, backend/dcrsApiKeys.ts), in the same list as `apiKeys` (the key itself sealed, never listed):
//   POST   /api/developer-kit/api-keys                  { name, scopes, lasts, address } -> 201 { key, made }: shown once
//   PUT    /api/developer-kit/api-keys/:id/address      { address }: the other app's receiving address, or "" for none
//   POST   /api/developer-kit/api-keys/:id/remove       stops it at once; it stays listed as removed
//   DELETE /api/developer-kit/api-keys/:id              takes a removed or expired key off the list
//   GET    /api/developer-kit/api-status                the sender's status per key, from the API program's local port
//   POST   /api/developer-kit/api-keys/:id/send-now     the sender runs for that key now
// Every one of these answers with Cache-Control: no-store.
//
// The Scores API program (scripts/scores-api.ts) only reads the database, so the keys are written here, as one item
// (backend/developerKitKeys.ts), and the program picks a change up within a minute. A key is never stored, logged or
// listed: the list keeps its digest, the activity log its name. Try it carries the pasted key to the program for that one
// call and forgets it, so the super admin can see an answer even while the tunnel is down.
import type { Express, Request, RequestHandler, Response } from "express";
import type { PublicUser } from "./auth.ts";
import { readItem as dbReadItem, writeItem as dbWriteItem, type StoredItem, type WriteResult } from "./db.ts";
import path from "node:path";
import { addKey, isBrokenKitList, KIT_KEY, KIT_SCOPE, parseKitList, publicList, removeKey, setActive, setAddress, type KitList, type PublicKitKey } from "./developerKitKeys.ts";
import { addApiKey, deleteApiKey, loadSecret, removeApiKey, SECRET_FILE_NAME, setApiKeyAddress, type PublicApiKey } from "./dcrsApiKeys.ts";
import { dataDir } from "./paths.ts";

type LogActivity = (req: Request, who: PublicUser | null, action: string, target?: string, detail?: string) => void;

export interface DeveloperKitDeps {
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  logActivity: LogActivity;
  store?: {
    readItem(scope: string, key: string): Promise<StoredItem | null>;
    writeItem(scope: string, key: string, value: string, baseVersion: number | null, by: string): Promise<WriteResult>;
  };
  /** The API program's address on this PC; by default http://127.0.0.1:<SCORES_PORT or 4105>. */
  apiBase?: () => string;
  /** The sender's local control port (§501); by default http://127.0.0.1:<SCORES_CONTROL_PORT or SCORES_PORT + 1>. */
  controlBase?: () => string;
  /** The seal's secret file (§501); by default backend/data/api-key-secret. */
  secretFile?: string;
  now?: () => Date;
}

const TRY_TIMEOUT_MS = 20_000;
export const PROGRAM_DOWN = "The API program is not running on the plant PC.";
export const SENDER_DOWN = "The API program is not running on the plant PC, so nothing is being sent and its sending status cannot be shown.";

export function registerDeveloperKitRoutes(app: Express, deps: DeveloperKitDeps): void {
  const store = deps.store ?? { readItem: dbReadItem, writeItem: (s: string, k: string, v: string, b: number | null, by: string) => dbWriteItem(s, k, v, b, by) };
  const apiBase = deps.apiBase ?? (() => `http://127.0.0.1:${Number(process.env.SCORES_PORT || 4105)}`);
  const controlBase = deps.controlBase ?? (() => `http://127.0.0.1:${Number(process.env.SCORES_CONTROL_PORT || Number(process.env.SCORES_PORT || 4105) + 1)}`);
  const secretFile = deps.secretFile ?? path.join(dataDir, SECRET_FILE_NAME);
  const now = deps.now ?? (() => new Date());
  const gate = [deps.requireAdmin];
  app.use("/api/developer-kit", (_req: Request, res: Response, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  const userOf = (req: Request): PublicUser => (req as Request & { user: PublicUser }).user;

  /** Reads the list, changes it, writes it back; a write that crossed another is tried once more on the newer list. */
  async function change<T>(req: Request, work: (list: KitList) => { list: KitList; out: T } | { status: number; error: string }): Promise<{ out: T; list: KitList } | { status: number; error: string }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const stored = await store.readItem(KIT_SCOPE, KIT_KEY);
      const done = work(parseKitList(stored?.value ?? null));
      if ("error" in done) return done;
      const wrote = await store.writeItem(KIT_SCOPE, KIT_KEY, JSON.stringify(done.list), stored?.version ?? 0, userOf(req).email);
      if (wrote.ok) return { out: done.out, list: done.list };
    }
    return { status: 409, error: "The keys were changed at the same moment from elsewhere. Try again." };
  }

  const answer = (res: Response, result: { list: KitList } | { status: number; error: string }, status = 200): void => {
    if ("error" in result) res.status(result.status).json({ error: result.error });
    else res.status(status).json(publicList(result.list));
  };

  app.get("/api/developer-kit", ...gate, async (_req: Request, res: Response): Promise<void> => {
    const stored = await store.readItem(KIT_SCOPE, KIT_KEY);
    const value = stored?.value ?? null;
    res.set("Cache-Control", "no-store").json({ ...publicList(parseKitList(value), now()), listBroken: isBrokenKitList(value) });
  });

  // ------------------------------------------------------------------------------------------ THE DCRS API'S KEYS (§501)

  app.post("/api/developer-kit/api-keys", ...gate, async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as { name?: unknown; scopes?: unknown; lasts?: unknown; address?: unknown };
    let secret: Buffer | null;
    try {
      secret = loadSecret(secretFile, true);
    } catch {
      secret = null;
    }
    if (!secret) {
      res.status(500).json({ error: `The key cannot be locked: the file ${SECRET_FILE_NAME} in backend/data cannot be made or read.` });
      return;
    }
    const when = now();
    let shown: { key: string; made: PublicApiKey } | null = null;
    const result = await change(req, (list) => {
      const made = addApiKey(list.apiKeys, { name: body.name, scopes: body.scopes, lasts: body.lasts, address: body.address }, userOf(req).email, when, secret as Buffer);
      if ("wrong" in made) return { status: 400, error: made.wrong };
      shown = { key: made.key, made: made.made };
      return { list: { ...list, apiKeys: made.keys }, out: null };
    });
    const out = shown as { key: string; made: PublicApiKey } | null;
    if ("error" in result || !out) {
      res.status("error" in result ? result.status : 500).json({ error: "error" in result ? result.error : "The key was not made." });
      return;
    }
    deps.logActivity(req, userOf(req), "DCRS API: key made", out.made.name, `Submodules: ${out.made.scopes.map((s) => s.id).join(", ")}; lasts until ${out.made.expiresAt ?? "removed"}; address ${out.made.address ?? "none"}`);
    res.status(201).json(out);
  });

  /** Changes one DCRS API key by id; `null` from the work is "no such key". */
  function apiKeyRoute(action: string, work: (list: KitList, id: string, req: Request) => KitList | { wrong: string } | null) {
    return async (req: Request, res: Response): Promise<void> => {
      const id = String(req.params.id);
      let name = "";
      const result = await change(req, (list) => {
        name = list.apiKeys.find((k) => k.id === id)?.name ?? "";
        const next = work(list, id, req);
        if (!next) return { status: 404, error: "There is no such key." };
        if ("wrong" in next) return { status: 400, error: next.wrong };
        return { list: next, out: null };
      });
      if (!("error" in result)) deps.logActivity(req, userOf(req), `DCRS API: ${action}`, name);
      if ("error" in result) res.status(result.status).json({ error: result.error });
      else res.json(publicList(result.list, now()));
    };
  }

  app.put(
    "/api/developer-kit/api-keys/:id/address",
    ...gate,
    apiKeyRoute("address changed", (list, id, req) => {
      const next = setApiKeyAddress(list.apiKeys, id, (req.body as { address?: unknown } | undefined)?.address);
      return next && ("wrong" in next ? next : { ...list, apiKeys: next.keys });
    })
  );
  app.post(
    "/api/developer-kit/api-keys/:id/remove",
    ...gate,
    apiKeyRoute("key removed", (list, id, req) => {
      const next = removeApiKey(list.apiKeys, id, userOf(req).email, now());
      return next && { ...list, apiKeys: next };
    })
  );
  app.delete(
    "/api/developer-kit/api-keys/:id",
    ...gate,
    apiKeyRoute("key deleted from the list", (list, id) => {
      const next = deleteApiKey(list.apiKeys, id, now());
      return next && ("wrong" in next ? next : { ...list, apiKeys: next.keys });
    })
  );

  /** One call to the sender's local port, its answer passed back; a program that is not running is said in words. */
  async function askSender(res: Response, method: "GET" | "POST", where: string, timeoutMs: number): Promise<void> {
    try {
      const got = await fetch(controlBase() + where, { method, signal: AbortSignal.timeout(timeoutMs), redirect: "manual" });
      const text = await got.text();
      let body: unknown;
      try {
        body = JSON.parse(text);
      } catch {
        body = { error: SENDER_DOWN };
      }
      res.status(got.ok || got.status === 404 ? got.status : 502).json(body);
    } catch {
      res.status(502).json({ error: SENDER_DOWN });
    }
  }

  app.get("/api/developer-kit/api-status", ...gate, async (_req: Request, res: Response): Promise<void> => {
    await askSender(res, "GET", "/status", 10_000);
  });

  app.post("/api/developer-kit/api-keys/:id/send-now", ...gate, async (req: Request, res: Response): Promise<void> => {
    const stored = await store.readItem(KIT_SCOPE, KIT_KEY);
    const name = parseKitList(stored?.value ?? null).apiKeys.find((k) => k.id === req.params.id)?.name ?? "";
    deps.logActivity(req, userOf(req), "DCRS API: send now", name);
    // A whole run: two test messages and every changed submodule, each allowed 30 seconds.
    await askSender(res, "POST", `/send-now/${encodeURIComponent(String(req.params.id))}`, 5 * 60_000);
  });

  app.post("/api/developer-kit/keys", ...gate, async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as { name?: unknown; modules?: unknown };
    let shown: { key: string; made: PublicKitKey } | null = null;
    const result = await change(req, (list) => {
      const made = addKey(list, { name: String(body.name ?? ""), modules: Array.isArray(body.modules) ? body.modules.map(String) : [] }, userOf(req).email, new Date());
      if ("wrong" in made) return { status: 400, error: made.wrong };
      shown = { key: made.key, made: made.made };
      return { list: made.list, out: null };
    });
    const out = shown as { key: string; made: PublicKitKey } | null;
    if ("error" in result || !out) {
      res.status("error" in result ? result.status : 500).json({ error: "error" in result ? result.error : "The key was not made." });
      return;
    }
    deps.logActivity(req, userOf(req), "Developer kit: key made", out.made.name, `Modules: ${out.made.modules.join(", ")}`);
    res.status(201).set("Cache-Control", "no-store").json(out);
  });

  app.post("/api/developer-kit/keys/:id/active", ...gate, async (req: Request, res: Response): Promise<void> => {
    const active = (req.body as { active?: unknown } | undefined)?.active;
    if (typeof active !== "boolean") {
      res.status(400).json({ error: "Say active: true or false." });
      return;
    }
    let name = "";
    const result = await change(req, (list) => {
      name = list.keys.find((k) => k.id === req.params.id)?.name ?? "";
      const next = setActive(list, String(req.params.id), active);
      return next ? { list: next, out: null } : { status: 404, error: "There is no such key." };
    });
    if (!("error" in result)) deps.logActivity(req, userOf(req), `Developer kit: key switched ${active ? "on" : "off"}`, name);
    answer(res, result);
  });

  app.delete("/api/developer-kit/keys/:id", ...gate, async (req: Request, res: Response): Promise<void> => {
    let name = "";
    const result = await change(req, (list) => {
      name = list.keys.find((k) => k.id === req.params.id)?.name ?? "";
      const next = removeKey(list, String(req.params.id));
      return next ? { list: next, out: null } : { status: 404, error: "There is no such key." };
    });
    if (!("error" in result)) deps.logActivity(req, userOf(req), "Developer kit: key deleted", name);
    answer(res, result);
  });

  app.put("/api/developer-kit/address", ...gate, async (req: Request, res: Response): Promise<void> => {
    const address = String((req.body as { address?: unknown } | undefined)?.address ?? "");
    const result = await change(req, (list) => {
      const next = setAddress(list, address);
      return "wrong" in next ? { status: 400, error: next.wrong } : { list: next, out: null };
    });
    if (!("error" in result)) deps.logActivity(req, userOf(req), "Developer kit: address changed", result.list.publicAddress || "(none)");
    answer(res, result);
  });

  app.post("/api/developer-kit/try", ...gate, async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as { key?: unknown; path?: unknown };
    const key = String(body.key ?? "").trim();
    const path = String(body.path ?? "").trim();
    if (!(path === "/health" || /^\/api\/v1\/[A-Za-z0-9/_\-.?=&%:+]*$/.test(path))) {
      res.status(400).json({ error: "Try an address of the API: one starting /api/v1/." });
      return;
    }
    try {
      const got = await fetch(apiBase() + path, {
        headers: key ? { Authorization: `Bearer ${key}` } : {},
        signal: AbortSignal.timeout(TRY_TIMEOUT_MS),
        redirect: "manual",
      });
      const text = await got.text();
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        /* not JSON: shown as the text it is */
      }
      res.set("Cache-Control", "no-store").json({ status: got.status, body: parsed });
    } catch {
      res.status(502).json({ error: PROGRAM_DOWN });
    }
  });
}
