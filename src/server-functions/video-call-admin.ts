// Admin-only server functions for testing Edurack's Cloudflare TURN 1:1 video
// calls WITHOUT needing mentor account credentials. All test calls stay
// strictly isolated as `source_type = 'admin_test'` and never touch bookings,
// payouts, or student/mentor emails.
import { createServerFn } from "@tanstack/react-start";
import { adminAuth } from "@/lib/firebase-admin";
import { SITE_URL } from "@/lib/seo";
import { logAdminAction } from "@/lib/team-core";
import { ensureVideoSchema, isMissingVideoSchemaError, videoDb } from "@/lib/video-db";
import { buildCallPath, buildCallUrl, fetchCloudflareTurnServers } from "@/lib/video-room-core";
import {
  formatVideoSchemaError,
  getCloudflareTurnCredentialsFromEnv,
  mintAdminTestToken,
  rowToVideoRoom,
} from "@/lib/video-room-server";

async function requireAdmin(token: string) {
  const decoded = await adminAuth.verifyIdToken(token);
  if (decoded.admin !== true) {
    throw new Error("Forbidden: admin access required");
  }
  return decoded;
}

export const getVideoLabStatus = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    const admin = await requireAdmin(data.token);

    const turnConfigured = Boolean(
      process.env.CLOUDFLARE_TURN_KEY_ID?.trim() && process.env.CLOUDFLARE_TURN_API_TOKEN?.trim(),
    );
    const signingConfigured = Boolean(
      process.env.VIDEO_ROOM_SECRET?.trim() ||
        process.env.MENTOR_SESSION_SECRET?.trim() ||
        process.env.ADMIN_PASSKEY?.trim(),
    );
    const realtimeConfigured = Boolean(
      (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL) && process.env.VITE_SUPABASE_ANON_KEY,
    );

    let schemaReady = false;
    let testRooms: Array<{
      id: string;
      roomCode: string;
      title: string;
      status: string;
      durationMinutes: number;
      forceTurnRelay: boolean;
      mentorJoinedAt: string | null;
      studentJoinedAt: string | null;
      mentorGeneration: number;
      studentGeneration: number;
      signalCount: number;
      createdAt: string;
      mentorPath: string;
      studentPath: string;
      mentorUrl: string;
      studentUrl: string;
    }> = [];

    try {
      const db = await videoDb();
      const res = await db.query(`
        select r.*,
          (select count(*)::int from edurack_video.signals s where s.room_id = r.id) as signal_count
        from edurack_video.rooms r
        where r.source_type = 'admin_test'
        order by r.created_at desc
        limit 20
      `);
      schemaReady = true;
      for (const r of res.rows) {
        const room = rowToVideoRoom(r);
        const [mentorToken, studentToken] = await Promise.all([
          mintAdminTestToken({ room, role: "mentor", adminUid: admin.uid }),
          mintAdminTestToken({ room, role: "student", adminUid: admin.uid }),
        ]);
        testRooms.push({
          id: room.id,
          roomCode: room.roomCode,
          title: room.title,
          status: room.status,
          durationMinutes: room.durationMinutes,
          forceTurnRelay: room.forceTurnRelay,
          mentorJoinedAt: room.mentorJoinedAt,
          studentJoinedAt: room.studentJoinedAt,
          mentorGeneration: room.mentorGeneration,
          studentGeneration: room.studentGeneration,
          signalCount: Number(r.signal_count ?? 0),
          createdAt: room.createdAt,
          mentorPath: buildCallPath(room.roomCode, mentorToken),
          studentPath: buildCallPath(room.roomCode, studentToken),
          mentorUrl: buildCallUrl(SITE_URL, room.roomCode, mentorToken),
          studentUrl: buildCallUrl(SITE_URL, room.roomCode, studentToken),
        });
      }
    } catch (err) {
      if (!isMissingVideoSchemaError(err)) throw err;
    }

    return {
      schemaReady,
      turnConfigured,
      signingConfigured,
      realtimeConfigured,
      testRooms,
    };
  });

export const initVideoSchema = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    await logAdminAction(data.token, "initVideoSchema", {}, "VideoCallLab");
    await ensureVideoSchema();
    return { ok: true };
  });

