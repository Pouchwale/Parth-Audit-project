// THE DEVELOPER KIT'S LIST OF ADDRESSES (REQUIREMENTS §499): what the Scores API program answers for a key
// (backend/developerKitApi.ts, backend/scoresApi.ts), written once here for the super admin's Developer kit page — its
// lists per module, the links and curl lines it copies (never with a key), the OpenAPI file and the guide it downloads.
import { PLANT_DEPARTMENTS } from "./seed/documentDepartments";

export interface KitEndpoint {
  module: string;
  method: "GET";
  path: string;
  summary: string;
  params: { name: string; example: string; note: string; inPath?: boolean }[];
}

/** The page's tabs: every department, then the scores. */
export const KIT_PAGE_MODULES: readonly string[] = [...PLANT_DEPARTMENTS.map((d) => d.code), "SCORES"];

export const kitModuleName = (code: string): string => (code === "SCORES" ? "Scores" : PLANT_DEPARTMENTS.find((d) => d.code === code)?.name ?? code);

const RANGE = [
  { name: "from", example: "2027-01-01", note: "first date, YYYY-MM-DD (default: 31 days before to)" },
  { name: "to", example: "2027-01-31", note: "last date, YYYY-MM-DD (default: today)" },
];

export function endpointsFor(module: string): KitEndpoint[] {
  if (module === "SCORES") {
    return [
      {
        module,
        method: "GET",
        path: "/api/v1/scores",
        summary: "Every user's score (super admins left out), as the dashboard counts it.",
        params: [{ name: "period", example: "this-month", note: "this-month, last-month, last-3-months or this-year; or month=2026-12; or from and to" }],
      },
    ];
  }
  const m = module.toLowerCase();
  const name = kitModuleName(module);
  const list: KitEndpoint[] = [
    { module, method: "GET", path: `/api/v1/${m}/documents`, summary: `The documents (formats) of ${name}.`, params: [{ name: "limit", example: "200", note: "at most 200" }] },
    { module, method: "GET", path: `/api/v1/${m}/documents/{id}`, summary: `One document of ${name}, with its latest records.`, params: [{ name: "id", example: "DOCUMENT_ID", note: "a document's id from the list above", inPath: true }] },
    {
      module,
      method: "GET",
      path: `/api/v1/${m}/records`,
      summary: `Records of ${name} between two dates.`,
      params: [...RANGE, { name: "status", example: "Verified", note: "Due, In Progress, Submitted, Pending Verification, Verified…" }, { name: "documentId", example: "", note: "one document only" }, { name: "limit", example: "50", note: "at most 200; offset for the next page" }],
    },
    { module, method: "GET", path: `/api/v1/${m}/records/search`, summary: `Records of ${name} found by words written on them.`, params: [{ name: "q", example: "batch", note: "the words to look for" }, ...RANGE] },
    { module, method: "GET", path: `/api/v1/${m}/records/{id}`, summary: `One record of ${name}, whole, with its history.`, params: [{ name: "id", example: "RECORD_ID", note: "a recordId from the lists above", inPath: true }] },
  ];
  if (module === "HR") list.push({ module, method: "GET", path: "/api/v1/people", summary: "HR Master Data: every person's name, GP3 No., designation and department.", params: [] });
  if (module === "MNT") list.push({ module, method: "GET", path: "/api/v1/equipment", summary: "The equipment list, F/MNT/01: the machines.", params: [{ name: "q", example: "", note: "a machine number or words; left out, every machine" }, { name: "limit", example: "100", note: "at most 100" }] });
  return list;
}

/** The full address with the examples filled in: what Copy link copies. No key: that goes in a header. */
export function exampleLink(base: string, e: KitEndpoint): string {
  let path = e.path;
  const query: string[] = [];
  for (const p of e.params) {
    if (p.inPath) path = path.replace(`{${p.name}}`, encodeURIComponent(p.example));
    else if (p.example) query.push(`${p.name}=${encodeURIComponent(p.example)}`);
  }
  return `${base}${path}${query.length ? `?${query.join("&")}` : ""}`;
}

export function curlFor(base: string, e: KitEndpoint): string {
  return `curl "${exampleLink(base, e)}" -H "Authorization: Bearer YOUR_KEY" -H "ngrok-skip-browser-warning: true"`;
}

