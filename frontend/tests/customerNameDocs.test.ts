// THE BOXES THAT OFFER THE GP3 PORTAL'S CUSTOMER NAMES (engine/customerNameDocs.ts): each one is a one-line text box of a
// real document, no other customer box is missed, and F/MKT/01 stays by hand (§322).
// Run: npm run test:unit -- customerNameDocs
import assert from "node:assert/strict";
import { test } from "node:test";
import { getLogSheetLayout } from "../src/data/seed/logSheetLayouts";
import { SEED_DOCUMENTS } from "../src/data/seed/documentDefinitions";
import { CUSTOMER_NAME_BOXES, CUSTOMER_NAME_DOC_IDS, CUSTOMER_NAMES_LIST, customerNameLists } from "../src/engine/customerNameDocs";

const OWN_PAGES = ["capa-customer-complaint", "capa-complaint-ack"];
const boxesOf = (id: string) => {
  const layout = getLogSheetLayout(id);
  return layout ? [...layout.headerFields, ...layout.columns, ...(layout.footerFields ?? [])] : [];
};

test("every box is a text box of a document in the system", () => {
  const ids = new Set(SEED_DOCUMENTS.map((d) => d.id));
  for (const id of CUSTOMER_NAME_DOC_IDS) {
    assert.ok(ids.has(id), id);
    if (OWN_PAGES.includes(id)) continue;
    for (const key of CUSTOMER_NAME_BOXES[id]) {
      const box = boxesOf(id).find((b) => b.key === key);
      assert.equal(box?.type, "text", `${id} ${key}`);
      assert.ok(!(box as { multiline?: boolean }).multiline, `${id} ${key} could not offer a list`);
    }
  }
});

test("no customer name box of a log sheet is missed", () => {
  const missed: string[] = [];
  for (const { id } of SEED_DOCUMENTS) {
    for (const { key } of boxesOf(id)) {
      if (/^(customer|customerName|partyName|clientName|previousPoCustomerName|newPoCustomerName)$/.test(key) && !CUSTOMER_NAME_BOXES[id]?.includes(key)) missed.push(`${id} ${key}`);
    }
  }
  assert.deepEqual(missed, []);
});

test("F/MKT/01 and a document with no customer offer nothing", () => {
  assert.equal(customerNameLists("mkt-customer-feedback"), undefined);
  assert.equal(customerNameLists("qc-viscosity"), undefined);
  assert.equal(customerNameLists("constructor"), undefined);
  assert.deepEqual(customerNameLists("prd-cutting-logbook"), { customer: CUSTOMER_NAMES_LIST });
});
