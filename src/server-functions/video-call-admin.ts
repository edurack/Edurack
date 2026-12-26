// Admin Video Call Lab: full 1:1 calls in isolated `admin_test` rooms.
// Nothing here can read or enter a real student–mentor room.
import { createServerFn } from "@tanstack/react-start";
import { TEST_TOKEN_TTL_MS, signTestToken, videoSecret } from "@/lib/video-room-core";
import { fetchCloudflareIceServers, turnConfigured } from "@/lib/video-turn";
import type { RoomRow } from "@/lib/video-room-server";

async function requireAdmin(token: string) {
  const { adminAuth } = await import("@/lib/firebase-admin");
  const decoded = await adminAuth.verifyIdToken(token);
  if (decoded.admin !== true) throw new Error("Forbidden: admin access required");
  return decoded;
}

async function audit(token: string, action: string, detail: Record<string, unknown>) {
  const { logAdminAction } = await import("@/lib/team-core");
  await logAdminAction(token, action, detail, "Video calls");
}

export const checkCloudflareTurnHealth = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    let secretSet = true;
    try {
      videoSecret();
    } catch {
      secretSet = false;
    }
    let database = "ok";
    try {
      const { query } = await import("@/lib/video-room-server");
      await query("select 1 from edurack_video.rooms limit 1");
    } catch (err) {
      database = err instanceof Error ? err.message : "unavailable";
    }
    const base = { keysSet: turnConfigured(), secretSet, database };
    const started = Date.now();
    try {
      const { iceServers } = await fetchCloudflareIceServers({ customIdentifier: "admin-health", ttlSeconds: 120 });
      const urls = iceServers.flatMap((s) => s.urls);
      return {
        ...base,
        ok: true,
        error: null as string | null,
        latencyMs: Date.now() - started,
        serverCount: urls.length,
        stun: urls.some((u) => u.startsWith("stun:")),
        turnUdp: urls.some((u) => u.startsWith("turn:") && u.includes("transport=udp")),
        turnTcp: urls.some((u) => u.startsWith("turn:") && u.includes("transport=tcp")),
        turnTls: urls.some((u) => u.startsWith("turns:")),
      };
    } catch (err) {
      return {
        ...base,
        ok: false,
        error: err instanceof Error ? err.message : "Cloudflare TURN is unreachable.",
        latencyMs: Date.now() - started,
        serverCount: 0,
        stun: false,
        turnUdp: false,
        turnTcp: false,
        turnTls: false,
      };
    }
  });

async function testLinks(roomId: string, roomCode: string, createdAt: Date) {
  // Links expire with the room, however often the list is reloaded.
  const exp = new Date(createdAt).getTime() + TEST_TOKEN_TTL_MS;
  const link = async (role: "mentor" | "student") => `/call/${roomCode}?testToken=${await signTestToken({ roomId, role, exp })}`;
  return { mentorPath: await link("mentor"), studentPath: await link("student"), expiresAt: exp };
}

export const createAdminTestCall = createServerFn({ method: "POST" })
  .validator((d: { token: string; title: string; durationMinutes: number; forceTurnRelay: boolean }) => d)
  .handler(async ({ data }) => {
    const admin = await requireAdmin(data.token);
    const minutes = Math.min(180, Math.max(5, Math.round(Number(data.durationMinutes) || 30)));
    const title = String(data.title ?? "").trim().slice(0, 80) || "Admin test call";
    videoSecret();
    const { query, newRoomCode } = await import("@/lib/video-room-server");
    const [room] = await query<RoomRow>(
      `insert into edurack_video.rooms
         (room_code, source_type, created_by_admin_uid, title, duration_minutes, scheduled_start_at, scheduled_end_at, force_turn_relay)
       values ($1, 'admin_test', $2, $3, $4, now(), now() + make_interval(mins => $4), $5) returning *`,
      [await newRoomCode(), admin.uid, title, minutes, Boolean(data.forceTurnRelay)],
    );
    await audit(data.token, "createAdminTestCall", { title, durationMinutes: minutes });
    return { roomId: room.id, ...(await testLinks(room.id, room.room_code, room.created_at)) };
  });

export const listAdminTestCalls = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const { query } = await import("@/lib/video-room-server");
    const rows = await query<RoomRow & { signal_count: number }>(
      `select r.*, (select count(*)::int from edurack_video.signals s where s.room_id = r.id) as signal_count
       from edurack_video.rooms r where r.source_type = 'admin_test' order by r.created_at desc limit 25`,
    );
    const iso = (d: Date | null) => (d ? new Date(d).toISOString() : null);
    return {
      rooms: await Promise.all(
        rows.map(async (r) => ({
          id: r.id,
          title: r.title,
          status: r.status,
          forceTurnRelay: r.force_turn_relay,
          createdAt: iso(r.created_at) as string,
          mentorJoinedAt: iso(r.mentor_joined_at),
          studentJoinedAt: iso(r.student_joined_at),
          signalCount: r.signal_count,
          ...(await testLinks(r.id, r.room_code, r.created_at)),
        })),
      ),
    };
  });

export const endAdminTestCall = createServerFn({ method: "POST" })
  .validator((d: { token: string; roomId: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const { query } = await import("@/lib/video-room-server");
    await query(
      "update edurack_video.rooms set status = 'ended', ended_at = now(), ended_by = 'admin' where id = $1 and source_type = 'admin_test'",
      [data.roomId],
    );
    await audit(data.token, "endAdminTestCall", { roomId: data.roomId });
    return { ok: true };
  });

export const cleanupExpiredTestCalls = createServerFn({ method: "POST" })
  .validator((d: { token: string }) => d)
  .handler(async ({ data }) => {
    await requireAdmin(data.token);
    const { query } = await import("@/lib/video-room-server");
    const rows = await query(
      `delete from edurack_video.rooms
       where source_type = 'admin_test' and (status = 'ended' or created_at < now() - make_interval(secs => $1))
       returning id`,
      [TEST_TOKEN_TTL_MS / 1000],
    );
    await audit(data.token, "cleanupExpiredTestCalls", { removed: rows.length });
    return { removed: rows.length };
  });
