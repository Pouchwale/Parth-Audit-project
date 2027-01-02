// THE DEVELOPER KIT'S LIST OF ADDRESSES (REQUIREMENTS §499), data/developerKitEndpoints.ts: what the page lists per
// module, the links and curl lines it copies (never with a key), the OpenAPI file and the guide it downloads.
// Run: npm run test:unit -- developerKitEndpoints
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { curlFor, developerGuide, endpointsFor, exampleLink, KIT_PAGE_MODULES, openApiDocument } from "../src/data/developerKitEndpoints";

const BASE = "https://chip-bubble-levitator.ngrok-free.dev";

describe("the developer kit's addresses", () => {
  it("lists a department's documents and records, and nothing of HR or Maintenance's own", () => {
    const paths = endpointsFor("QC").map((e) => e.path);
    assert.deepEqual(paths, ["/api/v1/qc/documents", "/api/v1/qc/documents/{id}", "/api/v1/qc/records", "/api/v1/qc/records/search", "/api/v1/qc/records/{id}"]);
    assert.ok(endpointsFor("HR").some((e) => e.path === "/api/v1/people"));
    assert.ok(endpointsFor("MNT").some((e) => e.path === "/api/v1/equipment"));
    assert.deepEqual(endpointsFor("SCORES").map((e) => e.path), ["/api/v1/scores"]);
    assert.ok(KIT_PAGE_MODULES.includes("SCORES") && KIT_PAGE_MODULES.includes("DISP"));
  });

  it("makes links and curl lines without a key", () => {
    const records = endpointsFor("QC").find((e) => e.path === "/api/v1/qc/records")!;
    const link = exampleLink(BASE, records);
    assert.ok(link.startsWith(`${BASE}/api/v1/qc/records?`));
    assert.equal(link.includes("key="), false);
    const curl = curlFor(BASE, records);
    assert.ok(curl.includes('-H "Authorization: Bearer YOUR_KEY"'));
    assert.ok(curl.includes('-H "ngrok-skip-browser-warning: true"'));
    assert.ok(exampleLink(BASE, endpointsFor("QC")[1]).includes("/api/v1/qc/documents/"));
  });

  it("describes every address in the OpenAPI file, with the bearer key", () => {
    const doc = openApiDocument(BASE) as { openapi: string; servers: { url: string }[]; paths: Record<string, unknown>; components: { securitySchemes: Record<string, unknown> } };
    assert.equal(doc.openapi, "3.0.3");
    assert.equal(doc.servers[0].url, BASE);
    for (const m of KIT_PAGE_MODULES) for (const e of endpointsFor(m)) assert.ok(doc.paths[e.path], e.path);
    assert.ok(doc.components.securitySchemes.bearer);
  });

  it("writes a guide that keeps the key on the other system's server", () => {
    const guide = developerGuide(BASE);
    assert.ok(guide.includes("never from the browser"));
    assert.ok(guide.includes(BASE));
    assert.ok(guide.includes("/api/v1/qc/records"));
    assert.ok(guide.includes("ngrok-skip-browser-warning"));
  });
});
