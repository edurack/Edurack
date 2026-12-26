// Server/Node-only HMAC-SHA256 signing & verification helpers for video room
// tickets and admin test tokens. Separated from video-room-server.ts so unit
// tests can run without pulling in Vite-only `import.meta.env` clients.

export async function getVideoSigningKey(): Promise<Buffer> {
  const { createHmac } = await import("node:crypto");
  const rawSecret =
    process.env.VIDEO_ROOM_SECRET ||
    process.env.MENTOR_SESSION_SECRET ||
    process.env.ADMIN_PASSKEY ||
    "";
  if (!rawSecret) {
    throw new Error(
      "Server misconfigured: set VIDEO_ROOM_SECRET (or MENTOR_SESSION_SECRET) to enable video call rooms.",
    );
  }
  return createHmac("sha256", rawSecret).update("edurack-video-call-v1").digest();
}

export async function signVideoToken<T extends Record<string, unknown>>(
  payload: T,
  customSecret?: string | Buffer,
): Promise<string> {
  const { createHmac } = await import("node:crypto");
  const key = customSecret ?? (await getVideoSigningKey());
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = createHmac("sha256", key).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export async function verifyVideoToken<T extends { exp?: number }>(
  token: string,
  customSecret?: string | Buffer,
): Promise<T | null> {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const key = customSecret ?? (await getVideoSigningKey().catch(() => null));
  if (!key) return null;

  const expectedSig = createHmac("sha256", key).update(encoded).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
    if (typeof parsed.exp === "number" && Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
