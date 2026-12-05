import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { databasePoolConfig } from "../src/pool-config";
import { edgeTables, migrationsFolder } from "./migration-helpers";

// Approval-gated maintenance only. Never imported by builds or application code.
// Default mode is read-only; --apply additionally requires explicit confirmation.
// Permits only the reviewed seventh migration: a new, empty edge_week_notes table
// with RLS enabled and PUBLIC/anon/authenticated access revoked.
const NEW_TABLE = "edge_week_notes";
// SHA-256 of drizzle/0006_week_notes.sql as reviewed. Any edit to the file stops this script.
const REVIEWED_SHA256 = "e1f663213181abbb15a72bd13afd21401b8921298e6f81f329e08ae3926960ea";
let stage = "checking approved target";
async function main() {
  const apply = process.argv.includes("--apply");
  assert.ok(process.argv.slice(2).every(arg => arg === "--apply"), "Unexpected argument");
  if (apply) assert.equal(process.env.EDGE_CONFIRM_WEEK_NOTES_MIGRATION, "add-weekly-reviews");
  const expectedProject = process.env.EXPECTED_SUPABASE_PROJECT_REF;
  assert.match(expectedProject ?? "", /^[a-z]{20}$/);
  const target = new URL(process.env.MIGRATION_DATABASE_URL ?? "");
  assert.match(target.hostname, /\.pooler\.supabase\.com$/);
  assert.equal(target.port, "5432");
  assert.equal(decodeURIComponent(target.username), `postgres.${expectedProject}`);
  assert.equal(target.pathname, "/postgres");
  const migrations = readMigrationFiles({ migrationsFolder });
  assert.equal(migrations.length, 7, "Only the reviewed weekly-reviews release is permitted.");
  const file = readFileSync(new URL("../drizzle/0006_week_notes.sql", import.meta.url));
  assert.equal(createHash("sha256").update(file).digest("hex"), REVIEWED_SHA256, "Migration file differs from the reviewed version.");
  const sql = migrations[6]!.sql.join("\n");
  assert.ok(sql.startsWith(`CREATE TABLE "${NEW_TABLE}"`));
  assert.doesNotMatch(sql, /\bDROP\b|\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b|ALTER TABLE "(?!edge_week_notes)/i);
  const pool = new pg.Pool(databasePoolConfig(process.env, true));
  try {
    const client = await pool.connect();
    try {
      stage = "verifying certificate-verified TLS and database identity";
      const stream = (client as unknown as { connection: { stream: { encrypted?: boolean; authorized?: boolean } } }).connection.stream;
      assert.equal(stream.encrypted, true);
      assert.equal(stream.authorized, true);
      assert.equal((await client.query("SELECT current_database() AS name")).rows[0].name, "postgres");
      await client.query("SELECT pg_advisory_lock(hashtext('edge-approved-schema-upgrade'))");
      try {
        if (!apply) await client.query("BEGIN READ ONLY");
        stage = "verifying migration history";
        const history = async () => (await client.query<{ hash: string; created_at: string }>(
          "SELECT hash,created_at FROM drizzle.__drizzle_migrations ORDER BY created_at",
        )).rows;
        const assertHistory = (rows: Awaited<ReturnType<typeof history>>) => rows.forEach((row, i) => {
          assert.equal(row.hash, migrations[i]!.hash);
          assert.equal(Number(row.created_at), migrations[i]!.folderMillis);
        });
        const existing = await history();
        assert.ok(existing.length === 6 || existing.length === 7);
        assertHistory(existing);
        const applied = existing.length === 7;
        const security = async (tables: string[]) => (await client.query(
          `SELECT c.relname,c.relrowsecurity,c.relacl::text AS acl,
            NOT EXISTS (
              SELECT 1 FROM aclexplode(COALESCE(c.relacl,acldefault('r',c.relowner))) a
              LEFT JOIN pg_roles r ON r.oid=a.grantee
              WHERE a.grantee=0 OR r.rolname IN ('anon','authenticated')
            ) AS restricted
           FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
           WHERE n.nspname='public' AND c.relname=ANY($1::text[]) ORDER BY c.relname`, [tables],
        )).rows;
        const tableExists = async () => (await client.query(
          "SELECT to_regclass('public.edge_week_notes') IS NOT NULL AS present",
        )).rows[0].present as boolean;
        const priorTables = edgeTables.filter(table => table !== NEW_TABLE);
        stage = "verifying existing security and schema";
        const beforeSecurity = await security(priorTables);
        assert.equal(beforeSecurity.length, priorTables.length);
        assert.ok(beforeSecurity.every(row => row.relrowsecurity && row.restricted));
        assert.equal(await tableExists(), applied, "Weekly-reviews table state does not match migration history.");
        if (!apply || applied) {
          process.stdout.write(JSON.stringify({
            mode: apply ? "already_applied" : "read_only_audit",
            targetProjectMatched: true, sessionPooler: true, tlsVerified: true,
            migrationsVerified: existing.length, protectedTablesVerified: beforeSecurity.length,
            reviewedChangePending: !applied, credentialsLogged: false,
          }) + "\n");
          return;
        }
        // Compare every existing EDGE table in memory. Never log row contents or hashes.
        const fingerprints = async () => {
          const result = [];
          for (const table of priorTables) {
            assert.match(table, /^edge_[a-z_]+$/);
            result.push((await client.query(
              `SELECT count(*)::text AS count,
                md5(COALESCE(string_agg(md5(to_jsonb(t)::text),'' ORDER BY to_jsonb(t)::text),'')) AS digest
               FROM public.${table} t`,
            )).rows[0]);
          }
          return result;
        };
        const before = await fingerprints();
        stage = "applying only the approved weekly-reviews table";
        await client.query("SET lock_timeout='5s'");
        await migrate(drizzle(client), { migrationsFolder });
        stage = "verifying new table protections and unchanged records";
        const afterHistory = await history();
        assert.equal(afterHistory.length, 7);
        assertHistory(afterHistory);
        assert.equal(await tableExists(), true);
        const [weekSecurity] = await security([NEW_TABLE]);
        assert.ok(weekSecurity?.relrowsecurity && weekSecurity.restricted, "Weekly-reviews table is not locked down.");
        assert.equal((await client.query("SELECT count(*)::int AS n FROM public.edge_week_notes")).rows[0].n, 0);
        assert.deepEqual(await security(priorTables), beforeSecurity);
        assert.deepEqual(await fingerprints(), before, "Existing EDGE records changed during verification.");
        process.stdout.write(JSON.stringify({
          mode: "applied_and_verified", targetProjectMatched: true, sessionPooler: true,
          tlsVerified: true, migrationsVerified: 7, protectedTablesVerified: edgeTables.length,
          existingEdgeRecordsUnchanged: true, weeklyReviewsTableLocked: true, credentialsLogged: false,
        }) + "\n");
      } finally {
        // Also clears an unfinished read-only transaction after an audit failure.
        if (!apply) await client.query("ROLLBACK");
        await client.query("SELECT pg_advisory_unlock(hashtext('edge-approved-schema-upgrade'))");
      }
    } finally { client.release(); }
  } finally { await pool.end(); }
}

main().catch((error: unknown) => {
  const code = (error as { code?: unknown })?.code;
  const category = typeof code === "string" && /^[A-Z0-9_]{1,40}$/.test(code) ? code : "CHECK_FAILED";
  process.stderr.write(`Weekly-reviews migration stopped: stage=${stage}; category=${category}. No credentials or database contents logged. Inspect migration history before retrying.\n`);
  process.exitCode = 1;
});
