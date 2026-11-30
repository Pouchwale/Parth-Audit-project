// THE CUSTOMER NAMES FROM THE GP3 MASTER PORTAL (backend/customerPortal.ts), against a FAKE portal on this computer (the
// real one is never called):
//   * every page is read, with both headers, and only the names are kept, each once;
//   * a wrong key, a missing permission, a slow, broken, empty or repeating portal: a plain sentence, the last good copy kept;
//   * the key is in no answer and no log line, is never sent on by a redirect, and goes over https only;
//   * only a person with a customer document is handed the names, and only the super admin sees the state or reads again.
// Run: npm run test:unit -- customerPortal
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, afterEach, before, beforeEach, test } from "node:test";
import express, { type NextFunction, type Request, type Response } from "express";
import type { PublicUser } from "../auth.ts";
import {
  PAGE_SIZE,
  PortalError,
  REFRESH_AFTER_MS,
  RETRY_AFTER_MS,
  portalConfig,
  readCustomers,
  registerCustomerPortalRoutes,
  type CustomerCopy,
  type CustomerPortalStatus,
  type PortalConfig,
} from "../customerPortal.ts";

const KEY = "test-key-never-shown";
type Answer = (req: http.IncomingMessage, res: http.ServerResponse, offset: number) => void;
let answer: Answer = () => undefined;
let calls: { url: string; headers: http.IncomingHttpHeaders }[] = [];
const json = (res: http.ServerResponse, body: unknown, status = 200) => {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
};
const portal = http.createServer((req, res) => {
  calls.push({ url: req.url ?? "", headers: req.headers });
  answer(req, res, Number(new URL(req.url ?? "/", "http://x").searchParams.get("offset")));
});
let settings: PortalConfig;

// The plant's server, with a store that can be made to fail and a clock that can be moved.
let copy: CustomerCopy | null = null;
let saveFails = false;
let now = new Date("2026-11-30T06:00:00.000Z");
let configured = true;
let base = "";
const logged: string[] = [];
const activity: string[] = [];
const realError = console.error;
const app = express();
const server = http.createServer(app);
const PEOPLE: Record<string, { role: string; reads: boolean }> = {
  admin: { role: "admin", reads: true },
  qc: { role: "staff", reads: true },
  other: { role: "staff", reads: false },
};

