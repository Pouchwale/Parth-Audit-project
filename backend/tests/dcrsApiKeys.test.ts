// THE DCRS API'S KEYS (REQUIREMENTS §501), backend/dcrsApiKeys.ts:
//   * "DcrsApi" + 64 hex letters, shown once; the list keeps a digest, the last 4 letters and a seal bound to the key's id;
//   * 2-60 letter names, known submodules, read only where nothing can be approved, a lasting time, at most 50 working;
//   * the other app's address: https, or http for an office address; no user, password, ? or #; never the home page;
//   * removed stops it and keeps it listed; only a removed or expired key is deleted; expired and removed keys are not found.
// Run: node --test tests/dcrsApiKeys.test.ts (from backend)
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import { addApiKey, apiKeyState, checkAddress, deleteApiKey, findApiKey, isApiKey, isApiKeyShape, loadSecret, removeApiKey, seal, setApiKeyAddress, unseal, type ApiKey } from "../dcrsApiKeys.ts";
import { isBrokenKitList, parseKitList } from "../developerKitKeys.ts";

const SECRET = crypto.randomBytes(32);
const NOW = new Date("2027-01-02T10:00:00Z");
const make = (keys: ApiKey[], name: string, more: Partial<{ scopes: unknown; lasts: string; address: string }> = {}) => {
  const out = addApiKey(keys, { name, scopes: more.scopes ?? ["scores.this-month"], lasts: more.lasts ?? "90d", address: more.address ?? "" }, "admin@gpp.local", NOW, SECRET);
  if ("wrong" in out) throw new Error(out.wrong);
  return out;
};

