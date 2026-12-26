// Pre-join lobby: pick devices, check the mic, see the camera, then join.
import { useEffect, useRef, useState } from "react";
import {
  IconLoader2 as Loader2,
  IconMicrophone as Mic,
  IconMicrophoneOff as MicOff,
  IconVideo as Video,
  IconVideoOff as VideoOff,
} from "@tabler/icons-react";
import { MediaView } from "./media-view";
import { timeUntilLabel } from "@/lib/session-time";

export type LobbyChoice = { media: MediaStream | null; mic: boolean; cam: boolean };

export type LobbyInfo = {
  title: string;
  selfName: string;
  counterpartName: string;
  startAt: string;
  endAt: string;
  blockedReason: string | null;
  isTest: boolean;
};

function useMicLevel(stream: MediaStream | null) {
  const [level, setLevel] = useState(0);
  useEffect(() => {
    if (!stream?.getAudioTracks().length) return;
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      void ctx.resume();
      analyser.getByteTimeDomainData(data);
      const peak = data.reduce((m, v) => Math.max(m, Math.abs(v - 128)), 0);
      setLevel(Math.min(1, peak / 60));
    }, 100);
    return () => {
      clearInterval(timer);
      void ctx.close();
    };
  }, [stream]);
  return level;
}

export function GreenRoom({
  info,
  startMuted,
  joining,
  error,
  onJoin,
}: {
  info: LobbyInfo;
  startMuted: boolean;
  joining: boolean;
  error: string | null;
  onJoin: (choice: LobbyChoice) => void;
}) {
  const [media, setMedia] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [micId, setMicId] = useState("");
  const [camId, setCamId] = useState("");
  const [mic, setMic] = useState(!startMuted);
  const [cam, setCam] = useState(true);
  const [deviceNote, setDeviceNote] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const handedOff = useRef(false);
  const level = useMicLevel(mic ? media : null);

  useEffect(() => {
    let cancelled = false;
    let stream: MediaStream | null = null;
    (async () => {
      setReady(false);
      const audio = micId ? { deviceId: { exact: micId } } : true;
      const video = { width: { ideal: 1280 }, height: { ideal: 720 }, ...(camId ? { deviceId: { exact: camId } } : { facingMode: "user" }) };
      // Browsers hide camera and microphone on plain http addresses other than localhost.
      if (!navigator.mediaDevices?.getUserMedia) {
        setMedia(null);
        setDeviceNote(
          window.isSecureContext
            ? "This browser can't use a camera or microphone. Try Chrome, Edge, Firefox or Safari."
            : "Camera and microphone are off because this address is not secure. Open the link on https, or on http://localhost on this computer. You can still join to watch and chat.",
        );
        setReady(true);
        return;
      }
      let note: string | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio, video });
      } catch {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio });
          note = "No camera available, so you'll join with audio only.";
        } catch {
          note = "Camera and microphone are blocked or missing. Allow them from the icon in the address bar, then try again. You can still join to watch, listen and chat.";
        }
      }
      if (cancelled) return stream?.getTracks().forEach((t) => t.stop());
      setMedia(stream);
      setDeviceNote(note);
      setReady(true);
      setDevices(await navigator.mediaDevices.enumerateDevices().catch(() => []));
    })();
    return () => {
      cancelled = true;
      if (!handedOff.current) stream?.getTracks().forEach((t) => t.stop());
    };
  }, [micId, camId, attempt]);

  // If joining failed, this screen owns the devices again.
  useEffect(() => {
    if (error) handedOff.current = false;
  }, [error]);

  useEffect(() => {
    media?.getVideoTracks().forEach((t) => (t.enabled = cam));
  }, [media, cam]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(t);
  }, []);

  const startMs = new Date(info.startAt).getTime();
  const when = new Date(info.startAt).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  const hasCamera = !!media?.getVideoTracks().length;
  const picker = (label: string, kind: MediaDeviceKind, value: string, set: (v: string) => void) => {
    const list = devices.filter((d) => d.kind === kind && d.deviceId);
    if (list.length < 2) return null;
    return (
      <label className="block text-xs font-semibold text-white/60">
        {label}
        <select value={value} onChange={(e) => set(e.target.value)} className="mt-1 w-full rounded-xl border border-white/15 bg-[#1b2234] px-3 py-2 text-sm text-white">
          {list.map((d, i) => (
            <option key={d.deviceId} value={d.deviceId}>
              {d.label || `${label} ${i + 1}`}
            </option>
          ))}
        </select>
      </label>
    );
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 p-4 lg:grid-cols-[1.4fr_1fr] lg:items-center lg:p-8">
      <div>
        <div className="relative aspect-video overflow-hidden rounded-3xl bg-black">
          {hasCamera && cam ? (
            <MediaView stream={media} muted mirror className="h-full w-full object-cover" />
          ) : (
            <div className="grid h-full place-items-center text-sm text-white/50">{ready ? "Camera off" : "Starting camera…"}</div>
          )}
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-3">
            <button type="button" onClick={() => setMic((v) => !v)} disabled={!media?.getAudioTracks().length} aria-pressed={!mic} aria-label={mic ? "Mute microphone" : "Unmute microphone"} className={`grid h-12 w-12 place-items-center rounded-full disabled:opacity-40 ${mic && media?.getAudioTracks().length ? "bg-white/20" : "bg-rose-600"}`}>
              {mic ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
            </button>
            <button type="button" onClick={() => setCam((v) => !v)} disabled={!hasCamera} aria-pressed={!cam} aria-label={cam ? "Turn camera off" : "Turn camera on"} className={`grid h-12 w-12 place-items-center rounded-full disabled:opacity-40 ${cam && hasCamera ? "bg-white/20" : "bg-rose-600"}`}>
              {cam && hasCamera ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
          </div>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" role="meter" aria-label="Microphone level" aria-valuenow={Math.round(level * 100)}>
          <div className="h-full bg-emerald-400 transition-[width] duration-100" style={{ width: `${level * 100}%` }} />
        </div>
      </div>

      <div className="space-y-4">
        <div>
          {info.isTest && <p className="mb-2 inline-block rounded-full bg-amber-300 px-3 py-1 text-xs font-bold text-black">Admin test call</p>}
          <h1 className="font-display text-3xl font-extrabold tracking-tight">{info.title}</h1>
          <p className="mt-1 text-sm text-white/70">
            {info.selfName}, you're meeting {info.counterpartName}.
          </p>
          <p className="mt-1 text-sm text-white/50">
            {when}
            {startMs > now ? ` · starts in ${timeUntilLabel(startMs - now)}` : ""}
          </p>
        </div>
        {picker("Microphone", "audioinput", micId, setMicId)}
        {picker("Camera", "videoinput", camId, setCamId)}
        {deviceNote && (
          <div className="rounded-xl bg-amber-400/15 px-3 py-2 text-sm text-amber-100">
            <p>{deviceNote}</p>
            {ready && (
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-1 font-bold underline">
                Try camera and microphone again
              </button>
            )}
          </div>
        )}
        {(error || info.blockedReason) && (
          <p role="alert" className="rounded-xl bg-rose-500/20 px-3 py-2 text-sm text-rose-100">
            {error ?? info.blockedReason}
          </p>
        )}
        <button
          type="button"
          disabled={!ready || joining}
          onClick={() => {
            handedOff.current = true;
            onJoin({ media, mic: mic && !!media?.getAudioTracks().length, cam: cam && hasCamera });
          }}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-bold text-[#141b2b] disabled:opacity-50"
        >
          {joining && <Loader2 className="h-4 w-4 animate-spin" />}
          Join call
        </button>
        <p className="text-center text-xs text-white/40">Edurack Video · Encrypted between your browsers</p>
      </div>
    </div>
  );
}
