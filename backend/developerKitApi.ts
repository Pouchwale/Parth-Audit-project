// THE DEVELOPER KIT'S ADDRESSES (REQUIREMENTS §499), answered by the Scores API program (backend/scoresApi.ts,
// scripts/scores-api.ts) beside the scores, on the same port and tunnel, READ ONLY.
//
//   GET /api/v1/modules                          the modules this key may read
//   GET /api/v1/{module}/documents               the module's documents
//   GET /api/v1/{module}/documents/{id}          one of them
//   GET /api/v1/{module}/records                 its records: from, to, status, documentId, limit, offset
//   GET /api/v1/{module}/records/search?q=       its records found by words
//   GET /api/v1/{module}/records/{id}            one record, whole
//   GET /api/v1/people                           HR Master Data: name, GP3 No., designation, department (HR ticked)
//   GET /api/v1/equipment                        the equipment list, F/MNT/01 (MNT ticked)
//
// THE KEYS are the super admin's, made on DCRS's Developer kit page (backend/developerKitRoutes.ts) and kept as digests
// in one stored item; this reads it at most once a minute, so a key switched off stops within a minute. A key is taken
// as "Authorization: Bearer <key>", "X-API-Key: <key>" or ?key=<key>, as the scores' key is; it is never in a log line.
//
// WHAT A KEY SEES. DCRS's engine is asked as the system, for one department (the engine's own rule, departmentOfDocument),
// and every answer is checked again here by the department the engine says a document or record belongs to: anything of
// a module the key was not given is "not found", never "forbidden", so a key cannot learn it exists. The fields that only
// mean something to a person signed in to DCRS (the buttons they may press, the app's own links) are taken out.
import type { Express, NextFunction, Request, Response } from "express";
import { findKey, KIT_MODULES, parseKitList, type KitKey, type KitList } from "./developerKitKeys.ts";
import type { EngineAnswer, EngineCaller } from "./engineHost.ts";

const LIST_KEPT_MS = 60_000;
/** A key not in the held list makes the list be read again, at most once a second: a key made a moment ago works at once. */
const UNKNOWN_KEY_REREAD_MS = 1_000;
const CALLS_A_MINUTE = 120;
/** The key list unreadable for longer than this since the last good read: no key is trusted (a revoked key must not live on). */
const LIST_TRUSTED_MS = 5 * 60_000;
/** Fields of the engine's answers that belong to a person in DCRS's app, not to another system. */
const PERSON_ONLY = new Set(["route", "link", "editable", "actions", "canSubmit", "canVerify", "canReopen", "problems", "waiting"]);
const MODULE_CODES = KIT_MODULES.filter((m) => m !== "SCORES");

export interface KitRouteDeps {
  /** The stored key list's JSON (app_storage developer-kit/keys), or null when there is none. */
  kitList: () => Promise<string | null>;
  read: (caller: EngineCaller, op: string, args: Record<string, unknown>) => Promise<EngineAnswer>;
  now?: () => number;
  log?: (line: string) => void;
}

export interface KitRoutes {
  /** The switched-on kit key this request carries, or null. */
  keyFor(req: Request): Promise<KitKey | null>;
  /** Counts one call for the key; true when it is over its calls for this minute. */
  overLimit(key: KitKey): boolean;
}

/** The key a request carries, the way the scores' key is carried. */
export function givenKey(req: Request): string {
  const bearer = /^Bearer\s+(\S+)$/i.exec(req.get("authorization") ?? "")?.[1];
  const inLink = typeof req.query.key === "string" ? req.query.key.trim() : "";
  return bearer ?? req.get("x-api-key")?.trim() ?? inLink;
}

/** The answer without the person-only fields, at any depth. */
function forASystem(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(forASystem);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (!PERSON_ONLY.has(k)) out[k] = forASystem(v);
    return out;
  }
  return value;
}

const departmentCode = (v: unknown): string => {
  const o = v as { department?: { code?: unknown } | null; document?: { department?: { code?: unknown } | null } } | null;
  return String(o?.department?.code ?? o?.document?.department?.code ?? "");
};

