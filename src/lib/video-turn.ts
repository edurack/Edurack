// SERVER-ONLY. Short-lived ICE credentials from Cloudflare Realtime TURN.

export type IceServer = { urls: string[]; username?: string; credential?: string };

export const STUN_ONLY: IceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478"] }];
export const TURN_TTL_SECONDS = 4 * 60 * 60;

export const turnConfigured = () => Boolean(process.env.CLOUDFLARE_TURN_KEY_ID && process.env.CLOUDFLARE_TURN_API_TOKEN);

/** Browsers block port 53, and an ICE URL on it only adds a timeout. */
export function normalizeIceServers(raw: unknown): IceServer[] {
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list
    .map((s: any) => ({
      urls: ([] as string[]).concat(s?.urls ?? []).filter((u) => typeof u === "string" && !/:53(\?|$)/.test(u)),
      ...(s?.username ? { username: String(s.username), credential: String(s.credential ?? "") } : {}),
    }))
    .filter((s) => s.urls.length > 0);
}

export async function fetchCloudflareIceServers(
  opts: { customIdentifier?: string; ttlSeconds?: number } = {},
  fetcher: typeof fetch = fetch,
): Promise<{ iceServers: IceServer[]; expiresAt: number }> {
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID;
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN;
  if (!keyId || !apiToken) throw new Error("Cloudflare TURN isn't configured: set CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN.");

  const ttl = Math.min(Math.max(opts.ttlSeconds ?? TURN_TTL_SECONDS, 60), 48 * 60 * 60);
  const call = (body: object) =>
    fetcher(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });

  let res = await call({ ttl, ...(opts.customIdentifier ? { customIdentifier: opts.customIdentifier } : {}) });
  // The identifier is only a usage tag; never lose the call over it.
  if (res.status === 400 && opts.customIdentifier) res = await call({ ttl });
  if (!res.ok) {
    const hint = res.status === 401 || res.status === 403 || res.status === 404 ? " Check the TURN key ID and API token." : "";
    throw new Error(`Cloudflare TURN refused the request (HTTP ${res.status}).${hint}`);
  }
  const data = (await res.json()) as { iceServers?: unknown };
  const iceServers = normalizeIceServers(data.iceServers);
  if (!iceServers.some((s) => s.username)) throw new Error("Cloudflare TURN returned no TURN credentials.");
  return { iceServers, expiresAt: Date.now() + ttl * 1000 };
}
