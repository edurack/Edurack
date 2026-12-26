import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCallPath,
  buildCallUrl,
  canEnterCallWindow,
  extractCallRoomCode,
  fetchCloudflareTurnServers,
  isPolitePeer,
  validateParticipantAuthorization,
  type AdminTestTokenPayload,
} from "../src/lib/video-room-core.ts";
import { signVideoToken, verifyVideoToken } from "../src/lib/video-token.ts";

test("extractCallRoomCode handles internal Edurack/local URLs and rejects external links", () => {
  assert.equal(extractCallRoomCode("/call/abcDEF12345678"), "abcDEF12345678");
  assert.equal(extractCallRoomCode("https://www.edurack.in/call/room_code_12345"), "room_code_12345");
  assert.equal(extractCallRoomCode("http://localhost:3000/call/room_code_12345"), "room_code_12345");
  assert.equal(extractCallRoomCode("https://preview-123.vercel.app/call/room_code_12345/"), "room_code_12345");
  assert.equal(extractCallRoomCode("https://meet.google.com/abc-defg-hij"), null);
  assert.equal(extractCallRoomCode("https://zoom.us/j/1234567890"), null);
  assert.equal(extractCallRoomCode(null), null);
});

test("buildCallPath and buildCallUrl preserve roomCode and optional testToken", () => {
  assert.equal(buildCallPath("abc12345678"), "/call/abc12345678");
  assert.equal(buildCallPath("abc12345678", "tok.sig"), "/call/abc12345678?testToken=tok.sig");
  assert.equal(buildCallUrl("https://www.edurack.in/", "abc12345678"), "https://www.edurack.in/call/abc12345678");
});

test("canEnterCallWindow enforces 15-minute pre-join gate, grace period, and status", () => {
  const start = new Date("2026-12-26T12:00:00Z");
  const end = new Date("2026-12-26T12:30:00Z");
  const baseRoom = {
    sourceType: "booking" as const,
    status: "scheduled" as const,
    scheduledStartAt: start.toISOString(),
    scheduledEndAt: end.toISOString(),
  };

  assert.equal(canEnterCallWindow(baseRoom, start.getTime() - 20 * 60_000).ok, false);
  assert.equal(canEnterCallWindow(baseRoom, start.getTime() - 10 * 60_000).ok, true);
  assert.equal(canEnterCallWindow(baseRoom, start.getTime() + 10 * 60_000).ok, true);
  assert.equal(canEnterCallWindow(baseRoom, end.getTime() + 60 * 60_000).ok, false);
  assert.equal(canEnterCallWindow({ ...baseRoom, status: "cancelled" }, start.getTime()).ok, false);
  assert.equal(canEnterCallWindow({ ...baseRoom, status: "ended" }, start.getTime()).ok, false);

  assert.equal(
    canEnterCallWindow({ ...baseRoom, sourceType: "admin_test" }, start.getTime() - 120 * 60_000).ok,
    true,
  );
});

test("validateParticipantAuthorization isolates booking rooms from test tokens and strangers", () => {
  const bookingRoom = {
    id: "room_1",
    sourceType: "booking" as const,
    mentorId: "mentor_abc",
    studentUid: "student_xyz",
  };

  const validMentor = validateParticipantAuthorization(bookingRoom, { kind: "mentor", mentorId: "mentor_abc" });
  assert.deepEqual(validMentor, { ok: true, role: "mentor" });

  const validStudent = validateParticipantAuthorization(bookingRoom, { kind: "student", studentUid: "student_xyz" });
  assert.deepEqual(validStudent, { ok: true, role: "student" });

  assert.equal(
    validateParticipantAuthorization(bookingRoom, { kind: "mentor", mentorId: "mentor_other" }).ok,
    false,
  );
  assert.equal(
    validateParticipantAuthorization(bookingRoom, { kind: "student", studentUid: "student_other" }).ok,
    false,
  );

  const testPayload: AdminTestTokenPayload = {
    v: 1,
    typ: "admin_test",
    roomId: "room_1",
    roomCode: "code_1",
    role: "mentor",
    adminUid: "admin_1",
    exp: Date.now() + 60_000,
  };
  assert.equal(
    validateParticipantAuthorization(bookingRoom, { kind: "test_token", payload: testPayload }).ok,
    false,
  );

  const testRoom = {
    id: "room_test",
    sourceType: "admin_test" as const,
    mentorId: null,
    studentUid: null,
  };
  assert.equal(validateParticipantAuthorization(testRoom, { kind: "mentor", mentorId: "mentor_abc" }).ok, false);
  assert.equal(validateParticipantAuthorization(testRoom, { kind: "test_token", payload: testPayload }).ok, false);
  assert.deepEqual(
    validateParticipantAuthorization(testRoom, {
      kind: "test_token",
      payload: { ...testPayload, roomId: "room_test", role: "student" },
    }),
    { ok: true, role: "student" },
  );
});

test("isPolitePeer assigns deterministic WebRTC perfect negotiation polarity", () => {
  assert.equal(isPolitePeer("student"), true);
  assert.equal(isPolitePeer("mentor"), false);
});

test("signVideoToken and verifyVideoToken validate signatures and expiration", async () => {
  const secret = "test-video-signing-secret";
  const token = await signVideoToken({ typ: "admin_test", roomId: "r1", exp: Date.now() + 60_000 }, secret);
  const verified = await verifyVideoToken<{ typ: string; roomId: string; exp: number }>(token, secret);
  assert.equal(verified?.roomId, "r1");

  const tampered = `${token.slice(0, -1)}x`;
  assert.equal(await verifyVideoToken(tampered, secret), null);

  const expired = await signVideoToken({ typ: "admin_test", roomId: "r1", exp: Date.now() - 1000 }, secret);
  assert.equal(await verifyVideoToken(expired, secret), null);
});

test("fetchCloudflareTurnServers calls Cloudflare TURN endpoint and validates response", async () => {
  let calledUrl = "";
  let calledAuth = "";
  let calledBody = "";
  const mockFetch: typeof fetch = async (input, init) => {
    calledUrl = String(input);
    calledAuth = String((init?.headers as Record<string, string>)?.Authorization ?? "");
    calledBody = String(init?.body ?? "");
    return new Response(
      JSON.stringify({
        iceServers: [
          { urls: ["stun:stun.cloudflare.com:3478"] },
          {
            urls: ["turn:turn.cloudflare.com:3478?transport=udp", "turns:turn.cloudflare.com:443?transport=tcp"],
            username: "cf-user",
            credential: "cf-pass",
          },
        ],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  const res = await fetchCloudflareTurnServers({
    keyId: "key_123",
    apiToken: "tok_secret",
    customIdentifier: "edurack_room_1!",
    ttlSeconds: 3600,
    fetchImpl: mockFetch,
  });

  assert.equal(calledUrl, "https://rtc.live.cloudflare.com/v1/turn/keys/key_123/credentials/generate-ice-servers");
  assert.equal(calledAuth, "Bearer tok_secret");
  assert.deepEqual(JSON.parse(calledBody), { ttl: 3600, customIdentifier: "edurack_room_1" });
  assert.equal(res.iceServers.length, 2);
  assert.equal(res.iceServers[1].username, "cf-user");

  await assert.rejects(
    fetchCloudflareTurnServers({ keyId: "", apiToken: "x", fetchImpl: mockFetch }),
    /Cloudflare TURN credentials are missing/,
  );
});
