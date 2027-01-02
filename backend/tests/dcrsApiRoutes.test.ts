// THE DCRS API'S KEY ROUTES ON DCRS'S SERVER (REQUIREMENTS §501), backend/developerKitRoutes.ts:
//   * only the super admin may open them (a user who is not an administrator is refused, checked on the server);
//   * a key is shown once, in the answer that makes it; the list, the stored item and the activity log never hold it;
//   * change address, remove (kept, listed as removed), delete only a removed or expired key; §499 keys are kept;
//   * every key route answers Cache-Control: no-store; a broken list is said; the sending status and Send now come from the
//     API program's local port, and its absence is said in words.
// Run: node --test tests/dcrsApiRoutes.test.ts (from backend)
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import express, { type NextFunction, type Request, type Response } from "express";
import type { StoredItem, WriteResult } from "../db.ts";
import { loadSecret, unseal } from "../dcrsApiKeys.ts";
import { KIT_KEY, KIT_SCOPE, parseKitList } from "../developerKitKeys.ts";
import { registerDeveloperKitRoutes, SENDER_DOWN } from "../developerKitRoutes.ts";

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
const secretFile = path.join(mkdtempSync(path.join(os.tmpdir(), "dcrs-api-routes-")), "api-key-secret");
let clock = new Date("2027-01-02T10:00:00Z");

function admin(req: Request, res: Response, next: NextFunction): void {
  if (req.get("x-test-role") !== "admin") {
    res.status(403).json({ error: "Only the system administrator." });
    return;
  }
  (req as Request & { user: unknown }).user = { id: "u1", name: "Super Admin", email: "admin@gpp.local", role: "admin" };
  next();
}

let base = "";
let server: Server;
let control: Server;
let controlBase = "";
let controlUp = true;
const controlSaw: string[] = [];

before(async () => {
  const c = express();
  c.get("/status", (_req, res) => {
    controlSaw.push("GET /status");
    res.json({ listBroken: false, keys: {} });
  });
  c.post("/send-now/:id", (req, res) => {
    controlSaw.push(`POST /send-now/${req.params.id}`);
    res.json({ working: true, sending: false, lastTriedAt: null, lastOkAt: null, confirmed: 1, waiting: 0, problem: null, lastUsedAt: null });
  });
  control = await new Promise<Server>((r) => {
    const s = c.listen(0, "127.0.0.1", () => r(s));
  });
  controlBase = `http://127.0.0.1:${(control.address() as AddressInfo).port}`;
  const app = express();
  app.use(express.json());
  registerDeveloperKitRoutes(app, {
    requireAuth: admin,
    requireAdmin: admin,
    logActivity: (_req, _who, action, target = "", detail = "") => logged.push(`${action}|${target}|${detail}`),
    store,
    controlBase: () => (controlUp ? controlBase : "http://127.0.0.1:9"),
    secretFile,
    now: () => clock,
  });
  server = await new Promise<Server>((r) => {
    const s = app.listen(0, "127.0.0.1", () => r(s));
  });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await new Promise((r) => control.close(r));
});

const call = (method: string, p: string, body?: unknown, role = "admin") =>
  fetch(base + p, { method, headers: { "content-type": "application/json", ...(role ? { "x-test-role": role } : {}) }, body: body === undefined || method === "GET" ? undefined : JSON.stringify(body) });
const storedValue = (): string => items.get(`${KIT_SCOPE}/${KIT_KEY}`)?.value ?? "";
let made: { id: string; key: string } = { id: "", key: "" };

