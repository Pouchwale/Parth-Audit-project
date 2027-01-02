// THE DEVELOPER KIT'S ROUTES ON DCRS'S SERVER (REQUIREMENTS §498), backend/developerKitRoutes.ts:
//   * the super admin alone makes, switches off and on, deletes keys and sets the public address;
//   * the key is in the answer that makes it and nowhere else: not stored, not listed, not logged;
//   * Try it forwards one call to the API program, and says so in words when the program is not running.
// Run: npm run test:unit -- developerKitRoutes
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express, { type NextFunction, type Request, type Response } from "express";
import type { StoredItem, WriteResult } from "../db.ts";
import { KIT_KEY, KIT_SCOPE } from "../developerKitKeys.ts";
import { registerDeveloperKitRoutes } from "../developerKitRoutes.ts";

const items = new Map<string, StoredItem>();
const store = {
  async readItem(scope: string, key: string): Promise<StoredItem | null> {
    return items.get(`${scope}/${key}`) ?? null;
  },
  async writeItem(scope: string, key: string, value: string, baseVersion: number | null): Promise<WriteResult> {
    const had = items.get(`${scope}/${key}`) ?? null;
    if ((had?.version ?? 0) !== (baseVersion ?? 0)) return { ok: false, current: had };
    const next = { key, value, version: (had?.version ?? 0) + 1, seq: 1 } as StoredItem;
    items.set(`${scope}/${key}`, next);
    return { ok: true, version: next.version, seq: 1 };
  },
};
const logged: string[] = [];

function auth(req: Request, res: Response, next: NextFunction): void {
  const role = req.get("x-test-role");
  if (!role) {
    res.status(401).json({ error: "Sign in." });
    return;
  }
  (req as Request & { user: unknown }).user = { id: "u1", name: "Super Admin", email: "admin@gpp.local", role };
  next();
}
function admin(req: Request, res: Response, next: NextFunction): void {
  if (req.get("x-test-role") !== "admin") {
    res.status(403).json({ error: "Only the system administrator." });
    return;
  }
  auth(req, res, next);
}

let base = "";
let program = "";
let server: Server;
let programServer: Server;
let programSaw: { auth?: string; path?: string } = {};

