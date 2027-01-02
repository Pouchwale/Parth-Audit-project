// RUNS THE SCORES API (backend/scoresApi.ts, REQUIREMENTS §488) as a program of its own, beside DCRS's server:
//
//   npm run scores-api
//
// It listens on this computer alone (127.0.0.1); a tunnel on the same computer carries it to the internet (docs/scores-api.md).
// DCRS's server is not touched: this opens DCRS's database by itself, and every connection is READ ONLY, so PostgreSQL
// refuses any change. DCRS's server must be running, since it is the one that starts the database.
//
// It also answers the Developer kit's read-only addresses for every module (backend/developerKitApi.ts, §499), with
// the keys the super admin makes on DCRS's Developer kit page.
//
// And the DCRS API (§501, backend/dcrsApi.ts, backend/apiSender.ts): /api/v1/me and the submodules' addresses for the DCRS
// API keys, and the sender that sends each key's submodules to the other app's address (2 minutes after it starts, then
// every 10). Its state is backend/data/api-sender-state.json of this folder; the full keys are unlocked with the DCRS
// folder's backend/data/api-key-secret. DCRS's server asks the sender's status and Send now on a second port, on this
// computer alone and never tunnelled.
//
//   SCORES_PORT       the port, 4105 unless given
//   SCORES_API_KEY    the secret key; unset, the one in backend/data/scores-api-key.txt, made at the first start
//   DCRS_FOLDER       the DCRS folder whose own database is read; this folder unless given
//   DATABASE_URL      a PostgreSQL server to read instead
//   SCORES_CONTROL_PORT  the sender's local port for DCRS's server, SCORES_PORT + 1 unless given
import crypto from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import { plantTimeZone, type StoredItem } from "../backend/db.ts";
import { createEngineHost, type EngineStore } from "../backend/engineHost.ts";
import { dataDir, repoRoot } from "../backend/paths.ts";
import { createScoresApi, type ScoreAccount } from "../backend/scoresApi.ts";
import { KIT_KEY, KIT_SCOPE } from "../backend/developerKitKeys.ts";
import { scopeReaders } from "../backend/dcrsApi.ts";
import { loadSecret, SECRET_FILE_NAME } from "../backend/dcrsApiKeys.ts";
import { createSender, createSenderControl } from "../backend/apiSender.ts";

const PORT = Number(process.env.SCORES_PORT || 4105);
const CONTROL_PORT = Number(process.env.SCORES_CONTROL_PORT || PORT + 1);
const SECRET_FILE = path.join(process.env.DCRS_FOLDER || repoRoot, "backend", "data", SECRET_FILE_NAME);
const KEY_FILE = path.join(dataDir, "scores-api-key.txt");

function secretKey(): string {
  if (process.env.SCORES_API_KEY) return process.env.SCORES_API_KEY.trim();
  if (!existsSync(KEY_FILE)) {
    writeFileSync(KEY_FILE, `dcrs_${crypto.randomBytes(32).toString("hex")}\n`, { mode: 0o600 });
    console.log(`A new secret key was made. It is in ${KEY_FILE}`);
  }
  return readFileSync(KEY_FILE, "utf-8").trim();
}

/** DCRS's own database on this computer (backend/db.ts embeddedDatabaseUrl), which its server has started. */
function databaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const file = path.join(process.env.DCRS_FOLDER || repoRoot, "backend", "data", "postgres-password");
  if (!existsSync(file)) throw new Error(`No DCRS database here: ${file} is missing. Set DCRS_FOLDER to the DCRS folder.`);
  return `postgres://postgres:${encodeURIComponent(readFileSync(file, "utf-8").trim())}@127.0.0.1:${Number(process.env.EMBEDDED_PG_PORT ?? 5433)}/dcrs`;
}

const pool = new pg.Pool({
  connectionString: databaseUrl(),
  max: 2,
  application_name: "dcrs-scores-api",
  connectionTimeoutMillis: 10_000,
  onConnect: async (client) => {
    await client.query("SET default_transaction_read_only = on");
    await client.query("SET statement_timeout = '30s'");
    await client.query("SELECT set_config('TimeZone', $1, false)", [plantTimeZone()]);
  },
});
pool.on("error", (err) => console.error("[scores api] database:", err.message));

const store: EngineStore = {
  async itemSeq(scope, key) {
    const { rows } = await pool.query<{ seq: string }>("SELECT seq::text AS seq FROM app_storage WHERE scope = $1 AND key = $2", [scope, key]);
    return rows[0] ? Number(rows[0].seq) : null;
  },
  async readItem(scope, key) {
    const { rows } = await pool.query<StoredItem & { seq: string }>("SELECT key, value, version, seq::text AS seq FROM app_storage WHERE scope = $1 AND key = $2", [scope, key]);
    return rows[0] ? { ...rows[0], seq: Number(rows[0].seq) } : null;
  },
  writeItem: () => Promise.reject(new Error("The scores API only reads.")),
};

/** The accounts on the list, as the dashboard's directory has them; no password is read. */
async function accounts(): Promise<ScoreAccount[]> {
  const { rows } = await pool.query<{ id: string; name: string; email: string; role: string; departments: string | null; active: boolean | null; gp3_no: string | null }>(
    "SELECT id, name, email, role, departments, active, gp3_no FROM users WHERE removed_at IS NULL ORDER BY created_at"
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    departments: String(r.departments ?? "").split(",").map((c) => c.trim().toUpperCase()).filter(Boolean),
    active: r.active !== false,
    gp3No: r.gp3_no ?? "",
  }));
}

const engine = createEngineHost({ store });
/** The Developer kit's key list (REQUIREMENTS §499), written by DCRS's server; only its digests are in it. */
async function kitList(): Promise<string | null> {
  const { rows } = await pool.query<{ value: string | null }>("SELECT value FROM app_storage WHERE scope = $1 AND key = $2", [KIT_SCOPE, KIT_KEY]);
  return rows[0]?.value ?? null;
}

const read = (caller: Parameters<typeof engine.read>[0], op: string, args: Record<string, unknown>) => engine.read(caller, op, args);
const readScope = scopeReaders({ read, accounts });
const sender = createSender({
  kitList,
  readScope,
  secret: () => {
    try {
      return loadSecret(SECRET_FILE, false);
    } catch {
      return null;
    }
  },
  stateFile: path.join(dataDir, "api-sender-state.json"),
});
const app = createScoresApi({ key: secretKey(), accounts, kitList, read, readScope, used: sender.used });
const server = app.listen(PORT, "127.0.0.1", () => {
  console.log(`Scores API ready on http://127.0.0.1:${PORT}/api/v1/scores (this computer alone, read only).`);
  engine.warm().catch((err: unknown) => console.error("[scores api] the engine did not start:", err instanceof Error ? err.message : err));
});
server.on("error", (err) => {
  console.error(`[scores api] could not listen on port ${PORT}: ${err.message}`);
  process.exit(1);
});
const control = createSenderControl(sender).listen(CONTROL_PORT, "127.0.0.1", () => {
  console.log(`DCRS API sender ready: first run in 2 minutes, then every 10 (status for DCRS on 127.0.0.1:${CONTROL_PORT}).`);
  sender.start();
});
control.on("error", (err) => {
  console.error(`[dcrs api sender] could not listen on port ${CONTROL_PORT}: ${err.message}`);
  process.exit(1);
});
