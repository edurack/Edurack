// Authenticated 1:1 WebRTC video call room & signaling server functions.
// Designed for Vercel serverless (bom1): all authorization, Cloudflare TURN
// credential generation, and SDP/ICE signaling persistence live here in
// Postgres (edurack_video.*), paired with client-side Supabase Realtime
// wake-up pings and automatic polling fallback.
import { createServerFn } from "@tanstack/react-start";
import { adminAuth } from "@/lib/firebase-admin";
import { getDb } from "@/lib/mongo";
import { supabase } from "@/lib/supabase";
import { isMissingVideoSchemaError, videoDb } from "@/lib/video-db";
import {
  canEnterCallWindow,
  validateParticipantAuthorization,
  type AdminTestTokenPayload,
  type CallIdentity,
  type CallRole,
  type RoomTicketPayload,
  type SignalKind,
} from "@/lib/video-room-core";
import {
  formatVideoSchemaError,
  generateTurnIceServersForRoom,
  mintRoomTicket,
  rowToVideoRoom,
  verifyVideoToken,
} from "@/lib/video-room-server";

async function verifyMentorSessionToken(token: string): Promise<string | null> {
  const secret = process.env.MENTOR_SESSION_SECRET;
  if (!secret) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [mentorId, expiresAtStr, signature] = parts;
  if (!mentorId || !expiresAtStr || !signature) return null;
  if (Date.now() > Number(expiresAtStr)) return null;

  const { createHmac, timingSafeEqual } = await import("node:crypto");
  const expectedSignature = createHmac("sha256", secret).update(`${mentorId}.${expiresAtStr}`).digest("hex");
  const sigBuf = Buffer.from(signature, "hex");
  const expectedBuf = Buffer.from(expectedSignature, "hex");
  if (sigBuf.length !== expectedBuf.length || !timingSafeEqual(sigBuf, expectedBuf)) return null;

  const { ObjectId } = await import("mongodb");
  if (!ObjectId.isValid(mentorId)) return null;
  const db = await getDb();
  const mentor = await db
    .collection("mentors")
    .findOne({ _id: new ObjectId(mentorId) }, { projection: { status: 1 } });
  if (!mentor || mentor.status === "terminated") return null;
  return mentorId;
}

async function resolveCandidateIdentities(d: {
  firebaseToken?: string;
  mentorToken?: string;
  testToken?: string;
}): Promise<CallIdentity[]> {
  if (d.testToken?.trim()) {
    const payload = await verifyVideoToken<AdminTestTokenPayload>(d.testToken.trim());
    if (!payload || payload.typ !== "admin_test") {
      throw new Error("Invalid or expired admin test call link.");
    }
    return [{ kind: "test_token", payload }];
  }

  const out: CallIdentity[] = [];
  if (d.mentorToken?.trim()) {
    const mentorId = await verifyMentorSessionToken(d.mentorToken.trim());
    if (mentorId) out.push({ kind: "mentor", mentorId });
  }
  if (d.firebaseToken?.trim()) {
    try {
      const decoded = await adminAuth.verifyIdToken(d.firebaseToken.trim());
      out.push({ kind: "student", studentUid: decoded.uid });
    } catch {
      if (out.length === 0) {
        throw new Error("Your login session expired. Please sign in again to join this call.");
      }
    }
  }
  if (out.length === 0) {
    throw new Error("Please sign in to join this 1:1 mentorship call.");
  }
  return out;
}

function authorizeBestIdentity(
  room: ReturnType<typeof rowToVideoRoom>,
  candidates: CallIdentity[],
): { ok: true; role: CallRole } | { ok: false; reason: string } {
  let firstFailure = "You do not have access to this 1:1 call room.";
  for (const id of candidates) {
    const res = validateParticipantAuthorization(room, id);
    if (res.ok) return res;
    firstFailure = res.reason;
  }
  return { ok: false, reason: firstFailure };
}

async function verifyTicket(roomTicket: string): Promise<RoomTicketPayload> {
  const payload = await verifyVideoToken<RoomTicketPayload>(roomTicket);
  if (!payload || payload.typ !== "room_ticket") {
    throw new Error("Your call session expired. Rejoin the room to reconnect.");
  }
  return payload;
}

