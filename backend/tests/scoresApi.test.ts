// THE SCORES API (REQUIREMENTS §488), backend/scoresApi.ts with the engine's "scores" (frontend/src/engineHost/entry.ts):
//   * nothing without the right key, and nothing but the scores at any address;
//   * no super admin, no account switched off, no email, no document in an answer;
//   * the figures are counted from the plant's records, for the period asked;
//   * an answer is kept for a minute, a failure is not, and the key is never said.
// Run: npm run test:unit -- scoresApi
import assert from "node:assert/strict";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { createEngineHost, type EngineHost, type EngineStore } from "../engineHost.ts";
import { askedPeriod, createScoresApi, type ScoreAccount, type ScoresApiDeps } from "../scoresApi.ts";
import { DOCS_JSON } from "./accessFixtures.ts";

const KEY = "test-key-0123456789-0123456789-0123456789";
const account = (id: string, name: string, email: string, departments: string[], more: Partial<ScoreAccount> = {}): ScoreAccount => ({ id, name, email, role: "staff", departments, active: true, gp3No: "", ...more });
const ACCOUNTS = [
  account("u-admin", "Super Admin", "admin@gpp.local", [], { role: "admin" }),
  account("u-ankur", "Ankur Raval", "ankur.raval@gpp.local", ["QC"], { gp3No: "GP3-101" }),
  account("u-left", "Left Person", "left.person@example.com", ["QC"], { active: false }),
];

