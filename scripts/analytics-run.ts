type Client = { query: (sql: string, values?: unknown[]) => Promise<any> };

export async function copyFunnelEvents(client: Client, docs: Record<string, any>[]) {
  const rows = docs.map((d) => ({
    id: String(d._id), event: d.event ?? null, path: d.path ?? null, source: d.source ?? null,
    landing: d.landing ?? null, detail: d.detail ?? null, at: new Date(d.at).toISOString(),
  }));
  let added = 0, found = 0;
  const name = "edurack_analytics.funnel_events";
  for (let i = 0; i < rows.length; i += 500) {
    const batch = JSON.stringify(rows.slice(i, i + 500));
    added += (await client.query(
      `insert into ${name} select * from jsonb_populate_recordset(null::${name}, $1::jsonb) on conflict (id) do nothing`,
      [batch])).rowCount as number;
    // every field must be identical, not just the id
    found += (await client.query(
      `select count(*)::int as n from jsonb_populate_recordset(null::${name}, $1::jsonb) r join ${name} t on t.id = r.id
       where row(t.*) is not distinct from row(r.*)`, [batch])).rows[0].n as number;
  }
  return { mongo: rows.length, added, found };
}