function toPublicRoomMeta(room: ReturnType<typeof rowToVideoRoom>) {
  return {
    id: room.id,
    roomCode: room.roomCode,
    sourceType: room.sourceType,
    bookingId: room.bookingId,
    title: room.title,
    mentorName: room.mentorName,
    studentName: room.studentName,
    durationMinutes: room.durationMinutes,
    scheduledStartAt: room.scheduledStartAt,
    scheduledEndAt: room.scheduledEndAt,
    status: room.status,
    forceTurnRelay: room.forceTurnRelay,
  };
}

export const getCallRoomPreview = createServerFn({ method: "POST" })
  .validator(
    (d: { roomCode: string; firebaseToken?: string; mentorToken?: string; testToken?: string }) => d,
  )
  .handler(async ({ data }) => {
    const code = data.roomCode?.trim();
    if (!code) throw new Error("Missing call room code.");

    const candidates = await resolveCandidateIdentities(data);

    let row: any;
    try {
      const db = await videoDb();
      const res = await db.query("select * from edurack_video.rooms where room_code = $1 limit 1", [code]);
      row = res.rows[0];
    } catch (err) {
      throw formatVideoSchemaError(err);
    }

    if (!row) throw new Error("Call room not found. Check your session link.");
    const room = rowToVideoRoom(row);

    const auth = authorizeBestIdentity(room, candidates);
    if (!auth.ok) throw new Error(auth.reason);

    const windowCheck = canEnterCallWindow(room);
    return {
      room: toPublicRoomMeta(room),
      role: auth.role,
      canEnter: windowCheck.ok,
      windowReason: windowCheck.ok ? null : windowCheck.reason,
    };
  });

export const joinCallRoom = createServerFn({ method: "POST" })
  .validator(
    (d: { roomCode: string; firebaseToken?: string; mentorToken?: string; testToken?: string }) => d,
  )
  .handler(async ({ data }) => {
    const code = data.roomCode?.trim();
    if (!code) throw new Error("Missing call room code.");

    const candidates = await resolveCandidateIdentities(data);

    const db = await videoDb();
    let updatedRow: any;
    let role: CallRole;
    let preJoinMaxSeq = 0;
    let peerPresent = false;
    let peerGeneration = 0;

    const client = await db.connect().catch((err) => {
      throw formatVideoSchemaError(err);
    });

    try {
      await client.query("begin");
      const sel = await client.query("select * from edurack_video.rooms where room_code = $1 for update", [code]);
      const row = sel.rows[0];
      if (!row) throw new Error("Call room not found.");

      const room = rowToVideoRoom(row);
      const auth = authorizeBestIdentity(room, candidates);
      if (!auth.ok) throw new Error(auth.reason);
      role = auth.role;

      const windowCheck = canEnterCallWindow(room);
      if (!windowCheck.ok) throw new Error(windowCheck.reason);

      const seqRes = await client.query(
        "select coalesce(max(id), 0)::bigint as max_id from edurack_video.signals where room_id = $1",
        [room.id],
      );
      preJoinMaxSeq = Number(seqRes.rows[0]?.max_id ?? 0);

      const peerRole: CallRole = role === "mentor" ? "student" : "mentor";
      peerGeneration = role === "mentor" ? room.studentGeneration : room.mentorGeneration;
      const peerLastSignal = await client.query(
        `select kind from edurack_video.signals
         where room_id = $1 and sender_role = $2 and sender_generation = $3 and kind in ('join', 'bye')
         order by id desc limit 1`,
        [room.id, peerRole, peerGeneration],
      );
      peerPresent = peerGeneration > 0 && peerLastSignal.rows[0]?.kind === "join";

      const genCol = role === "mentor" ? "mentor_generation" : "student_generation";
      const joinedCol = role === "mentor" ? "mentor_joined_at" : "student_joined_at";

      const upRes = await client.query(
        `update edurack_video.rooms
         set ${genCol} = ${genCol} + 1,
             ${joinedCol} = coalesce(${joinedCol}, now()),
             status = case when status = 'scheduled' then 'live' else status end,
             updated_at = now()
         where id = $1
         returning *`,
        [room.id],
      );
      updatedRow = upRes.rows[0];
      const nextGen = Number(role === "mentor" ? updatedRow.mentor_generation : updatedRow.student_generation);

      await client.query(
        `insert into edurack_video.signals (room_id, sender_role, sender_generation, kind, payload)
         values ($1, $2, $3, 'join', $4)`,
        [room.id, role, nextGen, JSON.stringify({ at: new Date().toISOString() })],
      );

      await client.query("commit");
    } catch (err) {
      await client.query("rollback").catch(() => {});
      throw formatVideoSchemaError(err);
    } finally {
      client.release();
    }

    const room = rowToVideoRoom(updatedRow);
    const generation = role === "mentor" ? room.mentorGeneration : room.studentGeneration;
    const [roomTicket, turn] = await Promise.all([
      mintRoomTicket({ room, role, generation }),
      generateTurnIceServersForRoom(room),
    ]);

    // Periodic cleanup of old signaling rows (>24h) on a small fraction of joins.
    if (Math.random() < 0.05) {
      db.query("delete from edurack_video.signals where created_at < now() - interval '24 hours'").catch(() => {});
    }

    return {
      roomTicket,
      room: toPublicRoomMeta(room),
      role,
      generation,
      preJoinMaxSeq,
      peerPresent,
      peerGeneration,
      iceServers: turn.iceServers,
      iceTtlSeconds: turn.ttlSeconds,
      turnLatencyMs: turn.latencyMs,
    };
  });

