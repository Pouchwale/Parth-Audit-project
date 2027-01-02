// THE DEVELOPER KIT'S KEY LIST (REQUIREMENTS §499), backend/developerKitKeys.ts:
//   * a key is made with a name and the modules it may read, shown once, kept only as its digest;
//   * a key switched off or deleted is found no more;
//   * a broken or missing list is an empty list, and the public address is an https address with no path.
// Run: npm run test:unit -- developerKitKeys
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addKey,
  digestOf,
  findKey,
  KIT_MODULES,
  parseKitList,
  publicList,
  removeKey,
  setActive,
  setAddress,
  type KitList,
} from "../developerKitKeys.ts";

const EMPTY: KitList = { keys: [], publicAddress: "", apiKeys: [] };
const NOW = new Date("2027-01-02T10:00:00Z");

function made(list: KitList, name: string, modules: string[]) {
  const out = addKey(list, { name, modules }, "admin@gpp.local", NOW);
  if ("wrong" in out) throw new Error(out.wrong);
  return out;
}

describe("the developer kit's key list", () => {
  it("knows every plant department and Scores", () => {
    for (const code of ["SYS", "MKT", "PUR", "STR", "QC", "QA", "PRD", "MNT", "HR", "DISP", "SCORES"]) assert.ok(KIT_MODULES.includes(code), code);
  });

  it("refuses a key with no name, a long name, no modules, an unknown module or a name already used", () => {
    const first = made(EMPTY, "GP3 portal", ["QC"]).list;
    for (const [name, modules] of [
      ["", ["QC"]],
      ["x".repeat(61), ["QC"]],
      ["Other", []],
      ["Other", ["XYZ"]],
      ["gp3 PORTAL", ["HR"]],
    ] as [string, string[]][]) {
      assert.ok("wrong" in addKey(first, { name, modules }, "admin@gpp.local", NOW), `${name} ${modules}`);
    }
  });

  it("makes a key shown once and keeps only its digest", () => {
    const out = made(EMPTY, "GP3 portal", ["qc", "scores"]);
    assert.match(out.key, /^dcrs_kit_[0-9a-f]{64}$/);
    assert.deepEqual(out.made.modules, ["QC", "SCORES"]);
    assert.equal(out.made.active, true);
    assert.equal("digest" in out.made, false);
    assert.equal(out.list.keys[0].digest, digestOf(out.key));
    assert.equal(JSON.stringify(out.list).includes(out.key), false);
    assert.equal(JSON.stringify(publicList(out.list)).includes("digest"), false);
  });

  it("finds a key by itself, not when switched off, deleted or wrong", () => {
    const out = made(EMPTY, "GP3 portal", ["QC"]);
    assert.equal(findKey(out.list, out.key)?.name, "GP3 portal");
    assert.equal(findKey(out.list, out.key + "x"), null);
    assert.equal(findKey(out.list, ""), null);
    const off = setActive(out.list, out.made.id, false)!;
    assert.equal(findKey(off, out.key), null);
    assert.equal(findKey(setActive(off, out.made.id, true)!, out.key)?.name, "GP3 portal");
    assert.equal(findKey(removeKey(out.list, out.made.id)!, out.key), null);
    assert.equal(setActive(out.list, "no-such", false), null);
    assert.equal(removeKey(out.list, "no-such"), null);
  });

  it("reads a broken or missing list as empty", () => {
    assert.deepEqual(parseKitList(null), EMPTY);
    assert.deepEqual(parseKitList("{oops"), EMPTY);
    assert.deepEqual(parseKitList('{"keys":"no"}'), EMPTY);
    const out = made(EMPTY, "GP3 portal", ["QC"]);
    assert.deepEqual(parseKitList(JSON.stringify(out.list)), out.list);
  });

  it("keeps the public address as https with no path", () => {
    assert.ok("wrong" in setAddress(EMPTY, "http://x.example"));
    assert.ok("wrong" in setAddress(EMPTY, "https://x.example/path"));
    const ok = setAddress(EMPTY, "https://chip-bubble-levitator.ngrok-free.dev/");
    assert.ok(!("wrong" in ok));
    assert.equal((ok as KitList).publicAddress, "https://chip-bubble-levitator.ngrok-free.dev");
    assert.equal((setAddress(EMPTY, "") as KitList).publicAddress, "");
  });
});
