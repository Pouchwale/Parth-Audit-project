// THE DCRS API'S ASK ROUTES (REQUIREMENTS §501), answered by the Scores API program (backend/scoresApi.ts) beside the
// §488 scores and the §499 module addresses, on the same port and tunnel. READ ONLY: nothing can be approved or changed.
//
//   GET /api/v1/me                      { name, expiresAt, scopes: [{ id, access, module, label, path }] }
//   GET /api/v1/scores/this-month       { count, period, rows }    (submodule scores.this-month)
//   GET /api/v1/scores/last-month       { count, period, rows }    (submodule scores.last-month)
//
// Every call carries a DCRS API key (backend/dcrsApiKeys.ts) as "X-API-Key: <key>" (or "Authorization: Bearer <key>"),
// checked before anything else: none, wrong, expired or removed is 401; a key without that submodule is 403; any other
// path or method is 404 (the program's own last route). The key list is read at most once a second, so a removed key
// stops at once; when it cannot be read, no key works. Each call is logged with the key's id and name, never the key.
//
// SCOPE_READERS give a submodule's data, and the sender (backend/apiSender.ts) reads through the very same function, so
// Send and Ask always give the same data. The data holds nothing that changes on every read (no "read at" time).
import type { Express, NextFunction, Request, Response } from "express";
import { API_SCOPES, scopeById } from "../frontend/src/data/apiScopes.ts";
import { findApiKey, type ApiKey } from "./dcrsApiKeys.ts";
import { isBrokenKitList, parseKitList } from "./developerKitKeys.ts";
import type { EngineAnswer, EngineCaller } from "./engineHost.ts";
import type { ScoreAccount } from "./scoresApi.ts";

const LIST_KEPT_MS = 1_000;
const DATA_KEPT_MS = 60_000;

/** A submodule's whole data as it is now. */
export interface ScopeData {
  count: number;
  rows: unknown[];
  [more: string]: unknown;
}
export type ReadScope = (scopeId: string) => Promise<ScopeData>;

const CALLER: EngineCaller = { userId: "system", userName: "DCRS API", email: "system", departments: null, client: "DCRS API", role: "admin" };

/** The readers of every submodule in API_SCOPES, each answer kept a minute so many asks cost the plant PC little. */
export function scopeReaders(deps: { read: (caller: EngineCaller, op: string, args: Record<string, unknown>) => Promise<EngineAnswer>; accounts: () => Promise<ScoreAccount[]>; now?: () => number }): ReadScope {
  const now = deps.now ?? Date.now;
  const kept = new Map<string, { at: number; data: Promise<ScopeData> }>();

  const scores = async (period: "this-month" | "last-month"): Promise<ScopeData> => {
    const got = await deps.read(CALLER, "scores", { period, accounts: await deps.accounts() });
    if (got.status !== 200) throw new Error(`the engine answered ${got.status}`);
    const body = got.body as { period: { from: string; to: string }; people: Record<string, unknown>[] };
    const rows = body.people.map((p) => ({ id: (p.gp3No as string | null) ?? String(p.name), ...p }));
    return { count: rows.length, period: { from: body.period.from, to: body.period.to }, rows };
  };
  const READERS: Record<string, () => Promise<ScopeData>> = {
    "scores.this-month": () => scores("this-month"),
    "scores.last-month": () => scores("last-month"),
  };
  const missing = API_SCOPES.filter((s) => !READERS[s.id]).map((s) => s.id);
  if (missing.length) throw new Error(`No reader for submodule ${missing.join(", ")} (backend/dcrsApi.ts).`);

  return (scopeId: string): Promise<ScopeData> => {
    const reader = READERS[scopeId];
    if (!reader) return Promise.reject(new Error(`no submodule ${scopeId}`));
    const held = kept.get(scopeId);
    if (held && now() - held.at < DATA_KEPT_MS) return held.data;
    const data = reader();
    kept.set(scopeId, { at: now(), data });
    data.catch(() => {
      if (kept.get(scopeId)?.data === data) kept.delete(scopeId);
    });
    return data;
  };
}

export interface DcrsApiDeps {
  /** The stored key list's JSON (app_storage developer-kit/keys), or null when there is none. */
  kitList: () => Promise<string | null>;
  readScope: ReadScope;
  /** Told of every admitted call, for "last used" (the sender saves it at most once a minute). */
  used?: (keyId: string) => void;
  now?: () => number;
  log?: (line: string) => void;
}

/** The key a call carries: X-API-Key, or Authorization: Bearer. Never from the address, where logs would keep it. */
const givenKey = (req: Request): string => req.get("x-api-key")?.trim() || /^Bearer\s+(\S+)$/i.exec(req.get("authorization") ?? "")?.[1] || "";

export function registerDcrsApi(app: Express, deps: DcrsApiDeps): void {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((line: string) => console.log(line));
  let held: { at: number; keys: ApiKey[] | null } | null = null;

  /** The keys, or null when the list cannot be read (then no key works). */
  async function keys(): Promise<ApiKey[] | null> {
    if (held && now() - held.at < LIST_KEPT_MS) return held.keys;
    let got: ApiKey[] | null;
    try {
      const value = await deps.kitList();
      got = isBrokenKitList(value) ? null : parseKitList(value).apiKeys;
    } catch (err) {
      log(`[dcrs api] could not read the key list: ${err instanceof Error ? err.message : String(err)}`);
      got = null;
    }
    held = { at: now(), keys: got };
    return got;
  }

  const refuse = (res: Response, status: number, code: string, error: string): void => {
    res.status(status).json({ error, code });
  };

  /** The working key of the call, or the 401 already sent. */
  async function admitted(req: Request, res: Response): Promise<ApiKey | null> {
    const given = givenKey(req);
    const list = given ? await keys() : null;
    const key = list ? findApiKey(list, given, new Date(now())) : null;
    if (!key) {
      log(`[dcrs api] - ${req.method} ${req.path} 401`);
      refuse(res, 401, "bad-key", "The API key is missing, wrong, expired or removed.");
      return null;
    }
    deps.used?.(key.id);
    return key;
  }

  const route = (handler: (req: Request, res: Response, key: ApiKey) => Promise<number>) => async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const key = await admitted(req, res);
      if (!key) return;
      const status = await handler(req, res, key);
      log(`[dcrs api] ${key.id} ${key.name} ${req.method} ${req.path} ${status}`);
    } catch (err) {
      next(err);
    }
  };

  app.get(
    "/api/v1/me",
    route(async (_req, res, key) => {
      const scopes = key.scopes.flatMap((s) => {
        const scope = scopeById(s.id);
        return scope ? [{ id: s.id, access: s.access, module: scope.module, label: scope.label, path: scope.path }] : [];
      });
      res.json({ name: key.name, expiresAt: key.expiresAt, scopes });
      return 200;
    })
  );

  for (const scope of API_SCOPES) {
    app.get(
      `/api/v1${scope.path}`,
      route(async (_req, res, key) => {
        if (!key.scopes.some((s) => s.id === scope.id)) {
          refuse(res, 403, "not-allowed", `This key does not have ${scope.module}: ${scope.label}.`);
          return 403;
        }
        try {
          res.json(await deps.readScope(scope.id));
          return 200;
        } catch (err) {
          log(`[dcrs api] could not read ${scope.id}: ${err instanceof Error ? err.message : String(err)}`);
          refuse(res, 503, "not-ready", "DCRS cannot answer just now. Try again in a minute.");
          return 503;
        }
      })
    );
  }
}