describe("the DCRS API's key routes", () => {
  it("refuses a user who is not an administrator, on every route", async () => {
    for (const [m, p] of [
      ["GET", "/api/developer-kit"],
      ["POST", "/api/developer-kit/api-keys"],
      ["PUT", "/api/developer-kit/api-keys/x/address"],
      ["POST", "/api/developer-kit/api-keys/x/remove"],
      ["DELETE", "/api/developer-kit/api-keys/x"],
      ["GET", "/api/developer-kit/api-status"],
      ["POST", "/api/developer-kit/api-keys/x/send-now"],
    ]) {
      assert.equal((await call(m, p, {}, "staff")).status, 403, `${m} ${p}`);
      assert.equal((await call(m, p, {}, "")).status, 403, `${m} ${p} signed out`);
    }
    assert.equal(items.size, 0);
  });

  it("makes a key shown once; the list, the stored item and the log never hold it; no-store on the answers", async () => {
    await call("POST", "/api/developer-kit/keys", { name: "QC portal", modules: ["QC"] });
    const res = await call("POST", "/api/developer-kit/api-keys", { name: "Scores portal", scopes: ["scores.this-month"], lasts: "1y", address: "https://their-app.example.com/api/receive" });
    assert.equal(res.status, 201);
    assert.equal(res.headers.get("cache-control"), "no-store");
    const out = (await res.json()) as { key: string; made: { id: string; last4: string; state: string; address: string; expiresAt: string } };
    assert.match(out.key, /^DcrsApi[0-9a-f]{64}$/);
    assert.equal(out.made.last4, out.key.slice(-4));
    assert.equal(out.made.state, "active");
    assert.equal(out.made.expiresAt, "2028-01-02T10:00:00.000Z");
    made = { id: out.made.id, key: out.key };

    const list = await call("GET", "/api/developer-kit");
    assert.equal(list.headers.get("cache-control"), "no-store");
    const text = await list.text();
    assert.ok(!text.includes(out.key), "not in the list");
    assert.ok(!text.includes('"sealed"') && !text.includes('"digest"'));
    const body = JSON.parse(text) as { keys: unknown[]; apiKeys: { id: string }[]; listBroken: boolean };
    assert.equal(body.keys.length, 1, "the §499 key is kept");
    assert.deepEqual(body.apiKeys.map((k) => k.id), [made.id]);
    assert.equal(body.listBroken, false);

    assert.ok(!storedValue().includes(out.key), "not in the stored item in plain");
    const sealed = parseKitList(storedValue()).apiKeys[0].sealed;
    assert.equal(unseal(sealed, made.id, loadSecret(secretFile, false) as Buffer), out.key, "sealed with the secret file");
    assert.ok(!logged.join("\n").includes(out.key), "not in the activity log");
    assert.ok(logged.some((l) => l.startsWith("DCRS API: key made|Scores portal|")));
  });

  it("refuses a wrong key request in words", async () => {
    for (const body of [{ name: "x", scopes: ["scores.this-month"], lasts: "30d" }, { name: "Other", scopes: [], lasts: "30d" }, { name: "Other", scopes: ["scores.this-month"], lasts: "30d", address: "https://their-app.example.com/" }]) {
      const res = await call("POST", "/api/developer-kit/api-keys", body);
      assert.equal(res.status, 400);
      assert.ok(((await res.json()) as { error: string }).error.length > 10);
    }
  });

  it("changes the address, removes (kept, listed as removed) and deletes only a removed key", async () => {
    let res = await call("PUT", `/api/developer-kit/api-keys/${made.id}/address`, { address: "http://192.168.1.20:8080/api/receive" });
    assert.equal(res.status, 200);
    assert.equal(((await res.json()) as { apiKeys: { address: string }[] }).apiKeys[0].address, "http://192.168.1.20:8080/api/receive");
    assert.equal((await call("PUT", `/api/developer-kit/api-keys/${made.id}/address`, { address: "http://example.com/in" })).status, 400);
    assert.equal((await call("PUT", "/api/developer-kit/api-keys/api-none/address", { address: "" })).status, 404);

    res = await call("DELETE", `/api/developer-kit/api-keys/${made.id}`);
    assert.equal(res.status, 400, "a working key is removed first");
    res = await call("POST", `/api/developer-kit/api-keys/${made.id}/remove`);
    const removed = ((await res.json()) as { apiKeys: { state: string; removedBy: string }[] }).apiKeys[0];
    assert.equal(removed.state, "removed");
    assert.equal(removed.removedBy, "admin@gpp.local");
    res = await call("DELETE", `/api/developer-kit/api-keys/${made.id}`);
    assert.equal(res.status, 200);
    assert.deepEqual(((await res.json()) as { apiKeys: unknown[]; keys: unknown[] }).apiKeys, []);
    assert.equal(parseKitList(storedValue()).keys.length, 1, "the §499 key is still there");
    assert.ok(logged.some((l) => l.startsWith("DCRS API: key removed|Scores portal")));
    assert.ok(logged.some((l) => l.startsWith("DCRS API: key deleted from the list|Scores portal")));
  });

  it("passes the sending status and Send now to the API program's local port; says so when it is not running", async () => {
    let res = await call("GET", "/api/developer-kit/api-status");
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store");
    res = await call("POST", "/api/developer-kit/api-keys/api-abc/send-now");
    assert.equal(res.status, 200);
    assert.deepEqual(controlSaw, ["GET /status", "POST /send-now/api-abc"]);
    controlUp = false;
    res = await call("GET", "/api/developer-kit/api-status");
    assert.equal(res.status, 502);
    assert.equal(((await res.json()) as { error: string }).error, SENDER_DOWN);
    controlUp = true;
  });

  it("says when the stored list is broken", async () => {
    items.set(`${KIT_SCOPE}/${KIT_KEY}`, { key: KIT_KEY, value: "{broken", version: 9, seq: 1 } as StoredItem);
    const body = (await (await call("GET", "/api/developer-kit")).json()) as { listBroken: boolean; apiKeys: unknown[] };
    assert.equal(body.listBroken, true);
    assert.deepEqual(body.apiKeys, []);
  });
});

