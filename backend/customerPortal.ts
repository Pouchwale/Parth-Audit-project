// THE CUSTOMER NAMES FROM THE GP3 MASTER PORTAL (the owner, 30-Nov-2026: "i want the name should come from the gp3
// master portel"; customers first). Offered in the customer boxes of frontend/src/engine/customerNameDocs.ts.
//
//   * Only this server calls the portal, with the key in backend/.env. The key is never in an answer, an error or a log
//     line: every failure is one of the fixed sentences in PROBLEMS, never the portal's own words.
//   * Only the names are kept. Every other field the portal sends is dropped as it is read.
//   * All the pages are read before anything is saved. If one fails, or no name comes, the last good copy stays (it is
//     in the database, so it outlives a restart). Nobody waits for the portal: the copy is handed over and read again
//     in the background once it is REFRESH_AFTER_MS old, or RETRY_AFTER_MS after a failure.
//
//   GET  /api/portal/customers          { names }   whoever may see a document with a customer box
//   GET  /api/portal/customers/status   the super admin: set up or not, the last good read, what went wrong
//   POST /api/portal/customers/refresh  the super admin: read now

import type { Express, Request, RequestHandler, Response } from "express";
import type { PublicUser } from "./auth.ts";
import { database, registerSchema } from "./db.ts";

export const PAGE_SIZE = 500;
const MAX_PAGES = 200;
const MAX_NAME = 200;
export const REFRESH_AFTER_MS = 6 * 60 * 60 * 1000;
export const RETRY_AFTER_MS = 10 * 60 * 1000;

/** The fields taken as the customer's name, first match first, when MASTER_CUSTOMER_NAME_FIELD is not set. */
const NAME_FIELDS = ["customerName", "customer_name", "companyName", "company_name", "name"] as const;

const PROBLEMS = {
  "not-set-up": "The GP3 portal is not set up: its address, API key or app code is missing in backend/.env.",
  "bad-address": "The portal address in backend/.env is not usable. It must start with https:// and hold no user name or password.",
  refused: "The portal refused the API key or app code.",
  "no-permission": "The portal does not let this key read customers.",
  "too-many": "The portal says it was asked too often. DCRS will try again later.",
  timeout: "The portal took too long to answer.",
  unreachable: "The portal could not be reached.",
  failed: "The portal answered with an error.",
  "bad-answer": "The portal's answer was not a customer list DCRS can read.",
  "no-name-field": "The portal sent customers without a name field DCRS knows. Select the name field for this key, or set MASTER_CUSTOMER_NAME_FIELD.",
  empty: "The portal sent no customers.",
  "not-saved": "The customers were read, but could not be saved.",
} as const;
export type PortalProblem = keyof typeof PROBLEMS;

export class PortalError extends Error {
  readonly problem: PortalProblem;
  constructor(problem: PortalProblem) {
    super(PROBLEMS[problem]);
    this.name = "PortalError";
    this.problem = problem;
  }
}

export interface PortalConfig {
  url: string;
  apiKey: string;
  appCode: string;
  nameField: string;
}

/** The settings, or null when one is missing. The spelling without underscores is taken too: the portal's sample has it. */
export function portalConfig(env: NodeJS.ProcessEnv = process.env): PortalConfig | null {
  const url = (env.MASTER_URL || env.MASTERURL || "").trim();
  const apiKey = (env.MASTER_API_KEY || env.MASTERAPIKEY || "").trim();
  const appCode = (env.MASTER_APP_CODE || env.MASTERAPPCODE || "").trim();
  return url && apiKey && appCode ? { url, apiKey, appCode, nameField: (env.MASTER_CUSTOMER_NAME_FIELD || "").trim() } : null;
}

/** The customers' address. The key only goes over https, except to a portal on this same computer (the tests'). */
function customersUrl(base: string): URL {
  let url: URL;
  try {
    url = new URL(`${base.replace(/\/+$/, "")}/customers`);
  } catch {
    throw new PortalError("bad-address");
  }
  const thisComputer = url.hostname === "127.0.0.1" || url.hostname === "localhost";
  if (url.username || url.password || url.search || url.hash || !(url.protocol === "https:" || (url.protocol === "http:" && thisComputer))) {
    throw new PortalError("bad-address");
  }
  return url;
}

