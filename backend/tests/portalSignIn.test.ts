// SIGNING IN WITH THE GP3 PORTAL'S USERNAME AND PASSWORD (REQUIREMENTS §422).
// Run: npm run test:unit -- portalSignIn
import test from "node:test";
import assert from "node:assert/strict";
import { askPortalSignIn, portalLoginUrl, portalSignInConfig, sameGp3Code } from "../portalSignIn.ts";

const CONFIG = { url: "https://portal.example/api/v1", apiKey: "k", appCode: "APP" };

function fakeFetch(status: number, body: unknown, seen: { url?: string; init?: RequestInit } = {}): typeof fetch {
  return (async (url: URL | string, init?: RequestInit) => {
    seen.url = String(url);
    seen.init = init;
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  }) as typeof fetch;
}

test("the right username and password give the employee's GP3 code, with both headers sent", async () => {
  const seen: { url?: string; init?: RequestInit } = {};
  const r = await askPortalSignIn(" kapila ", "secret", CONFIG, fakeFetch(200, { token: "t", employee: { employeeCode: "GP3.1001", fullName: "Kapila Barad", status: "active" } }, seen));
  assert.deepEqual(r, { ok: true, employeeCode: "GP3.1001", fullName: "Kapila Barad" });
  assert.equal(seen.url, "https://portal.example/api/v1/auth/login");
  const h = seen.init!.headers as Record<string, string>;
  assert.equal(h["X-API-Key"], "k");
  assert.equal(h["X-App-Code"], "APP");
  assert.deepEqual(JSON.parse(String(seen.init!.body)), { username: "kapila", password: "secret" });
});

test("a wrong password, an error answer or a suspended employee is a no", async () => {
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, fakeFetch(401, { error: { code: "INVALID" } })), { ok: false, reason: "wrong" });
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, fakeFetch(200, { error: { code: "INVALID" } })), { ok: false, reason: "wrong" });
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, fakeFetch(200, { employee: { employeeCode: "GP3.1", status: "suspended" } })), { ok: false, reason: "wrong" });
});

test("a portal that is down, not set up or answers nonsense lets nobody in", async () => {
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, fakeFetch(500, {})), { ok: false, reason: "unavailable" });
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, fakeFetch(200, "not json")), { ok: false, reason: "unavailable" });
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, fakeFetch(200, { token: "t", employee: {} })), { ok: false, reason: "unavailable" });
  assert.deepEqual(await askPortalSignIn("a", "b", null, fakeFetch(200, {})), { ok: false, reason: "unavailable" });
  const throws = (async () => {
    throw new Error("down");
  }) as unknown as typeof fetch;
  assert.deepEqual(await askPortalSignIn("a", "b", CONFIG, throws), { ok: false, reason: "unavailable" });
});

test("the key only goes over https, or to this computer", () => {
  assert.ok(portalLoginUrl("https://x.example/api/v1/"));
  assert.ok(portalLoginUrl("http://127.0.0.1:4990/api/v1"));
  assert.equal(portalLoginUrl("http://x.example/api/v1"), null);
  assert.equal(portalLoginUrl("https://u:p@x.example/api/v1"), null);
  assert.equal(portalSignInConfig({ MASTER_URL: "https://x", MASTER_API_KEY: "k" }), null);
});

test("GP3 codes match whatever their spaces and letter case", () => {
  assert.ok(sameGp3Code("GP3.1251", " gp3.1251"));
  assert.ok(!sameGp3Code("GP3.1251", "GP3.1250"));
  assert.ok(!sameGp3Code("", ""));
});
