// Adds missing records only (never updates or deletes), so it is safe to run again.
import { TABLES, toRow, canonical } from "./learning-spec";

type Client = { query: (sql: string, values?: unknown[]) => Promise<any> };

export async function backfillSimulator(client: Client, docs: Record<string, any>[]) {
  const t = TABLES.find((x) => x.from === "simulatorLiveAttempts")!;
  const problems = new Map<string, number>();
  const rows = docs.map((d) => toRow(t, d, problems, new Map()));
  if (problems.size) throw new Error("Unsupported values: " + [...problems.keys()].join(", "));
  const name = "edurack_learning.simulator_live_attempts";
  const added = (await client.query(
    `insert into ${name} select * from jsonb_populate_recordset(null::${name}, $1::jsonb) on conflict (id) do nothing`,
    [JSON.stringify(rows)])).rowCount as number;
  const stored = new Map<string, any>((await client.query(`select * from ${name}`)).rows.map((r: any) => [r.id, r]));
  const matched = rows.filter((row) => {
    const back = stored.get(row.id);
    return back && Object.entries(row).every(([c, v]) =>
      canonical(v) === canonical(back[c] instanceof Date ? back[c].toISOString() : back[c]));
  }).length;
  return { mongo: rows.length, added, matched, supabase: stored.size };
}
