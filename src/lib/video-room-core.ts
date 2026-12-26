// Pure shared types, URL helpers, authorization rules, and Cloudflare TURN
// adapter for Edurack 1:1 mentorship video calls. Safe for both client
// bundles and Node unit tests (no static Node-only imports).

import { JOIN_OPENS_MINUTES_BEFORE } from "./session-time";

export type CallRole = "mentor" | "student";
export type RoomSourceType = "booking" | "batch_one_on_one" | "admin_test";
export type RoomStatus = "scheduled" | "live" | "ended" | "cancelled";
export type SignalKind = "join" | "offer" | "answer" | "ice" | "ice_restart" | "bye";

export type IceServerConfig = {
  urls: string | string[];
  username?: string;
  credential?: string;
};

export type VideoRoomRecord = {
  id: string;
  roomCode: string;
  sourceType: RoomSourceType;
  bookingId: string | null;
  batchSessionId: string | null;
  batchId: string | null;
  mentorId: string | null;
  studentUid: string | null;
  createdByAdminUid: string | null;
  title: string;
  mentorName: string;
  studentName: string;
  durationMinutes: number;
  scheduledStartAt: string;
  scheduledEndAt: string;
  status: RoomStatus;
  forceTurnRelay: boolean;
  mentorGeneration: number;
  studentGeneration: number;
  mentorJoinedAt: string | null;
  studentJoinedAt: string | null;
  endedAt: string | null;
  endedBy: string | null;
  createdAt: string;
};

export type RoomTicketPayload = {
  v: 1;
  typ: "room_ticket";
  roomId: string;
  roomCode: string;
  role: CallRole;
  generation: number;
  sourceType: RoomSourceType;
  exp: number;
};

export type AdminTestTokenPayload = {
  v: 1;
  typ: "admin_test";
  roomId: string;
  roomCode: string;
  role: CallRole;
  adminUid: string;
  exp: number;
};

export type CallIdentity =
  | { kind: "test_token"; payload: AdminTestTokenPayload }
  | { kind: "mentor"; mentorId: string }
  | { kind: "student"; studentUid: string };

export const CALL_END_GRACE_MINUTES = 45;
export const ADMIN_TEST_TOKEN_TTL_MS = 4 * 60 * 60 * 1000;
export const ROOM_TICKET_TTL_MS = 4 * 60 * 60 * 1000;

export function buildCallPath(roomCode: string, testToken?: string): string {
  const base = `/call/${encodeURIComponent(roomCode)}`;
  return testToken ? `${base}?testToken=${encodeURIComponent(testToken)}` : base;
}

export function buildCallUrl(siteUrl: string, roomCode: string, testToken?: string): string {
  return `${siteUrl.replace(/\/+$/, "")}${buildCallPath(roomCode, testToken)}`;
}

/**
 * Extracts the Edurack room code when `meetingLink` points to an internal
 * `/call/:roomCode` room (relative path or full URL). Returns null for
 * external links like meet.google.com or zoom.us.
 */
