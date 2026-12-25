// Anonymous funnel events. Mongo expired these with a TTL index; here an occasional insert cleans up.
import { contentDb, newId } from "./content-db";

export async function saveFunnelEvent(e: { event: string; path: string; source: string; landing: boolean; detail: string | null }) {
  const db = await contentDb();
  await db.query(
    "insert into edurack_analytics.funnel_events (id, event, path, source, landing, detail, at) values ($1,$2,$3,$4,$5,$6,now())",
    [await newId(), e.event, e.path, e.source, e.landing, e.detail],
  );
  if (Math.random() < 0.002)
    await db.query("delete from edurack_analytics.funnel_events where at < now() - interval '120 days'");
}