before(async () => {
  await new Promise<void>((done) => portal.listen(0, "127.0.0.1", done));
  settings = { url: `http://127.0.0.1:${(portal.address() as AddressInfo).port}/api/v1/`, apiKey: KEY, appCode: "DCRS", nameField: "" };
  const requireAuth = (req: Request, res: Response, next: NextFunction) => {
    const id = String(req.get("x-test-person") ?? "");
    if (!PEOPLE[id]) return void res.status(401).json({ error: "Not authenticated." });
    (req as Request & { user: PublicUser }).user = { id, name: id, role: PEOPLE[id].role } as PublicUser;
    next();
  };
  const requireAdmin = (req: Request, res: Response, next: NextFunction) =>
    (req as Request & { user: PublicUser }).user.role === "admin" ? next() : void res.status(403).json({ error: "No." });
  registerCustomerPortalRoutes(app, {
    requireAuth,
    requireAdmin,
    store: {
      load: async () => copy,
      save: async (c) => {
        if (saveFails) throw new Error("disk");
        copy = c;
      },
    },
    mayRead: async (user) => PEOPLE[user.id].reads,
    logActivity: (_req, who, action, target = "", detail = "") => activity.push(`${who?.name} ${action} ${target} ${detail}`),
    config: () => (configured ? settings : null),
    clock: () => now,
    timeoutMs: 300,
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/portal/customers`;
});
after(() => {
  for (const s of [portal, server]) {
    s.closeAllConnections();
    s.close();
  }
});
beforeEach(() => {
  calls = [];
  console.error = (...args: unknown[]) => void logged.push(args.map(String).join(" "));
});
afterEach(() => {
  console.error = realError;
});

const problemOf = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work;
  } catch (err) {
    assert.ok(err instanceof PortalError, String(err));
    assert.ok(!err.message.includes(KEY));
    return err.problem;
  }
  return "none";
};
const ask = (person: string, path = "", method = "GET") => fetch(base + path, { method, headers: { "x-test-person": person } });
const until = async (ok: () => boolean) => {
  for (let i = 0; i < 100 && !ok(); i += 1) await new Promise((r) => setTimeout(r, 10));
  assert.ok(ok(), "did not happen in a second");
};

test("the settings: all three or none, with or without the underscores", () => {
  assert.equal(portalConfig({}), null);
  assert.equal(portalConfig({ MASTER_URL: "https://x", MASTER_API_KEY: "k" }), null);
  const want = { url: "https://x", apiKey: "k", appCode: "c", nameField: "" };
  assert.deepEqual(portalConfig({ MASTER_URL: " https://x ", MASTER_API_KEY: "k", MASTER_APP_CODE: "c" }), want);
  assert.deepEqual(portalConfig({ MASTERURL: "https://x", MASTERAPIKEY: "k", MASTERAPPCODE: "c" }), want);
});

test("every page is read with both headers; only the names are kept, each once and in order", async () => {
  const all = Array.from({ length: PAGE_SIZE * 2 + 3 }, (_v, i) => ({ id: i, customerName: `Customer ${String(i).padStart(4, "0")}`, phone: "98-secret" }));
  all[PAGE_SIZE * 2] = { id: 1, customerName: "  customer   0001 ", phone: "98-secret" };
  answer = (_req, res, offset) => json(res, { data: all.slice(offset, offset + PAGE_SIZE) });
  const read = await readCustomers(settings);
  assert.equal(read.field, "customerName");
  assert.equal(read.names.length, PAGE_SIZE * 2 + 2);
  assert.equal(read.names[1], "Customer 0001");
  assert.ok(!JSON.stringify(read).includes("secret"));
  assert.deepEqual(calls.map((c) => c.url), [0, 1, 2].map((p) => `/api/v1/customers?limit=${PAGE_SIZE}&offset=${p * PAGE_SIZE}`));
  for (const c of calls) {
    assert.equal(c.headers["x-api-key"], KEY);
    assert.equal(c.headers["x-app-code"], "DCRS");
  }
});

test("a last page that is exactly full is followed by an empty one", async () => {
  answer = (_req, res, offset) => json(res, { data: offset ? [] : Array.from({ length: PAGE_SIZE }, (_v, i) => ({ name: `N${i}` })) });
  assert.equal((await readCustomers(settings)).names.length, PAGE_SIZE);
  assert.equal(calls.length, 2);
});

test("the name's field: the one set in the env file, or none that fits", async () => {
  answer = (_req, res) => json(res, { data: [{ name: "A contact", party: "Nivea India Pvt Ltd" }] });
  assert.deepEqual(await readCustomers({ ...settings, nameField: "party" }), { names: ["Nivea India Pvt Ltd"], field: "party" });
  assert.equal(await problemOf(readCustomers({ ...settings, nameField: "wrong" })), "no-name-field");
  answer = (_req, res) => json(res, { data: [{ code: "C1" }] });
  assert.equal(await problemOf(readCustomers(settings)), "no-name-field");
});

test("each way the portal can fail has its own answer, and never the portal's words", async () => {
  for (const [status, problem] of [[401, "refused"], [403, "no-permission"], [429, "too-many"], [500, "failed"]] as const) {
    answer = (_req, res) => json(res, { error: { code: KEY } }, status);
    assert.equal(await problemOf(readCustomers(settings)), problem);
  }
  for (const body of [{}, null, { data: "x" }, { data: ["x"] }, { data: [null] }]) {
    answer = (_req, res) => json(res, body);
    assert.equal(await problemOf(readCustomers(settings)), "bad-answer", JSON.stringify(body));
  }
  answer = (_req, res) => void res.end("<html>sign in</html>");
  assert.equal(await problemOf(readCustomers(settings)), "bad-answer");
  answer = (_req, res) => json(res, { data: [] });
  assert.equal(await problemOf(readCustomers(settings)), "empty");
  answer = (req) => void req.socket.destroy();
  assert.equal(await problemOf(readCustomers(settings)), "unreachable");
});

test("too slow to start, or stopping half way, is a timeout", async () => {
  answer = () => undefined;
  assert.equal(await problemOf(readCustomers(settings, 100)), "timeout");
  answer = (_req, res) => {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.write('{"data":[');
  };
  assert.equal(await problemOf(readCustomers(settings, 100)), "timeout");
});

test("the same page over and over is not a whole list", async () => {
  const page = Array.from({ length: PAGE_SIZE }, (_v, i) => ({ name: `N${i}` }));
  answer = (_req, res) => json(res, { data: page });
  assert.equal(await problemOf(readCustomers(settings)), "bad-answer");
  assert.equal(calls.length, 2);
});

test("the key goes nowhere else: no redirect is followed, and no plain http beyond this computer", async () => {
  answer = (req, res) => {
    if (req.url?.startsWith("/elsewhere")) return json(res, { data: [{ name: "X" }] });
    res.writeHead(302, { Location: "/elsewhere" });
    res.end();
  };
  assert.equal(await problemOf(readCustomers(settings)), "unreachable");
  assert.equal(calls.length, 1);
  for (const url of ["http://portal.example/api/v1", "not an address", "https://u:p@portal.example/api/v1", "https://portal.example/api/v1?a=1", "ftp://portal.example"]) {
    assert.equal(await problemOf(readCustomers({ ...settings, url })), "bad-address", url);
  }
});

test("the routes: who may read, the background read, and the last good copy through every failure", async () => {
  // Not set up: no names, nothing called, the state says so.
  configured = false;
  assert.deepEqual(await (await ask("qc")).json(), { names: [] });
  assert.match(((await (await ask("admin", "/status")).json()) as CustomerPortalStatus).problem ?? "", /not set up/);
  assert.equal(((await (await ask("admin", "/refresh", "POST")).json()) as CustomerPortalStatus).configured, false);
  assert.equal(calls.length, 0);
  configured = true;

  // Who may.
  assert.equal((await ask("")).status, 401);
  assert.equal((await ask("other")).status, 403);
  assert.equal((await ask("qc", "/status")).status, 403);
  assert.equal((await ask("qc", "/refresh", "POST")).status, 403);
  assert.equal(calls.length, 0);

  // The first person to ask does not wait; the names are there the next time.
  answer = (_req, res) => json(res, { data: [{ name: "Dabur India Ltd" }] });
  assert.deepEqual(await (await ask("qc")).json(), { names: [] });
  await until(() => copy !== null);
  assert.deepEqual(await (await ask("qc")).json(), { names: ["Dabur India Ltd"] });
  assert.equal(calls.length, 1);

  // Old, and the portal refuses: the copy stays, and it is not asked again until RETRY_AFTER_MS has passed.
  now = new Date(now.getTime() + REFRESH_AFTER_MS);
  answer = (_req, res) => json(res, { error: KEY }, 401);
  assert.deepEqual(await (await ask("qc")).json(), { names: ["Dabur India Ltd"] });
  await until(() => logged.some((l) => l.includes("refused")));
  await ask("qc");
  assert.equal(calls.length, 2);
  const state = (await (await ask("admin", "/status")).json()) as CustomerPortalStatus;
  assert.equal(state.count, 1);
  assert.match(state.problem ?? "", /refused/);
  now = new Date(now.getTime() + RETRY_AFTER_MS);
  await ask("qc");
  await until(() => calls.length === 3);

  // A second page that fails saves nothing of the first.
  answer = (_req, res, offset) => (offset ? json(res, {}, 500) : json(res, { data: Array.from({ length: PAGE_SIZE }, (_v, i) => ({ name: `N${i}` })) }));
  const half = (await (await ask("admin", "/refresh", "POST")).json()) as CustomerPortalStatus;
  assert.equal(half.count, 1);
  assert.match(half.problem ?? "", /error/);

  // Read but not saved: said, and the copy stays.
  answer = (_req, res) => json(res, { data: [{ name: "New" }] });
  saveFails = true;
  assert.match(((await (await ask("admin", "/refresh", "POST")).json()) as CustomerPortalStatus).problem ?? "", /not be saved/);
  saveFails = false;
  assert.deepEqual(await (await ask("qc")).json(), { names: ["Dabur India Ltd"] });

  // Well again.
  const well = (await (await ask("admin", "/refresh", "POST")).json()) as CustomerPortalStatus;
  assert.equal(well.problem, null);
  assert.deepEqual(await (await ask("qc")).json(), { names: ["New"] });

  // The key is nowhere it can be seen.
  assert.ok(activity.length > 0 && logged.length > 0);
  assert.ok(!JSON.stringify([logged, activity, state, half, well, copy]).includes(KEY));
});
