// THE SCORES API (REQUIREMENTS §488; the owner, 1-Jan-2027: "i want to make api for scores in project except superadmins in
// which my system is locally deployed and other system (where score will only visible) is online deployed").
//
//   GET /api/v1/scores                         this month
//   GET /api/v1/scores?period=last-month       this-month, last-month, last-3-months or this-year
//   GET /api/v1/scores?month=2026-12           one month
//   GET /api/v1/scores?from=2026-12-01&to=2026-12-15
//   GET /health                                {"ok":true}, no key needed
//
// A DOOR OF ITS OWN. This is not a route of DCRS's server: it is a small server by itself (scripts/scores-api.ts) that
// answers these addresses and nothing else, so what is opened to the internet can show scores and no more. It only reads.
//
// THE KEY. Every call but /health carries the secret key, as "Authorization: Bearer <key>", "X-API-Key: <key>" or, so that
// one link is all another system needs (the owner, 1-Jan-2027: "give me final link"), in the address as ?key=<key>. It is
// never in an answer, an error or a log line of this program.
//
// THE FIGURES are the dashboard's: DCRS's own engine works them out (engineHost/entry.ts scoresOp). An answer is kept for
// a minute, so a busy page on the other system asks the plant's PC for little.
import crypto from "node:crypto";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import { registerDcrsApi, type ReadScope } from "./dcrsApi.ts";
import { registerKitRoutes, type KitRoutes } from "./developerKitApi.ts";
import type { EngineAnswer, EngineCaller } from "./engineHost.ts";

export const SCORE_PERIODS = ["this-month", "last-month", "last-3-months", "this-year"] as const;
export const MIN_KEY_LENGTH = 32;
const KEPT_MS = 60_000;
const KEPT_MOST = 40;
const CALLS_A_MINUTE = 120;
const LONGEST_RANGE_DAYS = 366;

/** An account as the scores need it. */
export interface ScoreAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  departments: string[];
  active: boolean;
  gp3No: string;
}

export interface ScoresApiDeps {
  key: string;
  accounts: () => Promise<ScoreAccount[]>;
  /** DCRS's engine (backend/engineHost.ts EngineHost.read). */
  read: (caller: EngineCaller, op: string, args: Record<string, unknown>) => Promise<EngineAnswer>;
  now?: () => number;
  log?: (line: string) => void;
  /**
   * The Developer kit's key list (REQUIREMENTS §499, app_storage developer-kit/keys), read only. Given, the program
   * also answers every module's read addresses (backend/developerKitApi.ts), and a kit key with Scores ticked reads the
   * scores too; left out, it answers the scores alone, as before.
   */
  kitList?: () => Promise<string | null>;
  /**
   * The DCRS API's submodule readers (REQUIREMENTS §501, backend/dcrsApi.ts scopeReaders). Given with kitList, the
   * program also answers /api/v1/me and each submodule's address for the DCRS API keys; `used` hears of each admitted call.
   */
  readScope?: ReadScope;
  used?: (keyId: string) => void;
}

/** The engine's caller: the system itself, which reads every department. */
const SYSTEM: EngineCaller = { userId: "system", userName: "Scores API", email: "system", departments: null, client: "Scores API", role: "admin" };

const digest = (s: string): Buffer => crypto.createHash("sha256").update(s).digest();

/** A real calendar date written YYYY-MM-DD. */
function isDate(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const at = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === v;
}

type Asked = { period: string } | { from: string; to: string };

