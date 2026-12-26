// Joining and signalling for 1:1 video calls. Every call after `joinCallRoom`
// carries a signed room ticket, so no signal is ever accepted on the client's word.
import { createServerFn } from "@tanstack/react-start";
import {
  CALL_GRACE_MINUTES,
  MAX_SIGNAL_BYTES,
  PRESENCE_WINDOW_MS,
  joinBlockReason,
  otherRole,
  roleForIdentity,
  signRoomTicket,
  verifyRoomTicket,
  verifyTestToken,
  type CallRole,
  type RoomTicket,
  type SignalKind,
} from "@/lib/video-room-core";
import { STUN_ONLY, fetchCloudflareIceServers, type IceServer } from "@/lib/video-turn";
import type { RoomRow, CallSource } from "@/lib/video-room-server";

export type CallAccess = { roomCode: string; firebaseToken?: string; mentorToken?: string; testToken?: string };

async function authorize(data: CallAccess): Promise<{ room: RoomRow; source: CallSource; role: CallRole }> {
  const server = await import("@/lib/video-room-server");
  const room = await server.findRoomByCode(data.roomCode);
  if (!room) throw new Error("This call link isn't valid. It may have been replaced with a new one.");

  if (room.source_type === "admin_test") {
    const test = data.testToken ? await verifyTestToken(data.testToken) : null;
    if (!test || test.roomId !== room.id) throw new Error("This test link is invalid or has expired.");
    return { room, source: await server.loadCallSource(room), role: test.role };
  }

  const source = await server.loadCallSource(room);
  const identity: { mentorId?: string; studentUid?: string } = {};
  if (data.mentorToken) {
    try {
      const { requireMentor } = await import("@/server-functions/mentor-auth");
      identity.mentorId = await requireMentor(data.mentorToken);
    } catch {
      // A stale mentor session in this browser must not block a student sign-in.
    }
  }
  let role = roleForIdentity(source, identity);
  if (!role && data.firebaseToken) {
    const { adminAuth } = await import("@/lib/firebase-admin");
    identity.studentUid = (await adminAuth.verifyIdToken(data.firebaseToken)).uid;
    role = roleForIdentity(source, identity);
  }
  if (!role) throw new Error("This call belongs to someone else. Sign in with the account that booked or hosts it.");
  return { room, source, role };
}

function blockReason(room: RoomRow, source: CallSource, role: CallRole): string | null {
  // A mentor may reopen a room they ended by mistake, as long as the session is still open.
  if (room.status === "ended" && (source.sourceType === "admin_test" || role !== "mentor")) return "This call has ended.";
  return joinBlockReason(source);
}

async function iceFor(label: string): Promise<{ iceServers: IceServer[]; turnAvailable: boolean }> {
  try {
    const { iceServers } = await fetchCloudflareIceServers({ customIdentifier: label });
    return { iceServers, turnAvailable: true };
  } catch (err) {
    // Most networks can still connect directly, so an outage shouldn't cancel the session.
    console.error("[video-call] TURN unavailable:", err instanceof Error ? err.message : err);
    return { iceServers: STUN_ONLY, turnAvailable: false };
  }
}

/** Details for the lobby. Does not join or disturb an existing connection. */
export const getCallRoomInfo = createServerFn({ method: "POST" })
  .validator((d: CallAccess) => d)
  .handler(async ({ data }) => {
    const { room, source, role } = await authorize(data);
    return {
      role,
      title: source.title,
      selfName: role === "mentor" ? source.mentorName : source.studentName,
      counterpartName: role === "mentor" ? source.studentName : source.mentorName,
      startAt: source.startAt.toISOString(),
      endAt: source.endAt.toISOString(),
      isTest: source.sourceType === "admin_test",
      blockedReason: blockReason(room, source, role),
    };
  });

export const joinCallRoom = createServerFn({ method: "POST" })
  .validator((d: CallAccess) => d)
  .handler(async ({ data }) => {
    const { room, source, role } = await authorize(data);
    const blocked = blockReason(room, source, role);
    if (blocked) throw new Error(blocked);

    const { query } = await import("@/lib/video-room-server");
    const [updated] = await query<RoomRow>(
      `update edurack_video.rooms set
         ${role}_generation = ${role}_generation + 1,
         ${role}_seen_at = now(),
         ${role}_joined_at = coalesce(${role}_joined_at, now()),
         status = 'live', ended_at = null, ended_by = null
       where id = $1 returning *`,
      [room.id],
    );
    await query("delete from edurack_video.signals where created_at < now() - interval '24 hours'");

    const generation = updated[`${role}_generation`];
    const isTest = source.sourceType === "admin_test";
    const selfName = role === "mentor" ? source.mentorName : source.studentName;
    const exp = Math.min(
      Date.now() + 8 * 60 * 60_000,
      Math.max(source.endAt.getTime() + CALL_GRACE_MINUTES * 60_000, Date.now() + 60 * 60_000),
    );
    const roomTicket = await signRoomTicket({ roomId: room.id, role, generation, displayName: selfName, isTest, exp });

    return {
      roomTicket,
      role,
      generation,
      isTest,
      selfName,
      counterpartName: role === "mentor" ? source.studentName : source.mentorName,
      title: source.title,
      startAt: source.startAt.toISOString(),
      endAt: source.endAt.toISOString(),
      forceTurnRelay: room.force_turn_relay,
      ...(await iceFor(`${source.sourceType}:${role}`)),
    };
  });