export const testCloudflareTurnConnection = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const { keyId, apiToken } = getCloudflareTurnCredentialsFromEnv();
    const res = await fetchCloudflareTurnServers({
      keyId,
      apiToken,
      customIdentifier: "edurack_admin_healthcheck",
      ttlSeconds: 300,
    });

    const allUrls = res.iceServers.flatMap((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]));
    return {
      ok: true,
      latencyMs: res.latencyMs,
      ttlSeconds: res.ttlSeconds,
      iceServerCount: res.iceServers.length,
      urls: allUrls,
      hasStun: allUrls.some((u) => u.startsWith("stun:")),
      hasTurnUdp: allUrls.some((u) => u.startsWith("turn:") && u.includes("transport=udp")),
      hasTurnTcp: allUrls.some((u) => u.startsWith("turn:") && u.includes("transport=tcp")),
      hasTurnTls: allUrls.some((u) => u.startsWith("turns:")),
    };
  });

export const createAdminTestCall = createServerFn({ method: "POST" })
  .validator(
    (d: { token: string; title?: string; durationMinutes?: number; forceTurnRelay?: boolean }) => d,
  )
  .handler(async ({ data }) => {
    const admin = await requireAdmin(data.token);
    await logAdminAction(
      data.token,
      "createAdminTestCall",
      { durationMinutes: data.durationMinutes ?? 30, forceTurnRelay: Boolean(data.forceTurnRelay) },
      "VideoCallLab",
    );

    const { randomBytes } = await import("node:crypto");
    const id = randomBytes(12).toString("hex");
    const roomCode = randomBytes(16).toString("base64url");
    const durationMinutes = Math.min(180, Math.max(10, Math.round(data.durationMinutes ?? 30)));
    const title = data.title?.trim().slice(0, 80) || "Admin QA · 1:1 Mentorship Test";
    const startAt = new Date();
    const endAt = new Date(startAt.getTime() + durationMinutes * 60_000);

    let row: any;
    try {
      const db = await videoDb();
      const res = await db.query(
        `insert into edurack_video.rooms
           (id, room_code, source_type, created_by_admin_uid, title, mentor_name, student_name, duration_minutes, scheduled_start_at, scheduled_end_at, status, force_turn_relay)
         values ($1, $2, 'admin_test', $3, $4, 'Mentor (Admin Sim)', 'Student (Admin Sim)', $5, $6, $7, 'scheduled', $8)
         returning *`,
        [
          id,
          roomCode,
          admin.uid,
          title,
          durationMinutes,
          startAt.toISOString(),
          endAt.toISOString(),
          Boolean(data.forceTurnRelay),
        ],
      );
      row = res.rows[0];
    } catch (err) {
      throw formatVideoSchemaError(err);
    }

    const room = rowToVideoRoom(row);
    const [mentorToken, studentToken] = await Promise.all([
      mintAdminTestToken({ room, role: "mentor", adminUid: admin.uid }),
      mintAdminTestToken({ room, role: "student", adminUid: admin.uid }),
    ]);

    return {
      room,
      mentorPath: buildCallPath(room.roomCode, mentorToken),
      studentPath: buildCallPath(room.roomCode, studentToken),
      mentorUrl: buildCallUrl(SITE_URL, room.roomCode, mentorToken),
      studentUrl: buildCallUrl(SITE_URL, room.roomCode, studentToken),
    };
  });

export const endAdminTestCall = createServerFn({ method: "POST" })
  .validator((d: { token: string; roomId: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const db = await videoDb();
    await db.query(
      `update edurack_video.rooms
       set status = 'ended', ended_at = now(), ended_by = 'admin', updated_at = now()
       where id = $1 and source_type = 'admin_test'`,
      [data.roomId],
    );
    return { ok: true };
  });

export const cleanupAdminTestCalls = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const db = await videoDb();
    const res = await db.query(
      `delete from edurack_video.rooms
       where source_type = 'admin_test'
         and (status in ('ended', 'cancelled') or created_at < now() - interval '6 hours')`,
    );
    return { ok: true, deleted: res.rowCount ?? 0 };
  });
