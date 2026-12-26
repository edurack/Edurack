// SERVER-ONLY. Video rooms: storage, provisioning, and the session each room belongs to.
// Import this with `await import(...)` inside server handlers.
import type { Pool } from "pg";
import { databaseOptions } from "@/lib/content-db";
import { supabase } from "@/lib/supabase";
import { getDb } from "@/lib/mongo";
import { SITE_URL } from "@/lib/seo";
import { slotEnd, slotStart } from "@/lib/session-time";
import { parseScheduledAt, videoSecret, type CallSchedule, type CallSourceType } from "@/lib/video-room-core";
import { turnConfigured } from "@/lib/video-turn";

export type RoomRow = {
  id: string;
  room_code: string;
  source_type: CallSourceType;
  booking_id: string | null;
  batch_session_id: string | null;
  title: string;
  duration_minutes: number;
  scheduled_start_at: Date;
  scheduled_end_at: Date;
  status: "scheduled" | "live" | "ended" | "cancelled";
  mentor_generation: number;
  student_generation: number;
  mentor_seen_at: Date | null;
  student_seen_at: Date | null;
  mentor_joined_at: Date | null;
  student_joined_at: Date | null;
  force_turn_relay: boolean;
  created_at: Date;
};

let pool: Promise<Pool> | undefined;

/** Its own small pool: calls must not depend on the content migration being sealed (edurack_content.cutover). */
function videoPool(): Promise<Pool> {
  return (pool ??= (async () => {
    const { Pool } = await import("pg");
    const p = new Pool({ ...(await databaseOptions()), application_name: "edurack-video" });
    p.on("error", () => console.error("[video-db] idle connection failed"));
    return p;
  })().catch((e) => {
    pool = undefined;
    throw e;
  }));
}

export async function query<T = Record<string, any>>(sql: string, args: unknown[] = []): Promise<T[]> {
  return (await (await videoPool()).query(sql, args)).rows as T[];
}

export const callUrl = (roomCode: string) => `${SITE_URL}/call/${roomCode}`;

export async function newRoomCode() {
  return (await import("node:crypto")).randomBytes(16).toString("base64url");
}

/** New bookings get an Edurack room only once both Cloudflare and the room secret are set up. */
export function autoProvisionEnabled(): boolean {
  if (process.env.VIDEO_AUTO_PROVISION === "off" || !turnConfigured()) return false;
  try {
    videoSecret();
    return true;
  } catch {
    return false;
  }
}

export async function findRoomByCode(roomCode: string): Promise<RoomRow | null> {
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(roomCode)) return null;
  return (await query<RoomRow>("select * from edurack_video.rooms where room_code = $1", [roomCode]))[0] ?? null;
}

/** Idempotent: one room per booking or batch session. */
async function ensureRoom(column: "booking_id" | "batch_session_id", value: string, sourceType: CallSourceType): Promise<string> {
  const rows = await query<{ room_code: string }>(
    `insert into edurack_video.rooms (room_code, source_type, ${column}) values ($1, $2, $3)
     on conflict (${column}) where ${column} is not null do update set ${column} = excluded.${column}
     returning room_code`,
    [await newRoomCode(), sourceType, value],
  );
  return rows[0].room_code;
}

export async function ensureBookingVideoRoom(bookingId: string): Promise<string> {
  return callUrl(await ensureRoom("booking_id", bookingId, "booking"));
}

export async function ensureBatchOneOnOneVideoRoom(sessionId: string): Promise<string> {
  return callUrl(await ensureRoom("batch_session_id", sessionId, "batch_one_on_one"));
}

/** Gives a booking a fresh link; the old one stops working. */
export async function regenerateBookingVideoRoom(bookingId: string): Promise<string> {
  const rows = await query<{ room_code: string }>(
    "update edurack_video.rooms set room_code = $1 where booking_id = $2 returning room_code",
    [await newRoomCode(), bookingId],
  );
  return rows[0] ? callUrl(rows[0].room_code) : ensureBookingVideoRoom(bookingId);
}

export type CallSource = CallSchedule & {
  title: string;
  mentorId: string | null;
  studentUid: string | null;
  mentorName: string;
  studentName: string;
};

async function mentorName(mentorId: string): Promise<string> {
  const { ObjectId } = await import("mongodb");
  if (!ObjectId.isValid(mentorId)) return "Mentor";
  const m = await (await getDb()).collection("mentors").findOne({ _id: new ObjectId(mentorId) }, { projection: { name: 1 } });
  return (m?.name as string) || "Mentor";
}

/** The live booking or batch session is the authority on who and when; the room row only holds the link. */
export async function loadCallSource(room: RoomRow): Promise<CallSource> {
  if (room.source_type === "booking") {
    const { data: b, error } = await supabase
      .from("mentor_session_bookings")
      .select("*, mentor_session_offerings(title)")
      .eq("id", room.booking_id)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!b) throw new Error("This booking no longer exists.");
    return {
      sourceType: "booking",
      startAt: slotStart(b.session_date, b.start_time),
      endAt: slotEnd(b.session_date, b.start_time, b.duration_minutes),
      sourceStatus: b.status,
      title: b.mentor_session_offerings?.title ?? "1:1 mentor session",
      mentorId: b.mentor_id,
      studentUid: b.student_uid,
      mentorName: await mentorName(b.mentor_id),
      studentName: b.student_name || "Student",
    };
  }

  if (room.source_type === "batch_one_on_one") {
    const { ObjectId } = await import("mongodb");
    const db = await getDb();
    const s = await db.collection("mentorshipSessions").findOne({ _id: new ObjectId(room.batch_session_id as string), track: "OneOnOne" });
    if (!s) throw new Error("This session no longer exists.");
    const profile = await db.collection("profiles").findOne({ uid: s.studentUid }, { projection: { fullName: 1 } });
    const startAt = parseScheduledAt(s.scheduledAt as string);
    return {
      sourceType: "batch_one_on_one",
      startAt,
      endAt: new Date(startAt.getTime() + Number(s.durationMinutes || 30) * 60_000),
      sourceStatus: s.status as string,
      title: "1:1 mentorship",
      mentorId: s.mentorId as string,
      studentUid: s.studentUid as string,
      mentorName: await mentorName(s.mentorId as string),
      studentName: (profile?.fullName as string) || "Student",
    };
  }

  return {
    sourceType: "admin_test",
    startAt: new Date(room.scheduled_start_at),
    endAt: new Date(room.scheduled_end_at),
    sourceStatus: null,
    title: room.title,
    mentorId: null,
    studentUid: null,
    mentorName: "Test mentor",
    studentName: "Test student",
  };
}