export const refreshCallIceServers = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string }) => d)
  .handler(async ({ data }) => {
    const ticket = await verifyTicket(data.roomTicket);
    const db = await videoDb();
    const res = await db.query("select * from edurack_video.rooms where id = $1 limit 1", [ticket.roomId]);
    const row = res.rows[0];
    if (!row) throw new Error("Call room not found.");
    const room = rowToVideoRoom(row);
    if (room.status === "ended" || room.status === "cancelled") {
      throw new Error("This call has already ended.");
    }
    const turn = await generateTurnIceServersForRoom(room);
    return { iceServers: turn.iceServers, iceTtlSeconds: turn.ttlSeconds, turnLatencyMs: turn.latencyMs };
  });

const ALLOWED_CLIENT_SIGNAL_KINDS = new Set<SignalKind>(["offer", "answer", "ice", "ice_restart", "bye"]);

export const sendCallSignal = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string; kind: SignalKind; payload: Record<string, unknown> }) => d)
  .handler(async ({ data }) => {
    const ticket = await verifyTicket(data.roomTicket);
    if (!ALLOWED_CLIENT_SIGNAL_KINDS.has(data.kind)) {
      throw new Error("Unsupported signaling event.");
    }
    const serialized = JSON.stringify(data.payload ?? {});
    if (serialized.length > 40_000) {
      throw new Error("Signaling payload too large.");
    }

    try {
      const db = await videoDb();
      const roomRes = await db.query(
        "select status, mentor_generation, student_generation from edurack_video.rooms where id = $1 limit 1",
        [ticket.roomId],
      );
      const room = roomRes.rows[0];
      if (!room) throw new Error("Call room not found.");
      if (room.status === "cancelled" || room.status === "ended") {
        return { ok: false, closed: true, seq: 0 };
      }

      const activeGen = ticket.role === "mentor" ? Number(room.mentor_generation) : Number(room.student_generation);
      if (ticket.generation !== activeGen) {
        return { ok: false, superseded: true, seq: 0 };
      }

      const ins = await db.query(
        `insert into edurack_video.signals (room_id, sender_role, sender_generation, kind, payload)
         values ($1, $2, $3, $4, $5::jsonb)
         returning id`,
        [ticket.roomId, ticket.role, ticket.generation, data.kind, serialized],
      );
      return { ok: true, seq: Number(ins.rows[0].id) };
    } catch (err) {
      if (isMissingVideoSchemaError(err)) throw formatVideoSchemaError(err);
      throw err;
    }
  });

