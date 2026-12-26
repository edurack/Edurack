// Server-only room lifecycle, HMAC token signing/verification, Cloudflare TURN
// integration, and booking/batch provisioning helpers.
import { getDb } from "@/lib/mongo";
import { SITE_URL } from "@/lib/seo";
import { slotEnd, slotStart } from "@/lib/session-time";
import { supabase } from "@/lib/supabase";
import { isMissingVideoSchemaError, videoDb } from "@/lib/video-db";
import {
  ADMIN_TEST_TOKEN_TTL_MS,
  ROOM_TICKET_TTL_MS,
  buildCallUrl,
  fetchCloudflareTurnServers,
  type AdminTestTokenPayload,
  type CallRole,
  type RoomSourceType,
  type RoomTicketPayload,
  type VideoRoomRecord,
} from "@/lib/video-room-core";
import { signVideoToken, verifyVideoToken } from "@/lib/video-token";

export { signVideoToken, verifyVideoToken };

export function rowToVideoRoom(row: any): VideoRoomRecord {
  return {
    id: row.id,
    roomCode: row.room_code,
    sourceType: row.source_type as RoomSourceType,
    bookingId: row.booking_id ?? null,
    batchSessionId: row.batch_session_id ?? null,
    batchId: row.batch_id ?? null,
    mentorId: row.mentor_id ?? null,
    studentUid: row.student_uid ?? null,
    createdByAdminUid: row.created_by_admin_uid ?? null,
    title: row.title,
    mentorName: row.mentor_name ?? "Mentor",
    studentName: row.student_name ?? "Student",
    durationMinutes: Number(row.duration_minutes ?? 30),
    scheduledStartAt: new Date(row.scheduled_start_at).toISOString(),
    scheduledEndAt: new Date(row.scheduled_end_at).toISOString(),
    status: row.status,
    forceTurnRelay: Boolean(row.force_turn_relay),
    mentorGeneration: Number(row.mentor_generation ?? 0),
    studentGeneration: Number(row.student_generation ?? 0),
    mentorJoinedAt: row.mentor_joined_at ? new Date(row.mentor_joined_at).toISOString() : null,
    studentJoinedAt: row.student_joined_at ? new Date(row.student_joined_at).toISOString() : null,
    endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
    endedBy: row.ended_by ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function mintRoomTicket(params: {
  room: VideoRoomRecord;
  role: CallRole;
  generation: number;
}): Promise<string> {
  const payload: RoomTicketPayload = {
    v: 1,
    typ: "room_ticket",
    roomId: params.room.id,
    roomCode: params.room.roomCode,
    role: params.role,
    generation: params.generation,
    sourceType: params.room.sourceType,
    exp: Date.now() + ROOM_TICKET_TTL_MS,
  };
  return signVideoToken(payload);
}

export async function mintAdminTestToken(params: {
  room: VideoRoomRecord;
  role: CallRole;
  adminUid: string;
}): Promise<string> {
  const payload: AdminTestTokenPayload = {
    v: 1,
    typ: "admin_test",
    roomId: params.room.id,
    roomCode: params.room.roomCode,
    role: params.role,
    adminUid: params.adminUid,
    exp: Date.now() + ADMIN_TEST_TOKEN_TTL_MS,
  };
  return signVideoToken(payload);
}

export function getCloudflareTurnCredentialsFromEnv(): { keyId: string; apiToken: string } {
  const keyId = process.env.CLOUDFLARE_TURN_KEY_ID ?? "";
  const apiToken = process.env.CLOUDFLARE_TURN_API_TOKEN ?? "";
  if (!keyId.trim() || !apiToken.trim()) {
    throw new Error("Cloudflare TURN is not configured. Set CLOUDFLARE_TURN_KEY_ID and CLOUDFLARE_TURN_API_TOKEN on the server.");
  }
  return { keyId: keyId.trim(), apiToken: apiToken.trim() };
}

export async function generateTurnIceServersForRoom(room: VideoRoomRecord) {
  const { keyId, apiToken } = getCloudflareTurnCredentialsFromEnv();
  const remainingSec = Math.max(
    600,
    Math.round((new Date(room.scheduledEndAt).getTime() - Date.now()) / 1000) + 3600,
  );
  return fetchCloudflareTurnServers({
    keyId,
    apiToken,
    customIdentifier: `edurack_${room.id}`,
    ttlSeconds: Math.min(28_800, remainingSec),
  });
}

async function randomRoomId(): Promise<string> {
  const { randomBytes } = await import("node:crypto");
  return randomBytes(12).toString("hex");
}

async function randomRoomCode(): Promise<string> {
  const { randomBytes } = await import("node:crypto");
  return randomBytes(16).toString("base64url");
}

export function formatVideoSchemaError(err: unknown): Error {
  if (isMissingVideoSchemaError(err)) {
    return new Error(
      "Video call tables aren't initialized in Supabase yet. Open Admin → Video Call Lab and run Initialize Schema (or apply supabase/migrations/20261226000000_edurack_video_calls.sql).",
    );
  }
  return err instanceof Error ? err : new Error("Video room database error.");
}

/**
 * Ensures an isolated Edurack 1:1 video room exists for a Supabase open-slot booking
 * and stores its internal `/call/:roomCode` link in `mentor_session_bookings.meeting_link`.
 */
export async function provisionBookingVideoRoom(params: {
  bookingId: string;
  mentorId: string;
  studentUid: string;
  title: string;
  mentorName: string;
  studentName: string;
  sessionDate: string;
  startTime: string;
  durationMinutes: number;
  overwriteMeetingLink?: boolean;
}): Promise<{ room: VideoRoomRecord; meetingLink: string }> {
  try {
    const db = await videoDb();
    const existingRes = await db.query("select * from edurack_video.rooms where booking_id = $1 limit 1", [params.bookingId]);
    let room: VideoRoomRecord;

    if (existingRes.rows[0] && existingRes.rows[0].status !== "cancelled") {
      room = rowToVideoRoom(existingRes.rows[0]);
    } else {
      const id = await randomRoomId();
      const roomCode = await randomRoomCode();
      const startAt = slotStart(params.sessionDate, params.startTime);
      const endAt = slotEnd(params.sessionDate, params.startTime, params.durationMinutes);
      const insertRes = await db.query(
        `insert into edurack_video.rooms
           (id, room_code, source_type, booking_id, mentor_id, student_uid, title, mentor_name, student_name, duration_minutes, scheduled_start_at, scheduled_end_at, status)
         values ($1, $2, 'booking', $3, $4, $5, $6, $7, $8, $9, $10, $11, 'scheduled')
         on conflict (booking_id) where booking_id is not null
         do update set updated_at = now()
         returning *`,
        [
          id,
          roomCode,
          params.bookingId,
          params.mentorId,
          params.studentUid,
          params.title,
          params.mentorName || "Mentor",
          params.studentName || "Student",
          params.durationMinutes,
          startAt.toISOString(),
          endAt.toISOString(),
        ],
      );
      room = rowToVideoRoom(insertRes.rows[0]);
    }

    const meetingLink = buildCallUrl(SITE_URL, room.roomCode);
    if (params.overwriteMeetingLink) {
      await supabase
        .from("mentor_session_bookings")
        .update({ meeting_link: meetingLink })
        .eq("id", params.bookingId);
    } else {
      await supabase
        .from("mentor_session_bookings")
        .update({ meeting_link: meetingLink })
        .eq("id", params.bookingId)
        .is("meeting_link", null);
    }

    return { room, meetingLink };
  } catch (err) {
    throw formatVideoSchemaError(err);
  }
}

/**
 * Ensures an Edurack 1:1 video room exists for a MongoDB batch `OneOnOne` session.
 */
export async function provisionBatchOneOnOneVideoRoom(params: {
  batchSessionId: string;
  batchId: string;
  mentorId: string;
  studentUid: string;
  scheduledAtIso: string;
  durationMinutes: number;
  title?: string;
}): Promise<{ room: VideoRoomRecord; meetingLink: string }> {
  try {
    const db = await videoDb();
    const existingRes = await db.query(
      "select * from edurack_video.rooms where batch_session_id = $1 limit 1",
      [params.batchSessionId],
    );
    let room: VideoRoomRecord;

    if (existingRes.rows[0] && existingRes.rows[0].status !== "cancelled") {
      room = rowToVideoRoom(existingRes.rows[0]);
    } else {
      const mongo = await getDb();
      const { ObjectId } = await import("mongodb");
      const [mentorDoc, studentDoc, batchDoc] = await Promise.all([
        ObjectId.isValid(params.mentorId)
          ? mongo.collection("mentors").findOne({ _id: new ObjectId(params.mentorId) }, { projection: { name: 1 } })
          : null,
        mongo.collection("profiles").findOne({ uid: params.studentUid }, { projection: { fullName: 1 } }),
        ObjectId.isValid(params.batchId)
          ? mongo.collection("mentorshipBatches").findOne({ _id: new ObjectId(params.batchId) }, { projection: { name: 1 } })
          : null,
      ]);

      const startAt = new Date(params.scheduledAtIso);
      const validStart = Number.isNaN(startAt.getTime()) ? new Date() : startAt;
      const endAt = new Date(validStart.getTime() + params.durationMinutes * 60_000);
      const id = await randomRoomId();
      const roomCode = await randomRoomCode();
      const title = params.title?.trim() || `${(batchDoc?.name as string) ?? "Mentorship"} · 1:1 Session`;

      const insertRes = await db.query(
        `insert into edurack_video.rooms
           (id, room_code, source_type, batch_session_id, batch_id, mentor_id, student_uid, title, mentor_name, student_name, duration_minutes, scheduled_start_at, scheduled_end_at, status)
         values ($1, $2, 'batch_one_on_one', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'scheduled')
         on conflict (batch_session_id) where batch_session_id is not null
         do update set updated_at = now()
         returning *`,
        [
          id,
          roomCode,
          params.batchSessionId,
          params.batchId,
          params.mentorId,
          params.studentUid,
          title,
          (mentorDoc?.name as string) ?? "Mentor",
          (studentDoc?.fullName as string) ?? "Student",
          params.durationMinutes,
          validStart.toISOString(),
          endAt.toISOString(),
        ],
      );
      room = rowToVideoRoom(insertRes.rows[0]);
    }

    return { room, meetingLink: buildCallUrl(SITE_URL, room.roomCode) };
  } catch (err) {
    throw formatVideoSchemaError(err);
  }
}

export async function cancelVideoRoomsForBookings(bookingIds: string[]): Promise<void> {
  if (bookingIds.length === 0) return;
  try {
    const db = await videoDb();
    await db.query(
      `update edurack_video.rooms set status = 'cancelled', updated_at = now()
       where booking_id = any($1) and status in ('scheduled', 'live')`,
      [bookingIds],
    );
  } catch (err) {
    // Non-fatal so cancellation & Razorpay refunds never fail if video schema isn't ready yet.
    if (!isMissingVideoSchemaError(err)) {
      console.error("[cancelVideoRoomsForBookings] failed:", err);
    }
  }
}

export async function cancelVideoRoomForBatchSession(batchSessionId: string): Promise<void> {
  try {
    const db = await videoDb();
    await db.query(
      `update edurack_video.rooms set status = 'cancelled', updated_at = now()
       where batch_session_id = $1 and status in ('scheduled', 'live')`,
      [batchSessionId],
    );
  } catch (err) {
    if (!isMissingVideoSchemaError(err)) {
      console.error("[cancelVideoRoomForBatchSession] failed:", err);
    }
  }
}
