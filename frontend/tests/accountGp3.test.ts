// THE GP3 NO. AN ACCOUNT IS KEPT WITH (REQUIREMENTS §414; engine/accountGp3.ts): compared as HR Master Data compares it,
// only something like a number is kept, and one person never gets a second account.
// Run: npm run test:unit -- accountGp3
import assert from "node:assert/strict";
import { test } from "node:test";
import { hrMasterSeed } from "../src/data/seed/hrMasterSeed";
import { accountGp3Key, accountWithGp3, MAX_GP3_LENGTH, readAccountGp3 } from "../src/engine/accountGp3";
import { sameGp3, searchPeople } from "../src/engine/hrMaster";

test("two numbers are the same exactly where HR Master Data says so", () => {
  const written = ["GP3.1461", "gp3 1461", "GP3 No. 1461", "GP-3/1461", "01461", "1461", " 1461 ", "1462", "GP3.146", "A12", "a 12", "", "  ", "GP3.", "GP3.001", "1"];
  for (const a of written) for (const b of written) assert.equal(accountGp3Key(a) !== "" && accountGp3Key(a) === accountGp3Key(b), sameGp3(a, b), `${a} | ${b}`);
});

test("what is kept: a number as HR writes it, or none; anything else is refused", () => {
  for (const none of [undefined, null, "", "   "]) assert.equal(readAccountGp3(none), "");
  assert.equal(readAccountGp3(" GP3.1461 "), "GP3.1461");
  for (const bad of [1461, {}, ["GP3.1"], "GP3.", "<b>1</b>", "1\n2", "1".repeat(MAX_GP3_LENGTH + 1)]) assert.equal(readAccountGp3(bad), null, JSON.stringify(bad));
});

test("every GP3 No. on HR Master Data can be kept, and finds its person", () => {
  const people = hrMasterSeed();
  const numbered = people.filter((p) => p.gp3No.trim());
  assert.ok(numbered.length >= 445);
  for (const p of numbered) assert.equal(readAccountGp3(p.gp3No), p.gp3No.trim());
  assert.equal(searchPeople("GP3.1461", people).exact?.fullName, "Parth Pravinbhai Raval");
  assert.equal(searchPeople("1461", people).exact?.fullName, "Parth Pravinbhai Raval");
  assert.ok(searchPeople("parth rav", people).candidates.some((p) => p.gp3No === "GP3.1461"));
});

test("the account that already has the number is found, a removed one too; accounts without one never clash", () => {
  const accounts = [{ name: "None" }, { name: "Blank", gp3: "" }, { name: "Parth", gp3: "GP3.1461" }, { name: "Removed", gp3: "GP3.020", removed: true }];
  const holder = (n: string) => accountWithGp3(n, accounts, (a) => a.gp3)?.name;
  assert.equal(holder("1461"), "Parth");
  assert.equal(holder("gp3 20"), "Removed");
  assert.equal(holder("GP3.999"), undefined);
  assert.equal(holder(""), undefined);
});