export function openApiDocument(base: string): object {
  const paths: Record<string, unknown> = {};
  for (const module of KIT_PAGE_MODULES) {
    for (const e of endpointsFor(module)) {
      paths[e.path] = {
        get: {
          summary: e.summary,
          tags: [kitModuleName(module)],
          parameters: e.params.map((p) => ({ name: p.name, in: p.inPath ? "path" : "query", required: !!p.inPath, description: p.note, schema: { type: "string" }, ...(p.example ? { example: p.example } : {}) })),
          responses: {
            "200": { description: "The answer, JSON." },
            "401": { description: "The key is missing, wrong or switched off." },
            "404": { description: "Nothing here for this key: another module, or no such thing." },
            "429": { description: "More than 120 calls in a minute from this key." },
            "503": { description: "DCRS cannot answer just now; try again in a minute." },
          },
        },
      };
    }
  }
  return {
    openapi: "3.0.3",
    info: { title: "DCRS read-only API (Developer kit)", version: "1.0.0", description: "Read-only addresses of DCRS, the plant's document system. Call from your server with your key; never from a browser." },
    servers: [{ url: base }],
    security: [{ bearer: [] }],
    components: { securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "The key the DCRS super admin gave you." } } },
    paths,
  };
}

/** The one-page guide for the other system's developer (and their AI agent), in plain English. */
export function developerGuide(base: string): string {
  const rows = KIT_PAGE_MODULES.flatMap((m) => endpointsFor(m).map((e) => `| ${kitModuleName(m)} | \`GET ${e.path}\` | ${e.summary} |`));
  return [
    "# DCRS read-only API: developer guide",
    "",
    "DCRS is the plant's document system. These addresses let your system read its data. They only read: nothing can be changed through them.",
    "Give this whole file to your AI agent and say which data to show.",
    "",
    "## 1. What you are given",
    "",
    "| Name | Value | Where it goes |",
    "|---|---|---|",
    `| \`DCRS_API_URL\` | \`${base || "(the address the DCRS super admin gives you)"}\` | a secret / environment variable |`,
    "| `DCRS_API_KEY` | sent to you separately by the DCRS super admin | a secret / environment variable, never in code, Git or a web page |",
    "",
    "A key reads only the modules the super admin ticked for it. `GET /api/v1/modules` says which.",
    "",
    "## 2. The rule that matters most",
    "",
    "Call DCRS from your server, never from the browser. A key in a web page can be read by anyone who opens the page. Make a route on your own server that calls DCRS with the key, and let your pages call that route.",
    "",
    "## 3. Every call",
    "",
    "```",
    "GET {DCRS_API_URL}/api/v1/...",
    "Authorization: Bearer {DCRS_API_KEY}",
    "ngrok-skip-browser-warning: true",
    "```",
    "",
    "| Module | Address | Answers |",
    "|---|---|---|",
    ...rows,
    "",
    "## 4. When it does not answer",
    "",
    "| What you get | Meaning | What to do |",
    "|---|---|---|",
    "| 401 | the key is missing, wrong or switched off | check the secret; ask the DCRS super admin |",
    "| 404 | nothing for this key here (another module, or no such thing) | check the address and the key's modules |",
    "| 429 | more than 120 calls in a minute | call less often |",
    "| 503 | DCRS cannot answer just now | try again in a minute |",
    "| no answer, 502, or an HTML page | the plant's PC or its link is off | show the last saved answer |",
    "",
    "The plant's PC can be off. Save the last good answer and show it with the time it was fetched. Asking every 10 minutes is enough.",
    "",
    "## 5. Example (Node.js, on your server)",
    "",
    "```js",
    "const r = await fetch(`${process.env.DCRS_API_URL}/api/v1/qc/records?from=2027-01-01&to=2027-01-31`, {",
    "  headers: { Authorization: `Bearer ${process.env.DCRS_API_KEY}`, \"ngrok-skip-browser-warning\": \"true\" },",
    "  signal: AbortSignal.timeout(30_000),",
    "});",
    "if (!r.ok) throw new Error(`DCRS answered ${r.status}`);",
    "const answer = await r.json();",
    "```",
    "",
  ].join("\n");
}
