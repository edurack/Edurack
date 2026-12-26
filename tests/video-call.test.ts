import assert from "node:assert/strict";
import test from "node:test";
import {
  joinBlockReason,
  parseScheduledAt,
  roleForIdentity,
  signRoomTicket,
  signTestToken,
  verifyRoomTicket,
  verifyTestToken,
  videoSecret,
  type CallSchedule,
} from "../src/lib/video-room-core.ts";
import { fetchCloudflareIceServers } from "../src/lib/video-turn.ts";
import { safetyCode } from "../src/lib/webrtc-call.ts";
import { edurackCallPath } from "../src/lib/call-link.ts";

const secret = "test-secret";
const ticket = { roomId: "r1", role: "student" as const, generation: 2, displayName: "A", isTest: false, exp: Date.now() + 60_000 };

test("room tickets and test links reject tampering, expiry, wrong secret and each other", async () => {
  const signed = await signRoomTicket(ticket, secret);
  assert.deepEqual(await verifyRoomTicket(signed, secret), ticket);
  const [, sig] = signed.split(".");
  const forged = `${Buffer.from(JSON.stringify({ ...ticket, role: "mentor" })).toString("base64url")}.${sig}`;
  assert.equal(await verifyRoomTicket(forged, secret), null);
  assert.equal(await verifyRoomTicket(signed, "other"), null);
  assert.equal(await verifyRoomTicket(signed, secret, ticket.exp + 1), null);
  assert.equal(await verifyRoomTicket("garbage", secret), null);
  assert.equal(await verifyTestToken(signed, secret), null);

  const link = await signTestToken({ roomId: "r1", role: "mentor", exp: ticket.exp }, secret);
  assert.equal((await verifyTestToken(link, secret))?.role, "mentor");
  assert.equal(await verifyRoomTicket(link, secret), null);
});

test("the room secret is mandatory outside local development", () => {
  assert.throws(() => videoSecret({ NODE_ENV: "production" }));
  assert.throws(() => videoSecret({}));
  assert.equal(videoSecret({ VIDEO_ROOM_SECRET: "s", NODE_ENV: "production" }), "s");
  assert.ok(videoSecret({ NODE_ENV: "development" }));
});

test("a room opens 15 minutes early and closes 45 minutes after the end", () => {
  const startAt = new Date("2026-12-26T17:00:00+05:30");
  const s: CallSchedule = { sourceType: "booking", startAt, endAt: new Date(startAt.getTime() + 30 * 60_000), sourceStatus: "upcoming" };
  const at = (min: number) => new Date(startAt.getTime() + min * 60_000);
  assert.match(joinBlockReason(s, at(-16))!, /opens 15 minutes/);
  assert.equal(joinBlockReason(s, at(-15)), null);
  assert.equal(joinBlockReason(s, at(75)), null);
  assert.match(joinBlockReason(s, at(76))!, /ended/);
  for (const sourceStatus of ["cancelled", "completed", "no_show"]) assert.ok(joinBlockReason({ ...s, sourceStatus }, at(0)));
  assert.equal(joinBlockReason({ ...s, sourceType: "admin_test", sourceStatus: null }, at(500)), null);
});

test("batch session times without a zone are India time", () => {
  assert.equal(parseScheduledAt("2026-12-26T17:00").toISOString(), "2026-12-26T11:30:00.000Z");
  assert.equal(parseScheduledAt("2026-12-26T11:30:00Z").toISOString(), "2026-12-26T11:30:00.000Z");
});

test("only the booked student and the hosting mentor get a role; nobody gets into test rooms by identity", () => {
  const room = { sourceType: "booking" as const, mentorId: "m1", studentUid: "s1" };
  assert.equal(roleForIdentity(room, { mentorId: "m1" }), "mentor");
  assert.equal(roleForIdentity(room, { studentUid: "s1" }), "student");
  assert.equal(roleForIdentity(room, { mentorId: "m2" }), null);
  assert.equal(roleForIdentity(room, { studentUid: "s2" }), null);
  assert.equal(roleForIdentity(room, { studentUid: "admin-uid" }), null);
  assert.equal(roleForIdentity(room, { mentorId: "s1", studentUid: "m1" }), null);
  assert.equal(roleForIdentity({ sourceType: "admin_test", mentorId: null, studentUid: null }, { mentorId: "m1", studentUid: "s1" }), null);
});

test("Cloudflare ICE credentials: request shape, port 53 removed, failures explained", async () => {
  delete process.env.CLOUDFLARE_TURN_KEY_ID;
  await assert.rejects(fetchCloudflareIceServers(), /isn't configured/);
  process.env.CLOUDFLARE_TURN_KEY_ID = "key";
  process.env.CLOUDFLARE_TURN_API_TOKEN = "token";
  let seen: { url: string; init: RequestInit } | undefined;
  const ok = (async (url: string, init: RequestInit) => {
    seen = { url, init };
    return new Response(
      JSON.stringify({
        iceServers: [
          { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:53"] },
          { urls: ["turn:turn.cloudflare.com:53?transport=udp", "turns:turn.cloudflare.com:5349?transport=tcp"], username: "u", credential: "c" },
        ],
      }),
      { status: 201 },
    );
  }) as unknown as typeof fetch;
  const result = await fetchCloudflareIceServers({ ttlSeconds: 999_999 }, ok);
  assert.match(seen!.url, /\/turn\/keys\/key\/credentials\/generate-ice-servers$/);
  assert.equal((seen!.init.headers as Record<string, string>).Authorization, "Bearer token");
  assert.equal(JSON.parse(seen!.init.body as string).ttl, 172800);
  assert.deepEqual(result.iceServers.flatMap((s) => s.urls), ["stun:stun.cloudflare.com:3478", "turns:turn.cloudflare.com:5349?transport=tcp"]);
  const denied = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(fetchCloudflareIceServers({}, denied), /401.*API token/);
});

test("safety code is the same from both ends and changes with either certificate", async () => {
  const sdp = (p: string) => `v=0\r\na=fingerprint:sha-256 ${p}\r\n`;
  const a = await safetyCode(sdp("AA:BB"), sdp("CC:DD"));
  assert.match(a!, /^[0-9A-F]{4} [0-9A-F]{4}$/);
  assert.equal(await safetyCode(sdp("CC:DD"), sdp("AA:BB")), a);
  assert.notEqual(await safetyCode(sdp("AA:BB"), sdp("CC:EE")), a);
  assert.equal(await safetyCode("v=0", sdp("CC:DD")), null);
});

test("only Edurack call links are opened as in-app calls", () => {
  assert.equal(edurackCallPath("https://www.edurack.in/call/abcdefghijklmnop"), "/call/abcdefghijklmnop");
  assert.equal(edurackCallPath("https://evil.example/call/abcdefghijklmnop"), null);
  assert.equal(edurackCallPath("https://meet.google.com/abc"), null);
  assert.equal(edurackCallPath(null), null);
});
