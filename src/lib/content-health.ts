// Read-only marker check for a staged build. Deliberately bypasses contentDb(), which refuses until cutover.
import { databaseOptions } from "./content-db";

export async function contentHealth() {
  try {
    const { Client } = await import("pg");
    const client = new Client(await databaseOptions());
    try {
      await client.connect();
      const { rows } = await client.query(
        "select count(*)::int as markers, count(switched_at)::int as switched from edurack_content.cutover",
      );
      return { ok: true as const, markers: rows[0].markers as number, switched: rows[0].switched as number };
    } finally {
      await client.end();
    }
  } catch (e) {
    const code = String((e as { code?: unknown })?.code ?? "");
    return { ok: false as const, code: /^[A-Z_0-9]{1,32}$/.test(code) ? code : "unavailable" };
  }
}
