// Rules for 1:1 video rooms: who may join, when, and what a signed token says.
// No database or framework imports, so tests can exercise them directly.
// node:crypto is imported lazily (see mentor-auth.ts for why).
import { JOIN_OPENS_MINUTES_BEFORE } from "./session-time";

export type CallRole = "mentor" | "student";
export type CallSourceType = "booking" | "batch_one_on_one" | "admin_test";
export type SignalKind = "offer" | "answer" | "ice" | "restart";

export const CALL_GRACE_MINUTES = 45;
/** A participant who hasn't polled for this long is shown as not in the room. */
export const PRESENCE_WINDOW_MS = 45_000;
export const TEST_TOKEN_TTL_MS = 4 * 60 * 60_000;
export const MAX_SIGNAL_BYTES = 64 * 1024;

export const otherRole = (r: CallRole): CallRole => (r === "mentor" ? "student" : "mentor");

/** Batch sessions store a datetime-local string with no zone ("2026-12-26T17:00"): that is India time. */
export function parseScheduledAt(value: string): Date {
  const zoned = /(z|[+-]\d{2}:?\d{2})$/i.test(value);
  return new Date(zoned ? value : `${value}+05:30`);
}

export type CallSchedule = {
  sourceType: CallSourceType;
  startAt: Date;
  endAt: Date;
  /** Status of the booking or batch session; null for admin tests. */
  sourceStatus: string | null;
};

/** Why this room can't be joined right now, or null when it can. */
export function joinBlockReason(s: CallSchedule, now: Date = new Date()): string | null {
  if (s.sourceType === "admin_test") return null;
  if (s.sourceStatus === "cancelled") return "This session was cancelled.";
  if (s.sourceStatus === "completed") return "This session has been marked complete.";
  if (s.sourceStatus === "no_show") return "This session was closed as missed.";
  if (Number.isNaN(s.startAt.getTime())) return "This session has no valid start time.";
  if (now.getTime() < s.startAt.getTime() - JOIN_OPENS_MINUTES_BEFORE * 60_000)
    return `The room opens ${JOIN_OPENS_MINUTES_BEFORE} minutes before the session starts.`;
  if (now.getTime() > s.endAt.getTime() + CALL_GRACE_MINUTES * 60_000) return "This session has ended.";
  return null;
}

/**
 * The role a verified identity has in a real session room. Admin test rooms are
 * never matched here: they are entered only with a signed test token.
 */
export function roleForIdentity(
  room: { sourceType: CallSourceType; mentorId: string | null; studentUid: string | null },
  identity: { mentorId?: string | null; studentUid?: string | null },
): CallRole | null {
  if (room.sourceType === "admin_test") return null;
  if (identity.mentorId && identity.mentorId === room.mentorId) return "mentor";
  if (identity.studentUid && identity.studentUid === room.studentUid) return "student";
  return null;
}

export function videoSecret(env: Record<string, string | undefined> = process.env): string {
  if (env.VIDEO_ROOM_SECRET) return env.VIDEO_ROOM_SECRET;
  if (env.NODE_ENV === "development" || env.NODE_ENV === "test") return "edurack-local-video-secret";
  throw new Error("Server misconfigured: VIDEO_ROOM_SECRET is not set");
}

export type RoomTicket = { roomId: string; role: CallRole; generation: number; displayName: string; isTest: boolean; exp: number };
export type TestToken = { roomId: string; role: CallRole; exp: number };
type TokenUse = "ticket" | "test";

// The use is part of the signed bytes, so a test link can never pass as a room ticket.
async function hmac(use: TokenUse, body: string, secret: string) {
  const { createHmac } = await import("node:crypto");
  return createHmac("sha256", secret).update(`${use}.${body}`).digest();
}

async function sign(use: TokenUse, payload: object, secret: string): Promise<string> {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${(await hmac(use, body, secret)).toString("base64url")}`;
}

async function verify<T extends { exp: number }>(use: TokenUse, token: string, secret: string, now: number): Promise<T | null> {
  const [body, signature, extra] = String(token).split(".");
  if (!body || !signature || extra !== undefined) return null;
  const { timingSafeEqual } = await import("node:crypto");
  const given = Buffer.from(signature, "base64url");
  const expected = await hmac(use, body, secret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
    return typeof payload.exp === "number" && payload.exp > now ? payload : null;
  } catch {
    return null;
  }
}

export const signRoomTicket = (p: RoomTicket, secret = videoSecret()) => sign("ticket", p, secret);
export const verifyRoomTicket = (t: string, secret = videoSecret(), now = Date.now()) => verify<RoomTicket>("ticket", t, secret, now);
export const signTestToken = (p: TestToken, secret = videoSecret()) => sign("test", p, secret);
export const verifyTestToken = (t: string, secret = videoSecret(), now = Date.now()) => verify<TestToken>("test", t, secret, now);
