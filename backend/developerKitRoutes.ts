// THE DEVELOPER KIT'S ROUTES ON DCRS'S SERVER (REQUIREMENTS §499), for the super admin's Developer kit page.
//
//   GET    /api/developer-kit                    the keys (never a key, never a digest) and the public address
//   POST   /api/developer-kit/keys               { name, modules } -> 201 { key, made }: the key shown this once
//   POST   /api/developer-kit/keys/:id/active    { active }
//   DELETE /api/developer-kit/keys/:id
//   PUT    /api/developer-kit/address            { address }: the tunnel's https address, for the page's links
//   POST   /api/developer-kit/try                { key, path }: one GET to the API program on this PC, answered back
//
// The Scores API program (scripts/scores-api.ts) only reads the database, so the keys are written here, as one item
// (backend/developerKitKeys.ts), and the program picks a change up within a minute. A key is never stored, logged or
// listed: the list keeps its digest, the activity log its name. Try it carries the pasted key to the program for that one
// call and forgets it, so the super admin can see an answer even while the tunnel is down.
import type { Express, Request, RequestHandler, Response } from "express";
import type { PublicUser } from "./auth.ts";
import { readItem as dbReadItem, writeItem as dbWriteItem, type StoredItem, type WriteResult } from "./db.ts";
import { addKey, KIT_KEY, KIT_SCOPE, parseKitList, publicList, removeKey, setActive, setAddress, type KitList, type PublicKitKey } from "./developerKitKeys.ts";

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
}

const TRY_TIMEOUT_MS = 20_000;
export const PROGRAM_DOWN = "The API program is not running on the plant PC.";

export function registerDeveloperKitRoutes(app: Express, deps: DeveloperKitDeps): void {
  const store = deps.store ?? { readItem: dbReadItem, writeItem: (s: string, k: string, v: string, b: number | null, by: string) => dbWriteItem(s, k, v, b, by) };
  const apiBase = deps.apiBase ?? (() => `http://127.0.0.1:${Number(process.env.SCORES_PORT || 4105)}`);
  const gate = [deps.requireAdmin];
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
    res.set("Cache-Control", "no-store").json(publicList(parseKitList(stored?.value ?? null)));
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