async function requireTicket(token: string): Promise<RoomTicket> {
  const ticket = await verifyRoomTicket(token);
  if (!ticket) throw new Error("Your call session expired. Rejoin the room.");
  return ticket;
}

export const refreshCallIceServers = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string }) => d)
  .handler(async ({ data }) => {
    const ticket = await requireTicket(data.roomTicket);
    const { query } = await import("@/lib/video-room-server");
    const rows = await query(
      `select 1 from edurack_video.rooms where id = $1 and ${ticket.role}_generation = $2 and status <> 'ended'`,
      [ticket.roomId, ticket.generation],
    );
    if (!rows.length) throw new Error("This call has ended.");
    return iceFor(`refresh:${ticket.role}`);
  });

const KINDS: SignalKind[] = ["offer", "answer", "ice", "restart"];

export const sendCallSignal = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string; kind: SignalKind; targetGeneration: number; payload: string }) => d)
  .handler(async ({ data }) => {
    const ticket = await requireTicket(data.roomTicket);
    if (!KINDS.includes(data.kind) || !Number.isInteger(data.targetGeneration)) throw new Error("Invalid signal.");
    if (typeof data.payload !== "string" || data.payload.length > MAX_SIGNAL_BYTES) throw new Error("Signal is too large.");
    JSON.parse(data.payload);
    const { query } = await import("@/lib/video-room-server");
    const rows = await query(
      `insert into edurack_video.signals (room_id, sender_role, sender_generation, target_generation, kind, payload)
       select id, $2, $3, $4, $5, $6::jsonb from edurack_video.rooms
       where id = $1 and ${ticket.role}_generation = $3 and status <> 'ended'
       returning id`,
      [ticket.roomId, ticket.role, ticket.generation, data.targetGeneration, data.kind, data.payload],
    );
    return { ok: rows.length > 0 };
  });

export const pollCallSignals = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string; afterSeq: number }) => d)
  .handler(async ({ data }) => {
    const ticket = await requireTicket(data.roomTicket);
    const { query } = await import("@/lib/video-room-server");
    const me = ticket.role;
    const them = otherRole(me);
    const [room] = await query<RoomRow>(
      `update edurack_video.rooms set ${me}_seen_at = now() where id = $1 and ${me}_generation = $2 returning *`,
      [ticket.roomId, ticket.generation],
    );
    const idle = { peerGeneration: 0, peerPresent: false, signals: [] as { seq: number; kind: SignalKind; payload: string }[] };
    if (!room) return { state: "replaced" as const, ...idle };
    if (room.status === "ended") return { state: "ended" as const, ...idle };

    const peerGeneration = room[`${them}_generation`];
    const seen = room[`${them}_seen_at`];
    const signals = await query<{ id: string; kind: SignalKind; payload: string }>(
      `select id, kind, payload::text as payload from edurack_video.signals
       where room_id = $1 and id > $2 and sender_role = $3 and sender_generation = $4 and target_generation = $5
       order by id limit 200`,
      [ticket.roomId, Math.max(0, Math.floor(Number(data.afterSeq) || 0)), them, peerGeneration, ticket.generation],
    );
    return {
      state: "live" as const,
      peerGeneration,
      peerPresent: Boolean(seen && Date.now() - new Date(seen).getTime() < PRESENCE_WINDOW_MS),
      signals: signals.map((s) => ({ seq: Number(s.id), kind: s.kind, payload: s.payload })),
    };
  });

export const leaveCallRoom = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string; endForAll?: boolean }) => d)
  .handler(async ({ data }) => {
    const ticket = await requireTicket(data.roomTicket);
    const { query } = await import("@/lib/video-room-server");
    // Only the mentor side can end a call for both, in test rooms too.
    const end = Boolean(data.endForAll) && ticket.role === "mentor";
    await query(
      `update edurack_video.rooms set ${ticket.role}_seen_at = null
         ${end ? ", status = 'ended', ended_at = now(), ended_by = $3" : ""}
       where id = $1 and ${ticket.role}_generation = $2`,
      end ? [ticket.roomId, ticket.generation, ticket.role] : [ticket.roomId, ticket.generation],
    );
    return { ok: true, ended: end };
  });

/** Mentor's "Mark session complete" on the post-call screen. */
export const completeCallSession = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string }) => d)
  .handler(async ({ data }) => {
    const ticket = await requireTicket(data.roomTicket);
    if (ticket.role !== "mentor" || ticket.isTest) throw new Error("Only the mentor of a real session can complete it.");
    const server = await import("@/lib/video-room-server");
    const [room] = await server.query<RoomRow>("select * from edurack_video.rooms where id = $1", [ticket.roomId]);
    if (!room) throw new Error("Room not found.");
    const source = await server.loadCallSource(room);
    if (source.startAt.getTime() > Date.now()) throw new Error("This session hasn't started yet.");

    if (room.source_type === "booking") {
      const { supabase } = await import("@/lib/supabase");
      const { error } = await supabase
        .from("mentor_session_bookings")
        .update({ status: "completed" })
        .eq("id", room.booking_id)
        .eq("status", "upcoming");
      if (error) throw new Error(error.message);
    } else {
      const { ObjectId } = await import("mongodb");
      const { getDb } = await import("@/lib/mongo");
      await (await getDb())
        .collection("mentorshipSessions")
        .updateOne({ _id: new ObjectId(room.batch_session_id as string), status: "scheduled" }, { $set: { status: "completed" } });
    }
    await server.query("update edurack_video.rooms set status = 'ended', ended_at = now(), ended_by = 'mentor' where id = $1", [room.id]);
    return { ok: true };
  });