/** The query's plain values (strings and numbers), without the key. */
function queryArgs(req: Request, names: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const n of names) {
    const v = req.query[n];
    if (typeof v === "string" && v.trim()) out[n] = v.trim();
  }
  return out;
}

export function registerKitRoutes(app: Express, deps: KitRouteDeps): KitRoutes {
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((line: string) => console.log(line));
  let held: { at: number; goodAt: number; list: KitList } | null = null;
  const counts = new Map<string, { minute: number; calls: number }>();

  async function currentList(fresh = false): Promise<KitList> {
    if (held && now() - held.at < (fresh ? UNKNOWN_KEY_REREAD_MS : LIST_KEPT_MS)) return held.list;
    try {
      const list = parseKitList(await deps.kitList());
      held = { at: now(), goodAt: now(), list };
      return list;
    } catch (err) {
      log(`[kit api] could not read the key list: ${err instanceof Error ? err.message : String(err)}`);
      // Kept through a short outage, never longer: past LIST_TRUSTED_MS since the last good read, no key at all.
      const list = held && now() - held.goodAt < LIST_TRUSTED_MS ? held.list : { keys: [], publicAddress: "", apiKeys: [] };
      held = { at: now(), goodAt: held?.goodAt ?? 0, list };
      return list;
    }
  }

  const keyFor = async (req: Request): Promise<KitKey | null> => {
    const given = givenKey(req);
    if (!given) return null;
    return findKey(await currentList(), given) ?? findKey(await currentList(true), given);
  };

  const overLimit = (key: KitKey): boolean => {
    const minute = Math.floor(now() / 60_000);
    const c = counts.get(key.id);
    if (!c || c.minute !== minute) {
      counts.set(key.id, { minute, calls: 1 });
      return false;
    }
    return ++c.calls > CALLS_A_MINUTE;
  };

  const refuse = (res: Response, status: number, code: string, error: string): void => {
    res.status(status).json({ error, code });
  };
  const notFound = (res: Response): void => refuse(res, 404, "not-found", "There is nothing at this address.");

  const callerFor = (key: KitKey): EngineCaller => ({ userId: "system", userName: `API key ${key.name}`, email: "system", departments: null, client: `API key ${key.name}`, role: "admin" });

  /** The key, its call counted; or the refusal already sent. */
  async function admitted(req: Request, res: Response): Promise<KitKey | null> {
    const key = await keyFor(req);
    if (!key) {
      res.set("WWW-Authenticate", "Bearer");
      refuse(res, 401, "bad-key", "The key is missing, wrong or switched off.");
      return null;
    }
    if (overLimit(key)) {
      res.set("Retry-After", "60");
      refuse(res, 429, "too-many", "Too many calls. Try again in a minute.");
      return null;
    }
    return key;
  }

  /** Asks the engine and sends its answer for a system; `belongs` checks a single thing's department. */
  async function answer(req: Request, res: Response, key: KitKey, op: string, args: Record<string, unknown>, belongs?: (body: unknown) => boolean): Promise<void> {
    const started = Date.now();
    let status = 500;
    try {
      const got = await deps.read(callerFor(key), op, args);
      status = got.status;
      if (got.status === 200 && belongs && !belongs(got.body)) {
        status = 404;
        notFound(res);
      } else if (got.status === 200) res.json(forASystem(got.body));
      else if (got.status === 400 && (got.body as { code?: unknown })?.code !== "ambiguous") {
        // Only the words of the refusal: an engine refusal can name things of other modules (candidates, notes).
        const b = got.body as { error?: unknown; code?: unknown };
        res.status(400).json({ error: String(b?.error ?? "The question was not understood."), code: String(b?.code ?? "bad-request") });
      } else if (got.status >= 500) {
        res.status(got.status).json({ error: "DCRS cannot answer just now. Try again in a minute.", code: "not-ready" });
      } else {
        status = 404;
        notFound(res);
      }
    } catch (err) {
      status = 503;
      log(`[kit api] the engine did not answer: ${err instanceof Error ? err.message : String(err)}`);
      refuse(res, 503, "not-ready", "DCRS cannot answer just now. Try again in a minute.");
    }
    log(`[kit api] ${key.name} GET ${req.path} ${status} ${Date.now() - started}ms`);
  }

  /**
   * A documentId asked for must be a document of this module: asked of the engine first, so nothing of another module's
   * document (its brief, or an ambiguous name's candidates) is ever sent. True when it is, or none was asked for.
   */
  async function documentInModule(req: Request, res: Response, key: KitKey, code: string): Promise<boolean> {
    const id = typeof req.query.documentId === "string" ? req.query.documentId.trim() : "";
    if (!id) return true;
    try {
      const got = await deps.read(callerFor(key), "document", { id });
      if (got.status === 200 && departmentCode(got.body) === code) return true;
    } catch {
      /* answered as not found below */
    }
    log(`[kit api] ${key.name} GET ${req.path} 404`);
    notFound(res);
    return false;
  }

  /** The module in the address, when the key holds it; otherwise "not found" is sent. */
  function moduleOf(req: Request, res: Response, key: KitKey): string | null {
    const code = String(req.params.module ?? "").toUpperCase();
    if (!MODULE_CODES.includes(code) || !key.modules.includes(code)) {
      log(`[kit api] ${key.name} GET ${req.path} 404`);
      notFound(res);
      return null;
    }
    return code;
  }

  const route = (handler: (req: Request, res: Response, key: KitKey) => Promise<void>) => async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const key = await admitted(req, res);
      if (key) await handler(req, res, key);
    } catch (err) {
      next(err);
    }
  };

  app.get(
    "/api/v1/modules",
    route(async (_req, res, key) => {
      res.json({ name: key.name, modules: key.modules });
    })
  );

  app.get(
    "/api/v1/people",
    route(async (req, res, key) => {
      if (!key.modules.includes("HR")) return notFound(res);
      await answer(req, res, key, "people", { all: true });
    })
  );

  app.get(
    "/api/v1/equipment",
    route(async (req, res, key) => {
      if (!key.modules.includes("MNT")) return notFound(res);
      await answer(req, res, key, "equipment", queryArgs(req, ["q", "limit"]));
    })
  );

  app.get(
    "/api/v1/:module/documents",
    route(async (req, res, key) => {
      const code = moduleOf(req, res, key);
      if (code) await answer(req, res, key, "documents", { ...queryArgs(req, ["limit", "offset"]), department: code, limit: queryArgs(req, ["limit"]).limit ?? 200 });
    })
  );

  app.get(
    "/api/v1/:module/documents/:id",
    route(async (req, res, key) => {
      const code = moduleOf(req, res, key);
      if (code) await answer(req, res, key, "document", { id: req.params.id }, (body) => departmentCode(body) === code);
    })
  );

  app.get(
    "/api/v1/:module/records/search",
    route(async (req, res, key) => {
      const code = moduleOf(req, res, key);
      if (code && (await documentInModule(req, res, key, code))) await answer(req, res, key, "search", { ...queryArgs(req, ["q", "from", "to", "documentId", "limit", "offset"]), department: code });
    })
  );

  app.get(
    "/api/v1/:module/records/:id",
    route(async (req, res, key) => {
      const code = moduleOf(req, res, key);
      if (code) await answer(req, res, key, "record", { id: req.params.id }, (body) => departmentCode(body) === code);
    })
  );

  app.get(
    "/api/v1/:module/records",
    route(async (req, res, key) => {
      const code = moduleOf(req, res, key);
      if (code && (await documentInModule(req, res, key, code))) await answer(req, res, key, "records", { ...queryArgs(req, ["from", "to", "status", "documentId", "limit", "offset"]), department: code });
    })
  );

  return { keyFor, overLimit };
}

