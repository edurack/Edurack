# Edurack 1:1 video calls

## Turn it on (in this order)

1. Run `supabase/migrations/20261226010000_edurack_video_calls.sql` in the Supabase SQL editor. If you
   already created the earlier video tables, it keeps them as `edurack_video_previous` and copies
   booking and batch links across.
2. In Cloudflare: Realtime → TURN → create a TURN key.
3. Add these server-only variables (never `VITE_`) locally and in Vercel:

       CLOUDFLARE_TURN_KEY_ID=...
       CLOUDFLARE_TURN_API_TOKEN=...
       VIDEO_ROOM_SECRET=...        # long random string: openssl rand -hex 32
       VIDEO_AUTO_PROVISION=off     # keeps new bookings unchanged while you test

   `SUPABASE_DB_URL` (already used by blogs and resources) must be set too. `VIDEO_ROOM_SECRET` is
   required: there is no fallback to `MENTOR_SESSION_SECRET` or the admin passkey.
4. Deploy. Open Admin → Video Call Lab → **Run live check**: everything should be green.
5. Create a test call. Open Mentor on a laptop, scan the Student QR with a phone on mobile data.
6. Create a second one with **Force Cloudflare TURN relay**; Connection info should read "Relayed via TURN".
7. Remove `VIDEO_AUTO_PROVISION` and redeploy. New 1:1 bookings now get an Edurack link automatically.

## How it behaves

- The room opens 15 minutes before the start and closes 45 minutes after the scheduled end.
- Only the booked student and the hosting mentor can enter. Admins can only enter test rooms.
- Only the mentor's browser creates WebRTC offers, so both sides joining at once can't collide.
- Media and chat travel between the two browsers (DTLS-SRTP). Signalling goes through server
  functions and Postgres; Supabase Realtime only nudges the other side to poll sooner.
- If Cloudflare is unreachable, calls fall back to STUN only (works on most, not all, networks).
- If a mentor ends a call by mistake, they can rejoin, which reopens the room.

## Code

`src/lib/video-room-core.ts` (rules, tokens) · `video-room-server.ts` (storage) · `video-turn.ts` ·
`webrtc-call.ts` · `src/server-functions/video-call*.ts` · `src/components/video/` ·
`src/routes/call.$roomCode.tsx` · tests in `tests/video-call.test.ts`.