describe("the DCRS API's keys", () => {
  it("makes a DcrsApi key shown once, keeping its digest, last 4 letters and a seal only this key's id opens", () => {
    const { keys, key, made } = make([], "Scores portal");
    assert.match(key, /^DcrsApi[0-9a-f]{64}$/);
    assert.ok(isApiKeyShape(key));
    assert.equal(made.last4, key.slice(-4));
    assert.ok(!JSON.stringify(made).includes(key), "the listed key has no full key");
    assert.ok(!("digest" in made) && !("sealed" in made));
    const stored = keys[0];
    assert.ok(!JSON.stringify(stored).includes(key), "the stored key holds no full key in plain");
    assert.equal(unseal(stored.sealed, stored.id, SECRET), key);
    assert.equal(unseal(stored.sealed, "api-other", SECRET), null, "bound to its id");
    assert.equal(unseal(stored.sealed, stored.id, crypto.randomBytes(32)), null, "needs this secret");
    assert.equal(unseal("broken", stored.id, SECRET), null);
    assert.equal(made.state, "active");
    assert.equal(made.expiresAt, "2027-04-02T10:00:00.000Z");
    assert.ok(isApiKey(stored));
  });

  it("refuses a short or long name, a name in use, no submodule, an unknown one, approving what can only be read, or no lasting time", () => {
    const { keys } = make([], "Scores portal");
    const wrong = (input: Partial<{ name: string; scopes: unknown; lasts: string; address: string }>) => {
      const out = addApiKey(keys, { name: input.name ?? "New", scopes: input.scopes ?? ["scores.this-month"], lasts: input.lasts ?? "30d", address: input.address ?? "" }, "a", NOW, SECRET);
      assert.ok("wrong" in out, JSON.stringify(input));
    };
    wrong({ name: "x" });
    wrong({ name: "x".repeat(61) });
    wrong({ name: "scores PORTAL" });
    wrong({ scopes: [] });
    wrong({ scopes: ["payments.invoices"] });
    wrong({ scopes: [{ id: "scores.this-month", access: "act" }] });
    wrong({ lasts: "2y" });
    wrong({ address: "http://example.com/api/receive" });
  });

  it("lasts 30 days, 90 days, a year or until removed", () => {
    assert.equal(make([], "AB", { lasts: "30d" }).made.expiresAt, "2027-02-01T10:00:00.000Z");
    assert.equal(make([], "AB", { lasts: "1y" }).made.expiresAt, "2028-01-02T10:00:00.000Z");
    assert.equal(make([], "AB", { lasts: "never" }).made.expiresAt, null);
  });

  it("allows at most 50 working keys; a removed one makes room", () => {
    let keys: ApiKey[] = [];
    for (let i = 0; i < 50; i++) keys = make(keys, `Key ${i}`).keys;
    assert.ok("wrong" in addApiKey(keys, { name: "One more", scopes: ["scores.this-month"], lasts: "30d", address: "" }, "a", NOW, SECRET));
    keys = removeApiKey(keys, keys[0].id, "a", NOW) as ApiKey[];
    assert.ok(!("wrong" in addApiKey(keys, { name: "One more", scopes: ["scores.this-month"], lasts: "30d", address: "" }, "a", NOW, SECRET)));
  });

  it("checks the other app's address", () => {
    assert.deepEqual(checkAddress(""), { address: null });
    assert.deepEqual(checkAddress(" https://their-app.example.com/api/receive "), { address: "https://their-app.example.com/api/receive" });
    for (const ok of ["http://10.1.2.3:8080/in", "http://192.168.1.5/api/receive", "http://172.20.0.1/x", "http://localhost:3000/api/receive", "http://127.0.0.1:9/r"]) assert.ok("address" in checkAddress(ok), ok);
    for (const bad of ["https://their-app.example.com", "https://their-app.example.com/", "http://their-app.example.com/api/receive", "http://172.32.0.1/x", "https://u:p@x.example.com/in", "https://x.example.com/in?a=1", "https://x.example.com/in#a", "ftp://x.example.com/in", "not an address", `https://x.example.com/${"a".repeat(500)}`])
      assert.ok("wrong" in checkAddress(bad), bad);
  });

  it("changes the address; removes (kept, listed as removed); deletes only a removed or expired key", () => {
    let { keys } = make([], "Portal");
    const id = keys[0].id;
    const moved = setApiKeyAddress(keys, id, "https://their-app.example.com/api/receive");
    assert.ok(moved && "keys" in moved);
    keys = moved.keys;
    assert.equal(keys[0].address, "https://their-app.example.com/api/receive");
    assert.ok("wrong" in (setApiKeyAddress(keys, id, "https://their-app.example.com/") as object));
    assert.equal(setApiKeyAddress(keys, "api-none", ""), null);

    assert.ok("wrong" in (deleteApiKey(keys, id, NOW) as object), "a working key is not deleted");
    keys = removeApiKey(keys, id, "admin@gpp.local", NOW) as ApiKey[];
    assert.equal(apiKeyState(keys[0], NOW), "removed");
    assert.equal(keys[0].removedBy, "admin@gpp.local");
    const gone = deleteApiKey(keys, id, NOW);
    assert.ok(gone && "keys" in gone && gone.keys.length === 0);

    const expired = make([], "Old", { lasts: "30d" }).keys;
    const later = new Date(NOW.getTime() + 31 * 86_400_000);
    assert.equal(apiKeyState(expired[0], later), "expired");
    assert.ok(deleteApiKey(expired, expired[0].id, later) && "keys" in (deleteApiKey(expired, expired[0].id, later) as object));
  });

  it("finds a working key by itself only: not wrong, not misshapen, not expired, not removed", () => {
    const first = make([], "Portal", { lasts: "30d" });
    const second = make(first.keys, "Other");
    const keys = second.keys;
    assert.equal(findApiKey(keys, first.key, NOW)?.name, "Portal");
    assert.equal(findApiKey(keys, second.key, NOW)?.name, "Other");
    assert.equal(findApiKey(keys, `DcrsApi${"0".repeat(64)}`, NOW), null);
    assert.equal(findApiKey(keys, first.key.toUpperCase(), NOW), null);
    assert.equal(findApiKey(keys, "", NOW), null);
    assert.equal(findApiKey(keys, first.key, new Date(NOW.getTime() + 31 * 86_400_000)), null, "expired");
    assert.equal(findApiKey(removeApiKey(keys, keys[0].id, "a", NOW) as ApiKey[], first.key, NOW), null, "removed");
  });

  it("keeps apiKeys in the stored list beside the §499 keys; a list that cannot be read is broken and has no keys", () => {
    const { keys } = make([], "Portal");
    const value = JSON.stringify({ keys: [], publicAddress: "", apiKeys: keys });
    assert.equal(parseKitList(value).apiKeys.length, 1);
    assert.equal(isBrokenKitList(value), false);
    assert.equal(isBrokenKitList(null), false);
    assert.equal(isBrokenKitList("{not json"), true);
    assert.equal(parseKitList("{not json").apiKeys.length, 0);
    assert.equal(isBrokenKitList(JSON.stringify({ keys: [], apiKeys: [{ id: 1 }] })), true);
    assert.deepEqual(parseKitList(JSON.stringify({ keys: [], publicAddress: "" })).apiKeys, [], "an older list has none");
  });

  it("makes the seal's secret once and reads it back; a broken secret file is none", () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "dcrs-api-secret-"));
    const file = path.join(dir, "api-key-secret");
    assert.equal(loadSecret(file, false), null);
    const made = loadSecret(file, true);
    assert.equal(made?.length, 32);
    assert.deepEqual(loadSecret(file, false), made);
    assert.equal(unseal(seal("DcrsApiabc", "api-1", made as Buffer), "api-1", loadSecret(file, true) as Buffer), "DcrsApiabc");
    writeFileSync(file, "nonsense");
    assert.equal(loadSecret(file, false), null);
  });
});
