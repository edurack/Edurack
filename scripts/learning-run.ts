// Copies batch 1 into new tables inside ONE transaction, compares every record, then ALWAYS rolls back.
// There is deliberately no commit mode.
import { TABLES, ddl, toRow, canonical } from "./learning-spec";

type Client = { query: (sql: string, values?: unknown[]) => Promise<any> };
export type Source = (collection: string) => Promise<Record<string, any>[]>;

export async function dryRun(client: Client, source: Source, ncertSource: string) {
  const problems = new Map<string, number>();
  const extras = new Map<string, number>();
  const report: { table: string; source: number; copied: number; matched: number }[] = [];
  await client.query("begin");
  try {
    await client.query("set local statement_timeout = '120s'");
    await client.query("create schema edurack_learning_check");
    await client.query("revoke all on schema edurack_learning_check from public, anon, authenticated");
    for (const t of TABLES) {
      for (const sql of ddl(t, ncertSource, "edurack_learning_check")) await client.query(sql);
      const rows = (await source(t.from)).map((d) => toRow(t, d, problems, extras));
      const name = `edurack_learning_check."${t.table}"`;
      for (let i = 0; i < rows.length; i += 500)
        await client.query(`insert into ${name} select * from jsonb_populate_recordset(null::${name}, $1::jsonb)`,
          [JSON.stringify(rows.slice(i, i + 500))]);
      const stored = new Map<string, any>((await client.query(`select * from ${name}`)).rows.map((r: any) => [r.id, r]));
      const matched = rows.filter((row) => {
        const back = stored.get(row.id);
        return back && Object.entries(row).every(([c, v]) =>
          canonical(v) === canonical(typeof v === "string" && back[c] instanceof Date ? back[c].toISOString() : back[c]));
      }).length;
      report.push({ table: t.table, source: rows.length, copied: stored.size, matched });
    }
  } finally {
    await client.query("rollback");
  }
  const passed = !problems.size && report.every((r) => r.source === r.copied && r.source === r.matched);
  return { passed, report, problems: Object.fromEntries(problems), extras: Object.fromEntries(extras) };
}