async function readPage(url: URL, config: PortalConfig, timeoutMs: number): Promise<unknown[]> {
  let body: unknown;
  try {
    const res = await fetch(url, {
      headers: { "X-API-Key": config.apiKey, "X-App-Code": config.appCode, "Content-Type": "application/json" },
      // Never followed: the key would go with it to another address.
      redirect: "error",
      // Covers reading the answer too, not only its first byte.
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      await res.body?.cancel();
      throw new PortalError(res.status === 401 ? "refused" : res.status === 403 ? "no-permission" : res.status === 429 ? "too-many" : "failed");
    }
    body = await res.json();
  } catch (err) {
    if (err instanceof PortalError) throw err;
    if (err instanceof SyntaxError) throw new PortalError("bad-answer");
    throw new PortalError(err instanceof Error && err.name === "TimeoutError" ? "timeout" : "unreachable");
  }
  const data = (body as { data?: unknown } | null)?.data;
  if (!Array.isArray(data)) throw new PortalError("bad-answer");
  return data;
}

export interface CustomerRead {
  names: string[];
  /** The portal's field the names were taken from. */
  field: string;
}

/** Every customer's name, from every page: each once, in order. */
export async function readCustomers(config: PortalConfig, timeoutMs = 15_000): Promise<CustomerRead> {
  const base = customersUrl(config.url);
  const rows: Record<string, unknown>[] = [];
  let before = "";
  for (let page = 0; ; page += 1) {
    if (page >= MAX_PAGES) throw new PortalError("bad-answer");
    const url = new URL(base);
    url.searchParams.set("limit", String(PAGE_SIZE));
    url.searchParams.set("offset", String(page * PAGE_SIZE));
    const data = await readPage(url, config, timeoutMs);
    // The same page again: the portal is not moving on, so what it has sent is not the whole list.
    const now = JSON.stringify(data);
    if (data.length > 0 && now === before) throw new PortalError("bad-answer");
    before = now;
    for (const row of data) {
      if (!row || typeof row !== "object" || Array.isArray(row)) throw new PortalError("bad-answer");
      rows.push(row as Record<string, unknown>);
    }
    if (data.length < PAGE_SIZE) break;
  }
  if (rows.length === 0) throw new PortalError("empty");

  // One field for the whole list, so that two kinds of name are never mixed.
  const nameIn = (row: Record<string, unknown>, field: string): string => {
    const value = Object.hasOwn(row, field) ? row[field] : undefined;
    return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, MAX_NAME) : "";
  };
  const field = (config.nameField ? [config.nameField] : NAME_FIELDS).find((f) => rows.some((row) => nameIn(row, f)));
  if (!field) throw new PortalError("no-name-field");
  const names = new Map<string, string>();
  for (const row of rows) {
    const name = nameIn(row, field);
    const key = name.toLowerCase();
    if (name && !names.has(key)) names.set(key, name);
  }
  return { names: [...names.values()].sort((a, b) => a.localeCompare(b, "en")), field };
}

// ---------------------------------------------------------------------------
// the last good copy

registerSchema(`
  CREATE TABLE IF NOT EXISTS portal_customer_names (
    id TEXT PRIMARY KEY,
    names JSONB NOT NULL,
    field TEXT NOT NULL,
    read_at TIMESTAMPTZ NOT NULL
  );
`);

export interface CustomerCopy extends CustomerRead {
  /** ISO time the portal was read. */
  readAt: string;
}

export interface CustomerCopyStore {
  load(): Promise<CustomerCopy | null>;
  save(copy: CustomerCopy): Promise<void>;
}

export function createDatabaseCustomerCopyStore(): CustomerCopyStore {
  return {
    async load() {
      const { rows } = await database().query<{ names: string[]; field: string; read_at: Date }>("SELECT names, field, read_at FROM portal_customer_names WHERE id = 'customers'");
      const row = rows[0];
      return row ? { names: row.names, field: row.field, readAt: new Date(row.read_at).toISOString() } : null;
    },
    async save(copy) {
      await database().query(
        `INSERT INTO portal_customer_names (id, names, field, read_at) VALUES ('customers', $1::jsonb, $2, $3)
         ON CONFLICT (id) DO UPDATE SET names = EXCLUDED.names, field = EXCLUDED.field, read_at = EXCLUDED.read_at`,
        [JSON.stringify(copy.names), copy.field, copy.readAt]
      );
    },
  };
}