async function serve(deps: Partial<ScoresApiDeps>): Promise<{ url: string; stop: () => Promise<void> }> {
  const app = createScoresApi({ key: KEY, accounts: async () => ACCOUNTS, read: async () => ({ status: 200, body: { people: [] } }) as never, log: () => undefined, ...deps });
  const server = await new Promise<Server>((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop: () => new Promise((r) => server.close(() => r())) };
}
const withKey = { headers: { Authorization: `Bearer ${KEY}` } };

describe("the scores door", () => {
  it("refuses a short key at the start", () => {
    assert.throws(() => createScoresApi({ key: "short", accounts: async () => [], read: async () => ({}) as never }), /at least 32/);
  });

  it("answers nothing without the right key, and takes it in either header or in the link", async () => {
    let asked = 0;
    const s = await serve({ read: async () => ((asked += 1), { status: 200, body: { people: [] } }) as never });
    try {
      assert.equal((await fetch(`${s.url}/api/v1/scores`)).status, 401);
      assert.equal((await fetch(`${s.url}/api/v1/scores`, { headers: { Authorization: `Bearer ${KEY}x` } })).status, 401);
      assert.equal((await fetch(`${s.url}/api/v1/scores?key=${KEY}x`)).status, 401);
      assert.equal((await fetch(`${s.url}/api/v1/scores?key=`)).status, 401);
      assert.equal((await fetch(`${s.url}/api/v1/scores?key=${KEY}&key=${KEY}`)).status, 401);
      assert.equal(asked, 0);
      assert.equal((await fetch(`${s.url}/api/v1/scores?key=${KEY}`)).status, 200);
      assert.equal((await fetch(`${s.url}/api/v1/scores?month=2026-12&key=${KEY}`)).status, 200);
      assert.equal((await fetch(`${s.url}/api/v1/scores`, withKey)).status, 200);
      assert.equal((await fetch(`${s.url}/api/v1/scores`, { headers: { "X-API-Key": KEY } })).status, 200);
    } finally {
      await s.stop();
    }
  });

  it("has nothing at any other address, and changes nothing", async () => {
    const s = await serve({});
    try {
      for (const p of ["/", "/api/health", "/api/users", "/api/storage", "/api/v1/me", "/api/v1/scores/x"]) assert.equal((await fetch(s.url + p, withKey)).status, 404, p);
      assert.equal((await fetch(`${s.url}/api/v1/scores`, { ...withKey, method: "POST" })).status, 404);
      assert.deepEqual(await (await fetch(`${s.url}/health`)).json(), { ok: true });
    } finally {
      await s.stop();
    }
  });

  it("keeps an answer for a minute, never a failure, and does not say why it failed", async () => {
    let at = 0;
    let asked = 0;
    let broken = true;
    const s = await serve({
      now: () => at,
      read: async () => {
        asked += 1;
        if (broken) throw new Error("postgres://secret");
        return { status: 200, body: { people: [] } } as never;
      },
    });
    try {
      const bad = await fetch(`${s.url}/api/v1/scores`, withKey);
      assert.equal(bad.status, 503);
      assert.doesNotMatch(await bad.text(), /secret|postgres/);
      broken = false;
      for (let i = 0; i < 3; i++) assert.equal((await fetch(`${s.url}/api/v1/scores`, withKey)).status, 200);
      assert.equal(asked, 2);
      at = 61_000;
      await fetch(`${s.url}/api/v1/scores`, withKey);
      assert.equal(asked, 3);
    } finally {
      await s.stop();
    }
  });

  it("stops at 120 calls a minute", async () => {
    const s = await serve({ now: () => 0 });
    try {
      for (let i = 0; i < 120; i++) assert.equal((await fetch(`${s.url}/api/v1/scores`, withKey)).status, 200);
      assert.equal((await fetch(`${s.url}/api/v1/scores`, withKey)).status, 429);
    } finally {
      await s.stop();
    }
  });

  it("reads the period asked for, and says what is wrong with a bad one", () => {
    assert.deepEqual(askedPeriod({}), { period: "this-month" });
    assert.deepEqual(askedPeriod({ period: "last-month" }), { period: "last-month" });
    assert.deepEqual(askedPeriod({ month: "2028-02" }), { from: "2028-02-01", to: "2028-02-29" });
    assert.deepEqual(askedPeriod({ from: "2026-12-01", to: "2026-12-15" }), { from: "2026-12-01", to: "2026-12-15" });
    for (const q of [{ period: "ever" }, { month: "2026-13" }, { from: "2026-12-01" }, { from: "2026-02-30", to: "2026-03-01" }, { from: "2026-12-02", to: "2026-12-01" }, { from: "2020-01-01", to: "2026-01-01" }, { period: "this-month", month: "2026-12" }, { period: ["a", "b"] }])
      assert.ok("wrong" in askedPeriod(q), JSON.stringify(q));
  });
});

describe("the scores themselves, from DCRS's engine", { timeout: 300_000 }, () => {
  let host: EngineHost;
  let door: { url: string; stop: () => Promise<void> };
  const record = (id: string, dueDate: string, extra: Record<string, unknown> = {}) => ({
    id, documentId: "qc-viscosity", periodKey: `qc-viscosity:${id}`, dueDate, status: "In Progress", isDemo: false, data: { header: {}, rows: [] }, history: [],
    createdAt: `${dueDate}T04:00:00.000Z`, updatedAt: `${dueDate}T05:00:00.000Z`, ...extra,
  });

  before(async () => {
    const items = new Map<string, string>([
      ["documents", DOCS_JSON],
      ["records", JSON.stringify([
        record("r1", "2026-09-01", { status: "Completed", submittedBy: "Ankur Raval", submittedAt: "2026-09-01T09:00:00.000Z" }),
        record("r2", "2026-09-02"),
        record("r3", "2026-08-03"),
      ])],
      ["deletions", "[]"],
      ["live-start", JSON.stringify({ date: "2026-08-01" })],
    ]);
    const store: EngineStore = {
      itemSeq: async (_s, key) => (items.has(key) ? 1 : null),
      readItem: async (_s, key) => (items.has(key) ? { key, value: items.get(key)!, version: 1, seq: 1 } : null),
      writeItem: () => Promise.reject(new Error("The scores API only reads.")),
    };
    host = createEngineHost({ store, bundleDir: path.join(os.tmpdir(), "dcrs-engine-host-tests") });
    door = await serve({ read: (caller, op, args) => host.read(caller, op, args, { now: new Date("2026-10-15T10:00:00+05:30") }) });
  });
  after(async () => {
    await door.stop();
    await host.close();
  });

  it("gives staff only, with the figures of the records of that month", async () => {
    const res = await fetch(`${door.url}/api/v1/scores?month=2026-09`, withKey);
    const text = await res.text();
    assert.equal(res.status, 200, text);
    const body = JSON.parse(text);
    assert.deepEqual(body.people.map((p: { name: string }) => p.name), ["Ankur Raval"], "no super admin, nobody switched off");
    assert.doesNotMatch(text, /@|password|qc-viscosity/i, "no email and no document");
    const [ankur] = body.people;
    assert.equal(ankur.gp3No, "GP3-101");
    assert.deepEqual([ankur.due, ankur.done, ankur.neverDone], [2, 1, 1]);
    assert.deepEqual([ankur.score, ankur.scoreText], [-50, "−50"]);
    assert.equal(ankur.onTime + ankur.late, ankur.done);
  });

  it("a month with nothing due has no score, rather than a perfect one", async () => {
    const body = (await (await fetch(`${door.url}/api/v1/scores?month=2026-07`, withKey)).json()) as { people: { due: number; score: number | null; scoreText: string }[] };
    assert.deepEqual([body.people[0].due, body.people[0].score, body.people[0].scoreText], [0, null, "—"]);
  });

  it("is refused to anybody but the server itself", async () => {
    const answer = await host.read({ userId: "u-ankur", userName: "Ankur Raval", email: "ankur.raval@gpp.local", departments: ["QC"], role: "staff", client: "test" }, "scores", { accounts: ACCOUNTS });
    assert.equal(answer.status, 403);
  });
});