export function extractCallRoomCode(link: string | null | undefined): string | null {
  if (!link) return null;
  const trimmed = link.trim();
  const relMatch = trimmed.match(/^\/call\/([A-Za-z0-9_-]{8,128})(?:[?#].*)?$/);
  if (relMatch) return relMatch[1];
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    const isEdurackOrLocal =
      host === "edurack.in" ||
      host.endsWith(".edurack.in") ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".vercel.app");
    if (!isEdurackOrLocal) return null;
    const m = u.pathname.match(/^\/call\/([A-Za-z0-9_-]{8,128})\/?$/);
    return m ? m[1] : null;
  } catch {
    return null;
  }
}

export function canEnterCallWindow(
  room: Pick<VideoRoomRecord, "sourceType" | "status" | "scheduledStartAt" | "scheduledEndAt">,
  nowMs: number = Date.now(),
): { ok: true } | { ok: false; reason: string } {
  if (room.status === "cancelled") {
    return { ok: false, reason: "This session was cancelled, so its call room is closed." };
  }
  if (room.status === "ended") {
    return { ok: false, reason: "This session has already ended." };
  }
  if (room.sourceType === "admin_test") {
    // Admin test rooms stay open until explicitly ended or past 6 hours.
    const maxEnd = new Date(room.scheduledEndAt).getTime() + 6 * 60 * 60 * 1000;
    if (nowMs > maxEnd) return { ok: false, reason: "This test session has expired. Create a fresh test room in Admin Video Call Lab." };
    return { ok: true };
  }

  const startMs = new Date(room.scheduledStartAt).getTime();
  const endMs = new Date(room.scheduledEndAt).getTime();
  const opensAt = startMs - JOIN_OPENS_MINUTES_BEFORE * 60_000;
  const closesAt = endMs + CALL_END_GRACE_MINUTES * 60_000;

  if (nowMs < opensAt) {
    return { ok: false, reason: `This call room opens ${JOIN_OPENS_MINUTES_BEFORE} minutes before the scheduled start time.` };
  }
  if (nowMs > closesAt) {
    return { ok: false, reason: "This session's scheduled window has already closed." };
  }
  return { ok: true };
}

export function validateParticipantAuthorization(
  room: Pick<VideoRoomRecord, "id" | "sourceType" | "mentorId" | "studentUid">,
  identity: CallIdentity,
  nowMs: number = Date.now(),
): { ok: true; role: CallRole } | { ok: false; reason: string } {
  if (room.sourceType === "admin_test") {
    if (identity.kind !== "test_token") {
      return { ok: false, reason: "Admin test rooms require a valid signed test link." };
    }
    const p = identity.payload;
    if (p.typ !== "admin_test" || p.roomId !== room.id) {
      return { ok: false, reason: "This test token does not match the requested call room." };
    }
    if (nowMs > p.exp) {
      return { ok: false, reason: "This test link has expired. Generate a new test call in Admin Video Call Lab." };
    }
    return { ok: true, role: p.role };
  }

  // Production rooms (`booking` / `batch_one_on_one`) strictly reject test tokens.
  if (identity.kind === "test_token") {
    return { ok: false, reason: "Test tokens cannot join live student–mentor sessions." };
  }
  if (identity.kind === "mentor") {
    if (!room.mentorId || identity.mentorId !== room.mentorId) {
      return { ok: false, reason: "You are not the assigned mentor for this 1:1 session." };
    }
    return { ok: true, role: "mentor" };
  }
  if (!room.studentUid || identity.studentUid !== room.studentUid) {
    return { ok: false, reason: "This 1:1 call room belongs to a different student account." };
  }
  return { ok: true, role: "student" };
}

/**
 * Computes deterministic WebRTC Perfect Negotiation polarity.
 * Mentor acts as impolite (initiates offer overrides); student is polite.
 */
export function isPolitePeer(role: CallRole): boolean {
  return role === "student";
}

export type CloudflareTurnResult = {
  iceServers: IceServerConfig[];
  ttlSeconds: number;
  latencyMs: number;
};

export async function fetchCloudflareTurnServers(params: {
  keyId: string;
  apiToken: string;
  customIdentifier?: string;
  ttlSeconds?: number;
  fetchImpl?: typeof fetch;
}): Promise<CloudflareTurnResult> {
  const keyId = params.keyId.trim();
  const apiToken = params.apiToken.trim();
  if (!keyId || !apiToken) {
    throw new Error("Cloudflare TURN credentials are missing on the server (CLOUDFLARE_TURN_KEY_ID / CLOUDFLARE_TURN_API_TOKEN).");
  }

  const ttlSeconds = Math.max(60, Math.min(172_800, Math.round(params.ttlSeconds ?? 7200)));
  const customIdentifier = params.customIdentifier?.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 64);
  const fetcher = params.fetchImpl ?? fetch;
  const startedAt = Date.now();

  const endpoint = `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(keyId)}/credentials/generate-ice-servers`;
  const res = await fetcher(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ttl: ttlSeconds,
      ...(customIdentifier ? { customIdentifier } : {}),
    }),
  });

  const latencyMs = Math.max(1, Date.now() - startedAt);
  if (!res.ok) {
    const bodyText = await res.text().catch(() => "");
    throw new Error(`Cloudflare TURN API error (${res.status}): ${bodyText.slice(0, 200) || res.statusText}`);
  }

  const json = (await res.json()) as { iceServers?: unknown };
  const rawList = Array.isArray(json.iceServers) ? json.iceServers : [];
  const iceServers: IceServerConfig[] = rawList
    .filter((item): item is IceServerConfig => Boolean(item && typeof item === "object" && "urls" in item))
    .map((item) => ({
      urls: item.urls,
      ...(typeof item.username === "string" ? { username: item.username } : {}),
      ...(typeof item.credential === "string" ? { credential: item.credential } : {}),
    }));

  if (iceServers.length === 0) {
    throw new Error("Cloudflare TURN API returned an empty iceServers list.");
  }

  return { iceServers, ttlSeconds, latencyMs };
}