export const pollCallSignals = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string; afterSeq: number }) => d)
  .handler(async ({ data }) => {
    const ticket = await verifyTicket(data.roomTicket);
    const afterSeq = Number.isFinite(data.afterSeq) ? Math.max(0, Math.floor(data.afterSeq)) : 0;

    const db = await videoDb();
    const roomRes = await db.query(
      "select status, mentor_generation, student_generation from edurack_video.rooms where id = $1 limit 1",
      [ticket.roomId],
    );
    const room = roomRes.rows[0];
    if (!room) {
      return { roomStatus: "ended" as const, superseded: false, peerGeneration: 0, signals: [], lastSeq: afterSeq };
    }

    const myActiveGen = ticket.role === "mentor" ? Number(room.mentor_generation) : Number(room.student_generation);
    if (ticket.generation !== myActiveGen) {
      return { roomStatus: room.status as string, superseded: true, peerGeneration: 0, signals: [], lastSeq: afterSeq };
    }

    const peerRole: CallRole = ticket.role === "mentor" ? "student" : "mentor";
    const peerActiveGen = peerRole === "mentor" ? Number(room.mentor_generation) : Number(room.student_generation);

    const sigRes = await db.query(
      `select id, sender_role, sender_generation, kind, payload, created_at
       from edurack_video.signals
       where room_id = $1
         and id > $2
         and sender_role = $3
         and sender_generation >= $4
       order by id asc
       limit 200`,
      [ticket.roomId, afterSeq, peerRole, Math.max(1, peerActiveGen)],
    );

    const signals = sigRes.rows.map((r: any) => ({
      seq: Number(r.id),
      senderRole: r.sender_role as CallRole,
      senderGeneration: Number(r.sender_generation),
      kind: r.kind as SignalKind,
      payload: (r.payload ?? {}) as Record<string, unknown>,
      createdAt: new Date(r.created_at).toISOString(),
    }));

    const lastSeq = signals.length > 0 ? signals[signals.length - 1].seq : afterSeq;
    return {
      roomStatus: room.status as string,
      superseded: false,
      peerGeneration: peerActiveGen,
      signals,
      lastSeq,
    };
  });

export const leaveCallRoom = createServerFn({ method: "POST" })
  .validator((d: { roomTicket: string; endSession?: boolean }) => d)
  .handler(async ({ data }) => {
    const ticket = await verifyTicket(data.roomTicket);
    const db = await videoDb();

    const roomRes = await db.query("select * from edurack_video.rooms where id = $1 limit 1", [ticket.roomId]);
    const row = roomRes.rows[0];
    if (!row) return { ok: true };
    const room = rowToVideoRoom(row);

    const myActiveGen = ticket.role === "mentor" ? room.mentorGeneration : room.studentGeneration;
    if (ticket.generation === myActiveGen && room.status !== "ended" && room.status !== "cancelled") {
      await db.query(
        `insert into edurack_video.signals (room_id, sender_role, sender_generation, kind, payload)
         values ($1, $2, $3, 'bye', $4::jsonb)`,
        [room.id, ticket.role, ticket.generation, JSON.stringify({ ended: Boolean(data.endSession) })],
      );
    }

    const canEndRoom = Boolean(data.endSession) && (ticket.role === "mentor" || room.sourceType === "admin_test");
    if (canEndRoom && room.status !== "ended" && room.status !== "cancelled") {
      await db.query(
        `update edurack_video.rooms
         set status = 'ended', ended_at = now(), ended_by = $2, updated_at = now()
         where id = $1`,
        [room.id, ticket.role],
      );

      // If this was a live booked 1:1 session that already started, mark the booking completed.
      if (
        room.sourceType === "booking" &&
        room.bookingId &&
        Date.now() >= new Date(room.scheduledStartAt).getTime()
      ) {
        await supabase
          .from("mentor_session_bookings")
          .update({ status: "completed" })
          .eq("id", room.bookingId)
          .eq("status", "upcoming");
      }
    }

    return { ok: true, ended: canEndRoom };
  });