/** What the address asks for, or the sentence that says what is wrong with it. */
export function askedPeriod(query: Record<string, unknown>): Asked | { wrong: string } {
  const { period, month, from, to } = query;
  const ways = [period !== undefined, month !== undefined, from !== undefined || to !== undefined].filter(Boolean).length;
  if (ways > 1) return { wrong: "Give only one of: period, month, or from and to." };
  if (month !== undefined) {
    if (typeof month !== "string" || !isDate(`${month}-01`)) return { wrong: "month must be a month like 2026-12." };
    const [y, m] = month.split("-").map(Number);
    return { from: `${month}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
  }
  if (from !== undefined || to !== undefined) {
    if (!isDate(from) || !isDate(to)) return { wrong: "from and to must both be dates like 2026-12-31." };
    const days = (Date.parse(to) - Date.parse(from)) / 86_400_000;
    if (days < 0) return { wrong: "from must not be after to." };
    if (days >= LONGEST_RANGE_DAYS) return { wrong: "from and to must be within one year." };
    return { from, to };
  }
  if (period === undefined) return { period: "this-month" };
  if (!SCORE_PERIODS.some((p) => p === period)) return { wrong: `period must be one of: ${SCORE_PERIODS.join(", ")}.` };
  return { period: period as string };
}

export function createScoresApi(deps: ScoresApiDeps): Express {
  if (deps.key.length < MIN_KEY_LENGTH) throw new Error(`The scores key must be at least ${MIN_KEY_LENGTH} letters long.`);
  const now = deps.now ?? Date.now;
  const log = deps.log ?? ((line: string) => console.log(line));
  const keyDigest = digest(deps.key);
  const kept = new Map<string, { at: number; answer: Promise<Record<string, unknown>> }>();
  let minute = 0;
  let calls = 0;

  const refuse = (res: Response, status: number, code: string, error: string): void => {
    res.status(status).json({ error, code });
  };

  async function workOut(asked: Asked): Promise<Record<string, unknown>> {
    const started = Date.now();
    const answer = await deps.read(SYSTEM, "scores", { ...asked, accounts: await deps.accounts() });
    if (answer.status !== 200) throw new Error(`the engine answered ${answer.status}`);
    const body = answer.body as { people: unknown[] };
    log(`[scores api] ${JSON.stringify(asked)}: ${body.people.length} people in ${Date.now() - started} ms.`);
    return { generatedAt: new Date(now()).toISOString(), ...body };
  }

  const app = express();
  app.disable("x-powered-by");
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    next();
  });

  app.get("/health", (_req: Request, res: Response): void => {
    res.json({ ok: true });
  });

  const kit: KitRoutes | null = deps.kitList ? registerKitRoutes(app, { kitList: deps.kitList, read: deps.read, now, log }) : null;
  if (deps.kitList && deps.readScope) registerDcrsApi(app, { kitList: deps.kitList, readScope: deps.readScope, used: deps.used, now, log });

  app.get("/api/v1/scores", async (req: Request, res: Response): Promise<void> => {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.get("authorization") ?? "")?.[1];
    const inLink = typeof req.query.key === "string" ? req.query.key.trim() : "";
    const given = bearer ?? req.get("x-api-key")?.trim() ?? inLink;
    if (given && crypto.timingSafeEqual(digest(given), keyDigest)) {
      const thisMinute = Math.floor(now() / 60_000);
      if (thisMinute !== minute) {
        minute = thisMinute;
        calls = 0;
      }
      if (++calls > CALLS_A_MINUTE) {
        res.set("Retry-After", "60");
        return refuse(res, 429, "too-many", "Too many calls. Try again in a minute.");
      }
    } else {
      // A Developer kit key (§499): the scores only when Scores is ticked on it; another kit key finds nothing here.
      const kitKey = kit ? await kit.keyFor(req) : null;
      if (!kitKey) {
        res.set("WWW-Authenticate", "Bearer");
        return refuse(res, 401, "bad-key", "The key is missing or wrong.");
      }
      if (!kitKey.modules.includes("SCORES")) return refuse(res, 404, "not-found", "There is nothing at this address.");
      if (kit!.overLimit(kitKey)) {
        res.set("Retry-After", "60");
        return refuse(res, 429, "too-many", "Too many calls. Try again in a minute.");
      }
    }
    const asked = askedPeriod(req.query);
    if ("wrong" in asked) return refuse(res, 400, "bad-request", asked.wrong);

    const name = JSON.stringify(asked);
    let held = kept.get(name);
    if (!held || now() - held.at >= KEPT_MS) {
      held = { at: now(), answer: workOut(asked) };
      kept.delete(name);
      kept.set(name, held);
      if (kept.size > KEPT_MOST) kept.delete(kept.keys().next().value as string);
    }
    try {
      res.json(await held.answer);
    } catch (err) {
      if (kept.get(name) === held) kept.delete(name);
      log(`[scores api] could not work out the scores: ${err instanceof Error ? err.message : String(err)}`);
      refuse(res, 503, "not-ready", "The scores cannot be worked out just now. Try again in a minute.");
    }
  });

  app.use((_req: Request, res: Response): void => refuse(res, 404, "not-found", "There is nothing at this address."));
  app.use((_err: unknown, _req: Request, res: Response, _next: NextFunction): void => refuse(res, 400, "bad-request", "Bad request."));
  return app;
}
