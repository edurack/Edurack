// Runs one participant's side of a joined room: polling, signalling, media and chat.
import { useCallback, useEffect, useRef, useState } from "react";
import { joinCallRoom, leaveCallRoom, pollCallSignals, refreshCallIceServers, sendCallSignal } from "@/server-functions/video-call";
import { supabase } from "@/lib/supabase";
import { CallPeer, type CallStats, type PeerMessage } from "@/lib/webrtc-call";
import type { SignalKind } from "@/lib/video-room-core";

export type JoinedRoom = Awaited<ReturnType<typeof joinCallRoom>>;
export type ChatLine = { id: string; mine: boolean; text: string; at: number };
export type PeerFlags = { mic: boolean; cam: boolean; sharing: boolean; hand: boolean; audioOnly: boolean };
export type EndReason = "left" | "ended" | "replaced" | "expired";

export function useCall(joined: JoinedRoom, roomCode: string, media: MediaStream | null, initial: { mic: boolean; cam: boolean }, onEnd: (reason: EndReason) => void) {
  const [mic, setMic] = useState(initial.mic);
  const [cam, setCam] = useState(initial.cam);
  const [screen, setScreen] = useState<MediaStream | null>(null);
  const [hand, setHand] = useState(false);
  const [audioOnly, setAudioOnly] = useState(false);
  const [peerFlags, setPeerFlags] = useState<PeerFlags | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [connection, setConnection] = useState<RTCPeerConnectionState>("new");
  const [peerPresent, setPeerPresent] = useState(false);
  const [channelOpen, setChannelOpen] = useState(false);
  const [chat, setChat] = useState<ChatLine[]>([]);
  const [code, setCode] = useState<string | null>(null);
  const [stats, setStats] = useState<CallStats | null>(null);
  const [offline, setOffline] = useState(false);
  // Screen sharing for the student is off until the mentor allows it. The mentor's side holds the setting.
  const [studentMayShare, setStudentMayShare] = useState(false);
  const [altCamera, setAltCamera] = useState<{ track: MediaStreamTrack | null; facing: "user" | "environment" } | null>(null);
  const flipping = useRef(false);
  const isMentor = joined.role === "mentor";

  const peer = useRef<CallPeer | null>(null);
  const iceServers = useRef(joined.iceServers);
  const peerGeneration = useRef(0);
  const onEndRef = useRef(onEnd);
  onEndRef.current = onEnd;
  const finished = useRef(false);

  const audioTrack = media?.getAudioTracks()[0] ?? null;
  const cameraTrack = altCamera ? altCamera.track : (media?.getVideoTracks()[0] ?? null);
  const facing = altCamera?.facing ?? "user";
  const screenTrack = screen?.getVideoTracks()[0] ?? null;
  const videoOut = screenTrack ?? (cam && !audioOnly && !peerFlags?.audioOnly ? cameraTrack : null);
  const tracks = useRef({ audio: audioTrack, video: videoOut });
  tracks.current = { audio: audioTrack, video: videoOut };

  const flags: PeerFlags = { mic: mic && !!audioTrack, cam: !!videoOut && !screenTrack, sharing: !!screenTrack, hand, audioOnly };
  const flagsRef = useRef(flags);
  flagsRef.current = flags;

  useEffect(() => {
    if (audioTrack) audioTrack.enabled = mic;
  }, [audioTrack, mic]);
  useEffect(() => {
    if (cameraTrack) cameraTrack.enabled = cam && !audioOnly;
  }, [cameraTrack, cam, audioOnly]);
  useEffect(() => {
    void peer.current?.setTrack("video", videoOut);
  }, [videoOut]);
  useEffect(() => {
    peer.current?.send({ type: "state", ...flagsRef.current });
  }, [mic, cam, screenTrack, hand, audioOnly, peerFlags?.audioOnly, channelOpen]);
  useEffect(() => {
    if (isMentor) peer.current?.send({ type: "permissions", share: studentMayShare });
  }, [isMentor, studentMayShare, channelOpen]);
  useEffect(() => {
    if (!isMentor && !studentMayShare) setScreen(null);
  }, [isMentor, studentMayShare]);
  useEffect(() => () => altCamera?.track?.stop(), [altCamera]);

  const finish = useCallback((reason: EndReason) => {
    if (finished.current) return;
    finished.current = true;
    peer.current?.close();
    peer.current = null;
    onEndRef.current(reason);
  }, []);

  // ── Signalling loop ────────────────────────────────────────────────
  useEffect(() => {
    finished.current = false;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let polling = false;
    let again = false;
    let cursor = 0;
    let state: RTCPeerConnectionState = "new";
    // Sends go out one at a time so the other side sees them in order.
    let outbox: Promise<unknown> = Promise.resolve();

    const channel = supabase.channel(`video:${roomCode}`);
    channel.on("broadcast", { event: "poke" }, () => void poll()).subscribe();
    // Only over a live socket. When websockets are blocked, the other side's polling covers it.
    const poke = () => {
      if (channel.state === "joined") void channel.send({ type: "broadcast", event: "poke", payload: {} }).catch(() => {});
    };

    function signal(kind: SignalKind, payload: unknown, targetGeneration: number) {
      const data = { roomTicket: joined.roomTicket, kind, targetGeneration, payload: JSON.stringify(payload) };
      outbox = outbox.then(async () => {
        for (let attempt = 0; attempt < 3 && !stopped; attempt++) {
          try {
            await sendCallSignal({ data });
            poke();
            return;
          } catch {
            await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
          }
        }
      });
    }

    function resetPeer(generation: number) {
      peer.current?.close();
      peerGeneration.current = generation;
      state = "new";
      setConnection("new");
      setRemote(null);
      setChannelOpen(false);
      setPeerFlags(null);
      if (joined.role !== "mentor") setStudentMayShare(false);
      setCode(null);
      const next = new CallPeer({
        role: joined.role,
        iceServers: iceServers.current,
        relayOnly: joined.forceTurnRelay,
        audioTrack: tracks.current.audio,
        videoTrack: tracks.current.video,
        signal: (kind, payload) => signal(kind, payload, generation),
        onRemoteTracks: setRemote,
        onConnectionState: (s) => {
          state = s;
          setConnection(s);
        },
        onChannel: setChannelOpen,
        onFingerprint: setCode,
        onMessage: (m: PeerMessage) => {
          if (m.type === "chat") setChat((c) => [...c, { id: m.id, mine: false, text: String(m.text).slice(0, 2000), at: m.at }]);
          else if (m.type === "permissions") {
            // A student can't grant themselves anything by sending this to the mentor.
            if (joined.role === "student") setStudentMayShare(m.share === true);
          } else setPeerFlags({ mic: m.mic, cam: m.cam, sharing: m.sharing, hand: m.hand, audioOnly: m.audioOnly });
        },
      });
      peer.current = next;
      next.start();
    }

    async function poll() {
      if (stopped) return;
      if (polling) {
        again = true;
        return;
      }
      polling = true;
      clearTimeout(timer);
      try {
        const res = await pollCallSignals({ data: { roomTicket: joined.roomTicket, afterSeq: cursor } });
        if (stopped) return;
        setOffline(false);
        if (res.state !== "live") return finish(res.state);
        setPeerPresent(res.peerPresent);
        if (res.peerGeneration > 0 && res.peerGeneration !== peerGeneration.current) resetPeer(res.peerGeneration);
        for (const s of res.signals) {
          cursor = Math.max(cursor, s.seq);
          void peer.current?.receive(s.kind, JSON.parse(s.payload));
        }
      } catch (err) {
        if (err instanceof Error && /session expired/i.test(err.message)) return finish("expired");
        setOffline(true);
      } finally {
        polling = false;
        if (!stopped && !finished.current) {
          // Quick while negotiating (works even if websockets are blocked), slow once connected.
          timer = setTimeout(poll, again ? 0 : state === "connected" ? 4000 : 1200);
          again = false;
        }
      }
    }

    const online = () => peer.current?.restartIce();
    const bye = () => void leaveCallRoom({ data: { roomTicket: joined.roomTicket } }).catch(() => {});
    window.addEventListener("online", online);
    window.addEventListener("pagehide", bye);
    void poll();

    const statsTimer = setInterval(() => {
      void peer.current?.stats().then(setStats).catch(() => {});
    }, 2000);
    // Credentials last 4 hours; refresh well before that for long-running tabs.
    const iceTimer = setInterval(() => {
      void refreshCallIceServers({ data: { roomTicket: joined.roomTicket } })
        .then((r) => {
          if (!r.turnAvailable) return;
          iceServers.current = r.iceServers;
          peer.current?.setIceServers(r.iceServers);
        })
        .catch(() => {});
    }, 60 * 60_000);

    return () => {
      stopped = true;
      clearTimeout(timer);
      clearInterval(statsTimer);
      clearInterval(iceTimer);
      window.removeEventListener("online", online);
      window.removeEventListener("pagehide", bye);
      void supabase.removeChannel(channel);
      peer.current?.close();
      peer.current = null;
      peerGeneration.current = 0;
    };
  }, [joined, roomCode, finish]);

  // Release the screen capture if the call ends while sharing.
  useEffect(() => () => screen?.getTracks().forEach((t) => t.stop()), [screen]);

  async function toggleShare() {
    if (screen) return setScreen(null);
    if (!isMentor && !studentMayShare) return;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
      stream.getVideoTracks()[0].onended = () => setScreen(null);
      setScreen(stream);
    } catch {
      // the picker was dismissed
    }
  }

  /** Phones: switch between the front and back camera. */
  async function flipCamera() {
    if (flipping.current) return;
    flipping.current = true;
    const next = facing === "user" ? "environment" : "user";
    const open = async (mode: string) =>
      (await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: mode }, width: { ideal: 1280 } } })).getVideoTracks()[0];
    // Many phones can't open the second camera while the first is still running.
    cameraTrack?.stop();
    try {
      setAltCamera({ track: await open(next), facing: next });
    } catch {
      setAltCamera({ track: await open(facing).catch(() => null), facing });
    } finally {
      flipping.current = false;
    }
  }

  function sendChat(text: string): boolean {
    // Not crypto.randomUUID(): browsers only provide it on https and localhost.
    const line = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`, text: text.trim().slice(0, 2000), at: Date.now() };
    if (!line.text || !peer.current?.send({ type: "chat", ...line })) return false;
    setChat((c) => [...c, { ...line, mine: true }]);
    return true;
  }

  async function leave(endForAll: boolean) {
    try {
      await leaveCallRoom({ data: { roomTicket: joined.roomTicket, endForAll } });
    } catch {
      // leaving must always work
    }
    finish(endForAll ? "ended" : "left");
  }

  return {
    mic, setMic, cam, setCam, hand, setHand, audioOnly, setAudioOnly, screen, toggleShare,
    remote, connection, peerPresent, peerFlags, channelOpen, chat, sendChat, code, stats, offline, leave,
    hasAudio: !!audioTrack, hasCamera: !!cameraTrack,
    cameraTrack, facing, flipCamera, studentMayShare, setStudentMayShare,
  };
}
