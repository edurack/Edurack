import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Clock,
  Loader2,
  Mic,
  MicOff,
  ShieldCheck,
  Video,
  AlertTriangle,
} from "lucide-react";
import type { CallRole } from "@/lib/video-room-core";

export type RoomPreview = {
  id: string;
  roomCode: string;
  sourceType: "booking" | "batch_one_on_one" | "admin_test";
  bookingId: string | null;
  title: string;
  mentorName: string;
  studentName: string;
  durationMinutes: number;
  scheduledStartAt: string;
  scheduledEndAt: string;
  status: string;
  forceTurnRelay: boolean;
};

export function GreenRoom({
  room,
  role,
  canEnter,
  windowReason,
  joining,
  joinError,
  onJoin,
  onCancel,
}: {
  room: RoomPreview;
  role: CallRole;
  canEnter: boolean;
  windowReason: string | null;
  joining: boolean;
  joinError: string | null;
  onJoin: (opts: { stream: MediaStream | null; micMuted: boolean; camOff: boolean }) => void;
  onCancel: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [devices, setDevices] = useState<{ mics: MediaDeviceInfo[]; cams: MediaDeviceInfo[] }>({
    mics: [],
    cams: [],
  });
  const [selectedMic, setSelectedMic] = useState<string>("");
  const [selectedCam, setSelectedCam] = useState<string>("");
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [previewReady, setPreviewReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let rafId = 0;
    let audioCtx: AudioContext | null = null;

    async function initMedia() {
      setMediaNotice(null);
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
        streamRef.current = null;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaNotice("Camera & microphone require HTTPS (or localhost). Joining in listen-only mode.");
        setPreviewReady(true);
        return;
      }

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: selectedMic ? { deviceId: { exact: selectedMic } } : true,
          video: camOff
            ? false
            : selectedCam
              ? { deviceId: { exact: selectedCam }, width: { ideal: 1280 }, height: { ideal: 720 } }
              : { width: { ideal: 1280 }, height: { ideal: 720 } },
        });
      } catch {
        // Fallback to audio-only when camera is unavailable or denied.
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: selectedMic ? { deviceId: { exact: selectedMic } } : true,
            video: false,
          });
          if (!cancelled) {
            setCamOff(true);
            setMediaNotice("Camera not available — ready in audio-only mode.");
          }
        } catch {
          if (!cancelled) {
            setMicMuted(true);
            setCamOff(true);
            setMediaNotice("Mic/camera permission blocked. You can still join to view & listen, or allow permissions in browser settings.");
          }
        }
      }

      if (cancelled) {
        stream?.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }

      if (stream) {
        for (const t of stream.getAudioTracks()) t.enabled = !micMuted;
        for (const t of stream.getVideoTracks()) t.enabled = !camOff;

        try {
          const all = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            setDevices({
              mics: all.filter((d) => d.kind === "audioinput"),
              cams: all.filter((d) => d.kind === "videoinput"),
            });
          }
        } catch {
          // ignore
        }

        // Mic VU meter
        if (stream.getAudioTracks().length > 0 && typeof AudioContext !== "undefined") {
          try {
            audioCtx = new AudioContext();
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            const data = new Uint8Array(analyser.frequencyBinCount);
            const tick = () => {
              if (cancelled) return;
              analyser.getByteFrequencyData(data);
              const avg = data.reduce((a, b) => a + b, 0) / data.length;
              setAudioLevel(Math.min(100, Math.round((avg / 90) * 100)));
              rafId = requestAnimationFrame(tick);
            };
            tick();
          } catch {
            // ignore audio meter failures
          }
        }
      }

      setPreviewReady(true);
    }

    void initMedia();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (audioCtx) void audioCtx.close().catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMic, selectedCam]);

  useEffect(() => {
    const s = streamRef.current;
    if (!s) return;
    for (const t of s.getAudioTracks()) t.enabled = !micMuted;
  }, [micMuted]);

  useEffect(() => {
    const s = streamRef.current;
    if (!s) return;
    for (const t of s.getVideoTracks()) t.enabled = !camOff;
  }, [camOff]);

  function handleJoinClick() {
    const handoffStream = streamRef.current;
    // Clear local ref so unmount does not stop tracks handed off to the active call controller.
    streamRef.current = null;
    onJoin({ stream: handoffStream, micMuted, camOff });
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const t of streamRef.current.getTracks()) t.stop();
      }
    };
  }, []);

  const counterpart = role === "mentor" ? room.studentName : room.mentorName;
  const startLabel = new Date(room.scheduledStartAt).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

  return (
    <div className="min-h-screen bg-[#0c111d] text-white">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8 sm:px-6 lg:py-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-full border border-white/15 px-4 py-2 text-xs font-semibold text-white/80 hover:bg-white/10"
          >
            ← Back
          </button>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            End-to-End Encrypted · Cloudflare TURN
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
          {/* Video Preview */}
          <div className="lg:col-span-3">
            <div className="relative aspect-video overflow-hidden rounded-3xl border border-white/10 bg-[#141b2b]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full -scale-x-100 object-cover ${camOff ? "hidden" : ""}`}
              />
              {camOff && (
                <div className="flex h-full flex-col items-center justify-center gap-2 text-white/60">
                  <div className="grid h-16 w-16 place-items-center rounded-full bg-white/10">
                    <CameraOff className="h-7 w-7" />
                  </div>
                  <p className="text-sm font-medium">Camera is off</p>
                </div>
              )}

              {/* Controls overlay */}
              <div className="absolute inset-x-0 bottom-4 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setMicMuted((v) => !v)}
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-full border transition ${
                    micMuted
                      ? "border-rose-400/50 bg-rose-600 text-white"
                      : "border-white/20 bg-black/55 text-white backdrop-blur hover:bg-black/75"
                  }`}
                  aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                >
                  {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setCamOff((v) => !v)}
                  className={`inline-flex h-12 w-12 items-center justify-center rounded-full border transition ${
                    camOff
                      ? "border-rose-400/50 bg-rose-600 text-white"
                      : "border-white/20 bg-black/55 text-white backdrop-blur hover:bg-black/75"
                  }`}
                  aria-label={camOff ? "Turn camera on" : "Turn camera off"}
                >
                  {camOff ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {/* Mic meter + device pickers */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-white/65">
                  <span>Microphone</span>
                  <span>{micMuted ? "Muted" : "Live"}</span>
                </div>
                <select
                  value={selectedMic}
                  onChange={(e) => setSelectedMic(e.target.value)}
                  className="w-full rounded-xl bg-[#141b2b] px-3 py-2 text-xs text-white focus:outline-none"
                >
                  <option value="">Default Microphone</option>
                  {devices.mics.map((m, i) => (
                    <option key={m.deviceId || i} value={m.deviceId}>
                      {m.label || `Microphone ${i + 1}`}
                    </option>
                  ))}
                </select>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all duration-75"
                    style={{ width: `${micMuted ? 0 : audioLevel}%` }}
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/5 p-3">
                <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-white/65">
                  <span>Camera</span>
                  <span>{camOff ? "Off" : "Ready"}</span>
                </div>
                <select
                  value={selectedCam}
                  onChange={(e) => setSelectedCam(e.target.value)}
                  className="w-full rounded-xl bg-[#141b2b] px-3 py-2 text-xs text-white focus:outline-none"
                >
                  <option value="">Default Camera</option>
                  {devices.cams.map((c, i) => (
                    <option key={c.deviceId || i} value={c.deviceId}>
                      {c.label || `Camera ${i + 1}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Join Panel */}
          <div className="flex flex-col justify-between rounded-3xl border border-white/10 bg-[#141b2b] p-6 lg:col-span-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-white/80">
                  {role === "mentor" ? "Mentor View" : "Student View"}
                </span>
                {room.sourceType === "admin_test" && (
                  <span className="rounded-full bg-amber-400/20 px-3 py-1 text-[11px] font-bold text-amber-300">
                    Admin QA Sandbox
                  </span>
                )}
                {room.forceTurnRelay && (
                  <span className="rounded-full bg-sky-400/20 px-3 py-1 text-[11px] font-bold text-sky-300">
                    Forced TURN Relay
                  </span>
                )}
              </div>

              <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">{room.title}</h1>
              <p className="mt-1.5 text-sm text-white/65">
                1:1 session with <span className="font-semibold text-white">{counterpart}</span>
              </p>

              <div className="mt-5 space-y-2 rounded-2xl bg-white/5 p-4 text-xs text-white/70">
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-white/40" />
                  {startLabel} IST · {room.durationMinutes} min
                </p>
                <p className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  DTLS-SRTP encrypted peer-to-peer media
                </p>
              </div>

              {mediaNotice && (
                <p className="mt-4 flex items-start gap-2 rounded-2xl bg-amber-500/15 px-3.5 py-2.5 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {mediaNotice}
                </p>
              )}

              {!canEnter && windowReason && (
                <p className="mt-4 rounded-2xl bg-white/10 px-4 py-3 text-xs font-medium text-white/85">
                  {windowReason}
                </p>
              )}

              {joinError && (
                <p role="alert" className="mt-4 rounded-2xl bg-rose-500/20 px-4 py-3 text-xs font-medium text-rose-200">
                  {joinError}
                </p>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                disabled={!canEnter || joining || !previewReady}
                onClick={handleJoinClick}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-bold text-[#141b2b] transition hover:bg-white/90 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />}
                {joining ? "Connecting to Cloudflare TURN…" : "Join 1:1 Call"}
              </button>
              <p className="text-center text-[11px] text-white/45">
                Only you and {counterpart} can authenticate into this room.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
