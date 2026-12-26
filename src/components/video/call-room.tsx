import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  Camera,
  CameraOff,
  Clock,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  PhoneOff,
  RefreshCw,
  Send,
  ShieldCheck,
  Volume2,
  Wifi,
  X,
} from "lucide-react";
import { DiagnosticsHud } from "@/components/video/diagnostics-hud";
import type { RoomPreview } from "@/components/video/green-room";
import {
  EdurackCallController,
  type CallConnectionState,
  type ChatMessage,
  type RemoteMediaState,
  type SignalLogEntry,
  type WebRtcStatsSnapshot,
} from "@/lib/webrtc-call";
import type { CallRole, IceServerConfig } from "@/lib/video-room-core";

function formatClock(totalSeconds: number): string {
  const abs = Math.abs(Math.floor(totalSeconds));
  const m = Math.floor(abs / 60);
  const s = abs % 60;
  const prefix = totalSeconds < 0 ? "+" : "";
  return `${prefix}${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function CallRoom({
  room,
  role,
  roomTicket,
  iceServers,
  preJoinMaxSeq,
  peerPresent,
  peerGeneration,
  turnLatencyMs,
  initialStream,
  initialMicMuted,
  initialCamOff,
  onEnded,
}: {
  room: RoomPreview;
  role: CallRole;
  roomTicket: string;
  iceServers: IceServerConfig[];
  preJoinMaxSeq: number;
  peerPresent: boolean;
  peerGeneration: number;
  turnLatencyMs: number | null;
  initialStream: MediaStream | null;
  initialMicMuted: boolean;
  initialCamOff: boolean;
  onEnded: (reason: string | null) => void;
}) {
  const controllerRef = useRef<EdurackCallController | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);

  const [connState, setConnState] = useState<CallConnectionState>(
    peerPresent ? "negotiating" : "waiting_for_peer",
  );
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [peerInRoom, setPeerInRoom] = useState(peerPresent);
  const [micMuted, setMicMuted] = useState(initialMicMuted);
  const [camOff, setCamOff] = useState(initialCamOff);
  const [screenSharing, setScreenSharing] = useState(false);
  const [lowData, setLowData] = useState(false);
  const [localDisplayStream, setLocalDisplayStream] = useState<MediaStream | null>(initialStream);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [remoteMedia, setRemoteMedia] = useState<RemoteMediaState>({
    micMuted: false,
    camOff: false,
    screenSharing: false,
  });
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [statsOpen, setStatsOpen] = useState(room.sourceType === "admin_test");
  const [stats, setStats] = useState<WebRtcStatsSnapshot | null>(null);
  const [logs, setLogs] = useState<SignalLogEntry[]>([]);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const chatOpenRef = useRef(chatOpen);
  chatOpenRef.current = chatOpen;

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localDisplayStream;
    }
  }, [localDisplayStream]);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el || !remoteStream) return;
    el.srcObject = remoteStream;
    el.play().then(
      () => setAutoplayBlocked(false),
      () => setAutoplayBlocked(true),
    );
  }, [remoteStream]);

  useEffect(() => {
    const ctrl = new EdurackCallController({
      roomId: room.id,
      roomTicket,
      role,
      iceServers,
      preJoinMaxSeq,
      peerPresent,
      peerGeneration,
      forceTurnRelay: room.forceTurnRelay,
      turnLatencyMs,
      localStream: initialStream,
      initialMediaState: { micMuted: initialMicMuted, camOff: initialCamOff },
      callbacks: {
        onStateChange: (next, detail) => {
          setConnState(next);
          setStatusNote(detail ?? null);
          if (next === "ended" || next === "superseded") {
            onEnded(detail ?? null);
          }
        },
        onRemoteStream: (stream) => setRemoteStream(stream),
        onRemoteMediaState: (s) => setRemoteMedia(s),
        onChatMessage: (m) => {
          setMessages((prev) => [...prev, m]);
          if (!chatOpenRef.current) setUnreadCount((n) => n + 1);
        },
        onStats: (snap) => setStats(snap),
        onSignalLog: (entry) => setLogs((prev) => [...prev.slice(-39), entry]),
        onPeerPresenceChange: (present) => setPeerInRoom(present),
      },
    });
    controllerRef.current = ctrl;
    ctrl.start();

    const onBeforeUnload = () => {
      ctrl.cleanupTimersAndPeer();
    };
    window.addEventListener("pagehide", onBeforeUnload);

    return () => {
      window.removeEventListener("pagehide", onBeforeUnload);
      ctrl.cleanupTimersAndPeer();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.id, roomTicket]);

  const counterpart = role === "mentor" ? room.studentName : room.mentorName;
  const remainingSec = Math.round((new Date(room.scheduledEndAt).getTime() - nowMs) / 1000);
  const overtime = remainingSec < 0;
  const nearEnd = !overtime && remainingSec <= 300;
  const remoteHasVideo = useMemo(
    () => Boolean(remoteStream && remoteStream.getVideoTracks().some((t) => t.readyState === "live")),
    [remoteStream],
  );

  async function toggleMic() {
    const next = !micMuted;
    try {
      await controllerRef.current?.setMicMuted(next);
      setMicMuted(next);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Could not access microphone.");
    }
  }

  async function toggleCam() {
    const next = !camOff;
    try {
      const stream = await controllerRef.current?.setCameraOff(next);
      if (stream && !screenSharing) setLocalDisplayStream(stream);
      setCamOff(next);
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : "Could not access camera.");
    }
  }

  async function toggleScreenShare() {
    const next = !screenSharing;
    try {
      const stream = await controllerRef.current?.setScreenSharing(next);
      setScreenSharing(next);
      if (stream) setLocalDisplayStream(stream);
    } catch (err) {
      setScreenSharing(false);
      if (err instanceof Error && !/cancel|abort|permission/i.test(err.message)) {
        setStatusNote(err.message);
      }
    }
  }

  async function toggleLowData() {
    const next = !lowData;
    await controllerRef.current?.setLowDataMode(next);
    setLowData(next);
  }

  function submitChat(e: FormEvent) {
    e.preventDefault();
    const sent = controllerRef.current?.sendChatMessage(chatDraft);
    if (sent) {
      setMessages((prev) => [...prev, sent]);
      setChatDraft("");
    }
  }

  async function exitCall(endForAll: boolean) {
    setLeaving(true);
    await controllerRef.current?.leave(endForAll);
    onEnded(endForAll ? "Session ended." : "You left the call.");
  }

  const canEndForAll = role === "mentor" || room.sourceType === "admin_test";

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[#0a0f1a] text-white">
      {/* Top Bar */}
      <header className="z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0e1422]/90 px-4 py-2.5 backdrop-blur">
        <div className="flex min-w-0 items-center gap-3">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold">{room.title}</p>
            <p className="truncate text-xs text-white/55">
              with {counterpart} · {role === "mentor" ? "Mentor" : "Student"}
            </p>
          </div>
          {stats?.safetyCode && (
            <span
              title="Compare this code with your counterpart to verify end-to-end DTLS-SRTP encryption"
              className="hidden items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300 sm:inline-flex"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              E2EE · <span className="font-mono">{stats.safetyCode}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-mono text-xs font-bold ${
              overtime
                ? "bg-amber-500/20 text-amber-300"
                : nearEnd
                  ? "bg-rose-500/20 text-rose-300"
                  : "bg-white/10 text-white/85"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {overtime ? `Overtime ${formatClock(remainingSec)}` : formatClock(remainingSec)}
          </span>

          <button
            type="button"
            onClick={() => setStatsOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
              statsOpen ? "border-sky-400/50 bg-sky-500/20 text-sky-200" : "border-white/15 bg-white/5 text-white/75 hover:bg-white/10"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {stats?.turnRelayActive ? "Cloudflare TURN" : "Stats"}
            </span>
          </button>
        </div>
      </header>

      {/* Stage */}
      <div className="relative flex-1 overflow-hidden">
        {/* Remote Video */}
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={`h-full w-full ${remoteMedia.screenSharing ? "bg-black object-contain" : "object-cover"} ${
            peerInRoom && remoteHasVideo && !remoteMedia.camOff ? "" : "hidden"
          }`}
        />

        {/* Waiting / Audio-only Avatar Stage */}
        {(!peerInRoom || !remoteHasVideo || remoteMedia.camOff) && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-6 text-center">
            <div className="grid h-24 w-24 place-items-center rounded-full border border-white/15 bg-white/10 font-display text-3xl font-extrabold">
              {counterpart.charAt(0).toUpperCase()}
            </div>
            <p className="font-display text-xl font-bold">{counterpart}</p>
            <p className="max-w-sm text-sm text-white/60">
              {!peerInRoom
                ? `Waiting for ${counterpart} to join this secure 1:1 room…`
                : connState === "connected"
                  ? `${counterpart} has camera off (audio connected)`
                  : statusNote || "Establishing encrypted peer connection via Cloudflare TURN…"}
            </p>
            {connState === "reconnecting" || connState === "error" ? (
              <button
                type="button"
                onClick={() => void controllerRef.current?.triggerIceRestart()}
                className="mt-2 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-[#141b2b]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Reconnect via TURN
              </button>
            ) : null}
          </div>
        )}

        {/* Remote mic muted badge */}
        {peerInRoom && remoteMedia.micMuted && (
          <div className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs font-semibold text-rose-200 backdrop-blur">
            <MicOff className="h-3.5 w-3.5" />
            {counterpart} is muted
          </div>
        )}

        {/* Autoplay tap-to-unmute fallback */}
        {autoplayBlocked && (
          <button
            type="button"
            onClick={() => {
              remoteVideoRef.current?.play().then(() => setAutoplayBlocked(false)).catch(() => {});
            }}
            className="absolute left-1/2 top-4 z-30 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-amber-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg"
          >
            <Volume2 className="h-4 w-4" />
            Tap to hear {counterpart}
          </button>
        )}

        {/* Local Picture-in-Picture */}
        <div className="absolute bottom-4 right-4 z-20 h-32 w-48 overflow-hidden rounded-2xl border border-white/20 bg-[#141b2b] shadow-2xl sm:h-40 sm:w-60">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${screenSharing ? "" : "-scale-x-100"} ${
              camOff && !screenSharing ? "hidden" : ""
            }`}
          />
          {camOff && !screenSharing && (
            <div className="flex h-full flex-col items-center justify-center gap-1 text-xs text-white/55">
              <CameraOff className="h-5 w-5" />
              <span>You (camera off)</span>
            </div>
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold backdrop-blur">
            {screenSharing ? "Sharing screen" : "You"}
            {micMuted ? " · Muted" : ""}
          </span>
        </div>

        {/* Diagnostics Overlay */}
        {statsOpen && (
          <div className="absolute left-4 top-4 z-30 max-h-[calc(100%-2rem)] overflow-y-auto">
            <DiagnosticsHud stats={stats} logs={logs} onClose={() => setStatsOpen(false)} />
          </div>
        )}

        {/* In-call P2P Chat Drawer */}
        {chatOpen && (
          <aside className="absolute bottom-0 right-0 top-0 z-30 flex w-full max-w-sm flex-col border-l border-white/10 bg-[#0f1626]/95 backdrop-blur">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <p className="text-sm font-bold">In-Call Chat</p>
                <p className="text-[11px] text-white/50">Encrypted peer-to-peer · cleared on exit</p>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="rounded-lg p-1 text-white/60 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {messages.length === 0 ? (
                <p className="pt-8 text-center text-xs text-white/45">
                  Share links, formulas, or quick notes with {counterpart}.
                </p>
              ) : (
                messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs ${
                      m.senderRole === role ? "ml-auto bg-primary text-primary-foreground" : "bg-white/10 text-white"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</p>
                    <p className="mt-1 text-[10px] opacity-65">{m.at}</p>
                  </div>
                ))
              )}
            </div>
            <form onSubmit={submitChat} className="flex items-center gap-2 border-t border-white/10 p-3">
              <input
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                placeholder={connState === "connected" ? "Message…" : "Wait for connection…"}
                disabled={connState !== "connected"}
                className="flex-1 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs text-white placeholder:text-white/40 focus:outline-none"
              />
              <button
                type="submit"
                disabled={connState !== "connected" || !chatDraft.trim()}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#141b2b] disabled:opacity-40"
                aria-label="Send chat message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </aside>
        )}
      </div>

      {/* Control Dock */}
      <footer className="z-20 flex flex-wrap items-center justify-center gap-2.5 border-t border-white/10 bg-[#0e1422]/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <DockButton
          active={!micMuted}
          danger={micMuted}
          onClick={toggleMic}
          label={micMuted ? "Unmute" : "Mute"}
          icon={micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        />
        <DockButton
          active={!camOff}
          danger={camOff}
          onClick={toggleCam}
          label={camOff ? "Start Cam" : "Stop Cam"}
          icon={camOff ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
        />
        <DockButton
          active={screenSharing}
          onClick={toggleScreenShare}
          label={screenSharing ? "Stop Share" : "Share Screen"}
          icon={screenSharing ? <MonitorOff className="h-5 w-5" /> : <MonitorUp className="h-5 w-5" />}
        />
        <DockButton
          active={lowData}
          onClick={toggleLowData}
          label={lowData ? "Low Data On" : "Low Data"}
          icon={<Wifi className="h-5 w-5" />}
        />
        <div className="relative">
          <DockButton
            active={chatOpen}
            onClick={() => {
              setChatOpen((v) => !v);
              setUnreadCount(0);
            }}
            label="Chat"
            icon={<MessageSquare className="h-5 w-5" />}
          />
          {unreadCount > 0 && !chatOpen && (
            <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
              {unreadCount}
            </span>
          )}
        </div>

        <button
          type="button"
          disabled={leaving}
          onClick={() => (canEndForAll ? setEndConfirmOpen(true) : void exitCall(false))}
          className="ml-2 inline-flex h-11 items-center gap-2 rounded-full bg-rose-600 px-5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
        >
          <PhoneOff className="h-4 w-4" />
          <span>{canEndForAll ? "End" : "Leave"}</span>
        </button>
      </footer>

      {/* Mentor / Admin End Choice Modal */}
      {endConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
          onClick={() => !leaving && setEndConfirmOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-white/15 bg-[#141b2b] p-6 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-display text-lg font-bold">Leave or end session?</h3>
            <p className="mt-1.5 text-xs text-white/65">
              You can leave temporarily and rejoin later, or close the room for both participants.
            </p>
            <div className="mt-5 space-y-2">
              <button
                type="button"
                disabled={leaving}
                onClick={() => void exitCall(true)}
                className="w-full rounded-full bg-rose-600 py-2.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                End session for everyone
              </button>
              <button
                type="button"
                disabled={leaving}
                onClick={() => void exitCall(false)}
                className="w-full rounded-full border border-white/20 py-2.5 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-50"
              >
                Leave call only (keep room open)
              </button>
              <button
                type="button"
                disabled={leaving}
                onClick={() => setEndConfirmOpen(false)}
                className="w-full py-2 text-xs font-semibold text-white/60 hover:text-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DockButton({
  active,
  danger = false,
  onClick,
  label,
  icon,
}: {
  active?: boolean;
  danger?: boolean;
  onClick: () => void;
  label: string;
  icon: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-11 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition ${
        danger
          ? "border-rose-400/50 bg-rose-600/90 text-white hover:bg-rose-600"
          : active
            ? "border-white/25 bg-white/15 text-white hover:bg-white/20"
            : "border-white/15 bg-white/5 text-white/75 hover:bg-white/10"
      }`}
    >
      {icon}
      <span className="hidden md:inline">{label}</span>
    </button>
  );
}