before(async () => {
  const api = express();
  api.get("/api/v1/qc/records", (req, res) => {
    programSaw = { auth: req.get("authorization"), path: req.originalUrl };
    res.status(200).json({ records: [] });
  });
  programServer = await new Promise<Server>((r) => {
    const s = api.listen(0, "127.0.0.1", () => r(s));
  });
  program = `http://127.0.0.1:${(programServer.address() as AddressInfo).port}`;
  const app = express();
  app.use(express.json());
  registerDeveloperKitRoutes(app, {
    requireAuth: auth,
    requireAdmin: admin,
    logActivity: (_req, _who, action, target = "", detail = "") => logged.push(`${action}|${target}|${detail}`),
    store,
    apiBase: () => program,
  });
  server = await new Promise<Server>((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await new Promise((r) => programServer.close(r));
});

const call = (method: string, path: string, body?: unknown, role = "admin") =>
  fetch(base + path, { method, headers: { "content-type": "application/json", ...(role ? { "x-test-role": role } : {}) }, body: body === undefined || method === "GET" ? undefined : JSON.stringify(body) });

describe("the developer kit's routes", () => {
  it("refuses everybody but the super admin", async () => {
    for (const [m, p] of [["GET", "/api/developer-kit"], ["POST", "/api/developer-kit/keys"], ["DELETE", "/api/developer-kit/keys/x"], ["PUT", "/api/developer-kit/address"], ["POST", "/api/developer-kit/try"]]) {
      assert.equal((await call(m, p, {}, "staff")).status, 403, `${m} ${p}`);
    }
  });

  it("makes a key, shows it once, stores and lists only its digest, and never logs it", async () => {
    const res = await call("POST", "/api/developer-kit/keys", { name: "GP3 portal", modules: ["QC", "SCORES"] });
    assert.equal(res.status, 201);
    const { key, made } = (await res.json()) as { key: string; made: { id: string; name: string } };
    assert.match(key, /^dcrs_kit_/);
    assert.equal(made.name, "GP3 portal");
    const stored = items.get(`${KIT_SCOPE}/${KIT_KEY}`)!.value!;
    assert.equal(stored.includes(key), false);
    assert.equal(stored.includes('"digest"'), true);
    const listed = await (await call("GET", "/api/developer-kit")).text();
    assert.equal(listed.includes("digest"), false);
    assert.equal(listed.includes("GP3 portal"), true);
    assert.equal(logged.some((l) => l.includes(key)), false);
    assert.ok(logged.some((l) => l.startsWith("Developer kit: key made|GP3 portal")));
  });

  it("answers a wrong key request in words", async () => {
    const res = await call("POST", "/api/developer-kit/keys", { name: "", modules: ["QC"] });
    assert.equal(res.status, 400);
    assert.match(((await res.json()) as { error: string }).error, /name/);
  });

  it("switches a key off and on, deletes it, and says when there is no such key", async () => {
    const { made } = (await (await call("POST", "/api/developer-kit/keys", { name: "Other", modules: ["HR"] })).json()) as { made: { id: string } };
    const off = (await (await call("POST", `/api/developer-kit/keys/${made.id}/active`, { active: false })).json()) as { keys: { id: string; active: boolean }[] };
    assert.equal(off.keys.find((k) => k.id === made.id)!.active, false);
    const on = (await (await call("POST", `/api/developer-kit/keys/${made.id}/active`, { active: true })).json()) as { keys: { id: string; active: boolean }[] };
    assert.equal(on.keys.find((k) => k.id === made.id)!.active, true);
    const gone = (await (await call("DELETE", `/api/developer-kit/keys/${made.id}`)).json()) as { keys: { id: string }[] };
    assert.equal(gone.keys.some((k) => k.id === made.id), false);
    assert.equal((await call("DELETE", `/api/developer-kit/keys/${made.id}`)).status, 404);
    assert.equal((await call("POST", "/api/developer-kit/keys/no-such/active", { active: false })).status, 404);
    assert.ok(logged.some((l) => l.startsWith("Developer kit: key switched off|Other")));
    assert.ok(logged.some((l) => l.startsWith("Developer kit: key deleted|Other")));
  });

  it("sets the public address, refusing one that is not https", async () => {
    assert.equal((await call("PUT", "/api/developer-kit/address", { address: "http://x.example" })).status, 400);
    const ok = (await (await call("PUT", "/api/developer-kit/address", { address: "https://chip-bubble-levitator.ngrok-free.dev/" })).json()) as { publicAddress: string };
    assert.equal(ok.publicAddress, "https://chip-bubble-levitator.ngrok-free.dev");
  });

  it("tries a call through the API program with the pasted key", async () => {
    const res = await call("POST", "/api/developer-kit/try", { key: "dcrs_kit_pasted", path: "/api/v1/qc/records?from=2027-01-01" });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { status: number; body: unknown };
    assert.equal(body.status, 200);
    assert.deepEqual(body.body, { records: [] });
    assert.equal(programSaw.auth, "Bearer dcrs_kit_pasted");
    assert.equal(programSaw.path, "/api/v1/qc/records?from=2027-01-01");
    assert.equal(logged.some((l) => l.includes("dcrs_kit_pasted")), false);
  });

  it("refuses a Try it address outside the API", async () => {
    assert.equal((await call("POST", "/api/developer-kit/try", { key: "k", path: "/etc/passwd" })).status, 400);
    assert.equal((await call("POST", "/api/developer-kit/try", { key: "k", path: "http://elsewhere/api/v1/x" })).status, 400);
  });

  it("says in words when the API program is not running", async () => {
    const was = program;
    program = "http://127.0.0.1:9";
    const res = await call("POST", "/api/developer-kit/try", { key: "k", path: "/health" });
    program = was;
    assert.equal(res.status, 502);
    assert.equal(((await res.json()) as { error: string }).error, "The API program is not running on the plant PC.");
  });
});