// ---------------------------------------------------------------------------
// the routes

export interface CustomerPortalStatus {
  configured: boolean;
  reading: boolean;
  count: number;
  field: string | null;
  lastGoodAt: string | null;
  lastTriedAt: string | null;
  /** What went wrong at the last try, in plain words; null when it went well or was never tried. */
  problem: string | null;
}

export interface CustomerPortalDeps {
  requireAuth: RequestHandler;
  requireAdmin: RequestHandler;
  store: CustomerCopyStore;
  /** Whether this person may see a document with a customer box. */
  mayRead: (user: PublicUser) => Promise<boolean>;
  logActivity: (req: Request, who: PublicUser | null, action: string, target?: string, detail?: string) => void;
  config?: () => PortalConfig | null;
  clock?: () => Date;
  timeoutMs?: number;
}

type AuthedRequest = Request & { user: PublicUser };

export function registerCustomerPortalRoutes(app: Express, deps: CustomerPortalDeps): void {
  const { requireAuth, requireAdmin, store, mayRead, logActivity, config = portalConfig, clock = () => new Date(), timeoutMs } = deps;
  let reading: Promise<void> | null = null;
  let lastTried: Date | null = null;
  let problem: PortalProblem | null = null;

  const readNow = (settings: PortalConfig): Promise<void> => {
    reading ??= (async () => {
      lastTried = clock();
      try {
        const read = await readCustomers(settings, timeoutMs);
        try {
          await store.save({ ...read, readAt: clock().toISOString() });
        } catch {
          throw new PortalError("not-saved");
        }
        problem = null;
      } catch (err) {
        problem = err instanceof PortalError ? err.problem : "failed";
        console.error(`[customer portal] ${PROBLEMS[problem]}`);
      }
    })().finally(() => {
      reading = null;
    });
    return reading;
  };

  const readIfOld = (copy: CustomerCopy | null): void => {
    const settings = config();
    if (!settings) return;
    const now = clock().getTime();
    if (copy && now - new Date(copy.readAt).getTime() < REFRESH_AFTER_MS) return;
    if (lastTried && now - lastTried.getTime() < RETRY_AFTER_MS) return;
    void readNow(settings);
  };

  const statusOf = async (): Promise<CustomerPortalStatus> => {
    const copy = await store.load();
    const configured = config() !== null;
    return {
      configured,
      reading: reading !== null,
      count: copy?.names.length ?? 0,
      field: copy?.field ?? null,
      lastGoodAt: copy?.readAt ?? null,
      lastTriedAt: lastTried?.toISOString() ?? null,
      problem: !configured ? PROBLEMS["not-set-up"] : problem ? PROBLEMS[problem] : null,
    };
  };

  const answer = (work: (req: Request, res: Response) => Promise<void>): RequestHandler => (req, res) => {
    work(req, res).catch(() => {
      console.error("[customer portal] The saved customer names could not be read.");
      if (!res.headersSent) res.status(503).json({ error: "The customer names could not be read. Any name can still be typed." });
    });
  };

  app.get(
    "/api/portal/customers",
    requireAuth,
    answer(async (req, res) => {
      if (!(await mayRead((req as AuthedRequest).user))) {
        res.status(403).json({ error: "The customer names are for the people whose documents name a customer." });
        return;
      }
      const copy = await store.load();
      readIfOld(copy);
      res.setHeader("Cache-Control", "no-store");
      res.json({ names: copy?.names ?? [] });
    })
  );

  app.get(
    "/api/portal/customers/status",
    requireAuth,
    requireAdmin,
    answer(async (_req, res) => {
      res.setHeader("Cache-Control", "no-store");
      res.json(await statusOf());
    })
  );

  app.post(
    "/api/portal/customers/refresh",
    requireAuth,
    requireAdmin,
    answer(async (req, res) => {
      const settings = config();
      if (settings) {
        await readNow(settings);
        logActivity(req, (req as AuthedRequest).user, "Customer names read from the GP3 portal", "", problem ? PROBLEMS[problem] : "Read and saved.");
      }
      res.json(await statusOf());
    })
  );
}
