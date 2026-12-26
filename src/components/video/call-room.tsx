import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  IconActivity as Activity,
  IconCameraRotate as FlipCamera,
  IconHandStop as Hand,
  IconMessage as Message,
  IconMicrophone as Mic,
  IconMicrophoneOff as MicOff,
  IconPhoneOff as PhoneOff,
  IconScreenShare as ScreenShare,
  IconScreenShareOff as ScreenShareOff,
  IconUserCheck as ShareAllowed,
  IconLock as ShareLocked,
  IconShieldLock as ShieldLock,
  IconVideo as Video,
  IconVideoOff as VideoOff,
  IconLeaf as LowData,
  IconX as X,
} from "@tabler/icons-react";
import { useCall, type EndReason, type JoinedRoom } from "./use-call";
import { MediaView } from "./media-view";
import { DiagnosticsHud } from "./diagnostics-hud";

function Control({ label, text, active, danger, disabled, dim, onClick, children }: { label: string; text: string; active?: boolean; danger?: boolean; disabled?: boolean; dim?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={`group flex w-[3.1rem] shrink-0 sm:w-[3.75rem] flex-col items-center gap-1 disabled:opacity-35 ${dim ? "opacity-50" : ""}`}
    >
      <span
        className={`grid h-12 w-12 place-items-center rounded-2xl transition group-active:scale-95 ${
          danger ? "bg-rose-600 group-hover:bg-rose-500" : active ? "bg-white text-[#141b2b]" : "bg-white/10 group-hover:bg-white/20"
        }`}
      >
        {children}
      </span>
      <span className="whitespace-nowrap text-[10px] font-semibold text-white/60">{text}</span>
    </button>
  );
}

// Android and iOS browsers can't capture the screen, even where the function exists.
const onPhoneOrTablet = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  return `${h ? `${h}:` : ""}${mm}:${String(s % 60).padStart(2, "0")}`;
};

export function CallRoom({
  joined,
  roomCode,
  media,
  initial,
  muteRemote,
  onEnd,
}: {
  joined: JoinedRoom;
  roomCode: string;
  media: MediaStream | null;
  initial: { mic: boolean; cam: boolean };
  muteRemote: boolean;
  onEnd: (reason: EndReason, seconds: number) => void;
}) {
  const startedAt = useRef(Date.now());
  const call = useCall(joined, roomCode, media, initial, (reason) => onEnd(reason, Math.round((Date.now() - startedAt.current) / 1000)));
  const [chatOpen, setChatOpen] = useState(false);
  const [seen, setSeen] = useState(0);
  const [draft, setDraft] = useState("");
  const [hud, setHud] = useState(() => joined.isTest && window.innerWidth >= 640);
  const [notice, setNotice] = useState<string | null>(null);
  const [cameras, setCameras] = useState(0);
  const [safety, setSafety] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [pipLeft, setPipLeft] = useState(false);
  const chatEnd = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (chatOpen) {
      setSeen(call.chat.length);
      chatEnd.current?.scrollIntoView();
    }
  }, [chatOpen, call.chat.length]);

  const connected = call.connection === "connected";
  const remaining = new Date(joined.endAt).getTime() - now;
  const isMentor = joined.role === "mentor";
  const unread = chatOpen ? 0 : call.chat.filter((c, i) => i >= seen && !c.mine).length;
  const canCapture = !!navigator.mediaDevices?.getDisplayMedia && !onPhoneOrTablet();
  const shareLocked = !isMentor && !call.studentMayShare;
  const peerSharing = !!call.peerFlags?.sharing;
  // A screen the mentor hasn't allowed is never shown.
  const blockedShare = isMentor && peerSharing && !call.studentMayShare;
  const remoteHasVideo = connected && !!call.peerFlags && !blockedShare && (call.peerFlags.cam || peerSharing);
  // While you present, your screen takes the stage and the other person moves to the corner.
  const sharing = !!call.screen;

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  const allowedBefore = useRef(false);
  useEffect(() => {
    if (isMentor || allowedBefore.current === call.studentMayShare) return;
    allowedBefore.current = call.studentMayShare;
    setNotice(call.studentMayShare ? "Your mentor allowed screen sharing." : "Screen sharing was turned off by your mentor.");
  }, [isMentor, call.studentMayShare]);
  useEffect(() => {
    if (!onPhoneOrTablet()) return;
    void navigator.mediaDevices?.enumerateDevices().then((d) => setCameras(d.filter((x) => x.kind === "videoinput").length)).catch(() => {});
  }, []);
  const preview = useMemo(() => (call.cameraTrack ? new MediaStream([call.cameraTrack]) : null), [call.cameraTrack]);

  function share() {
    if (shareLocked) return setNotice("Screen sharing is off. Ask your mentor to allow it.");
    if (!canCapture) return setNotice(call.hasCamera ? "Phones can't share the screen. Flip the camera to show your notes, or join from a computer." : "Phones can't share the screen. Join from a computer to share.");
    void call.toggleShare();
  }

  const status = call.offline
    ? "Can't reach the server. Retrying… If this stays, reload the page."
    : connected
      ? null
      : !call.peerPresent
        ? `Waiting for ${joined.counterpartName} to join…`
        : call.connection === "failed" || call.connection === "disconnected"
          ? "Connection interrupted. Reconnecting…"
          : "Connecting…";

  const remoteView = (small: boolean) => (
    <>
      {/* Always mounted: it also plays the other person's sound. */}
      <MediaView stream={call.remote} muted={muteRemote} className={`h-full w-full ${small ? "object-cover" : "object-contain"} ${remoteHasVideo ? "" : "opacity-0"}`} />
      {!remoteHasVideo && (
        <div className="absolute inset-0 grid place-items-center">
          <div className="flex flex-col items-center gap-3 px-4 text-center">
            <span className={`relative grid place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-sky-500 font-display font-extrabold ${small ? "h-12 w-12 text-lg" : "h-28 w-28 text-5xl"}`}>
              {!small && !connected && <span className="absolute inset-0 animate-ping rounded-full bg-sky-400/30 motion-reduce:hidden" />}
              {joined.counterpartName.slice(0, 1).toUpperCase()}
            </span>
            {!small && status && (
              <p role="status" className="max-w-xs text-sm font-semibold text-white/80">
                {status}
              </p>
            )}
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="relative flex h-full min-h-0 flex-col bg-gradient-to-b from-[#161d31] to-[#0d1220] px-2">
      <header className="flex flex-wrap items-center gap-2 px-2 py-2.5 text-xs">
        <div className="flex min-w-0 flex-1 basis-full items-center gap-2.5 sm:basis-0">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-sky-500 text-sm font-extrabold">{joined.counterpartName.slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{joined.counterpartName}</p>
            <p className="truncate text-white/50">{joined.title}</p>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-bold ${connected && !call.offline ? "bg-emerald-400/20 text-emerald-200" : "bg-amber-300/20 text-amber-200"}`} data-testid="call-status">
          <span className={`h-2 w-2 rounded-full ${connected && !call.offline ? "bg-emerald-400" : "bg-amber-300"}`} />
          {call.offline ? "Reconnecting" : connected ? `${joined.counterpartName} is connected` : call.peerPresent ? "Connecting" : "Not joined yet"}
        </span>
        <span className="font-mono tabular-nums text-white/70">{clock(now - startedAt.current)}</span>
        {remaining <= 5 * 60_000 && (
          <span className="rounded-full bg-amber-300 px-2.5 py-1 font-bold text-black">
            {remaining > 0 ? `${Math.ceil(remaining / 60_000)} min left` : "Over time"}
          </span>
        )}
        <button type="button" onClick={() => setSafety((v) => !v)} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-semibold">
          <ShieldLock className="h-3.5 w-3.5" />
          Encrypted
        </button>
        <button type="button" onClick={() => setHud((v) => !v)} aria-pressed={hud} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 font-semibold">
          <Activity className="h-3.5 w-3.5" />
          Connection info
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-hidden rounded-3xl bg-black ring-1 ring-white/10">
          {sharing ? <MediaView stream={call.screen} muted className="h-full w-full object-contain" /> : remoteView(false)}

          <button
            type="button"
            onClick={() => setPipLeft((v) => !v)}
            aria-label="Move preview to the other corner"
            className={`absolute bottom-3 ${pipLeft ? "left-3" : "right-3"} h-28 w-40 overflow-hidden rounded-2xl border border-white/20 bg-[#1b2234] sm:h-36 sm:w-56`}
          >
            {sharing ? (
              remoteView(true)
            ) : call.hasCamera && call.cam && !call.audioOnly && !call.peerFlags?.audioOnly ? (
              <MediaView stream={preview} muted mirror={call.facing === "user"} className="h-full w-full object-cover" />
            ) : (
              <span className="grid h-full place-items-center text-xs text-white/50">Your camera is off</span>
            )}
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold">{sharing ? joined.counterpartName : "You"}</span>
          </button>

          {status && (sharing || remoteHasVideo) && (
            <p role="status" className="absolute left-1/2 top-3 -translate-x-1/2 w-max max-w-[90%] rounded-2xl bg-black/70 px-4 py-2 text-center text-sm font-semibold">
              {status}
            </p>
          )}
          <div className="absolute left-3 top-3 space-y-2">
            {call.peerFlags && !call.peerFlags.mic && <p className="flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-xs"><MicOff className="h-3.5 w-3.5" /> Muted</p>}
            {blockedShare && <p className="rounded-full bg-black/70 px-3 py-1.5 text-xs">{joined.counterpartName}'s screen is hidden until you allow sharing.</p>}
            {sharing && <p className="rounded-full bg-emerald-400 px-3 py-1.5 text-xs font-bold text-black">You're sharing your screen</p>}
            {peerSharing && !blockedShare && <p className="rounded-full bg-black/70 px-3 py-1.5 text-xs">{joined.counterpartName} is sharing their screen</p>}
            {call.peerFlags?.hand && <p className="flex items-center gap-1.5 rounded-full bg-amber-300 px-3 py-1.5 text-xs font-bold text-black"><Hand className="h-3.5 w-3.5" /> Hand raised</p>}
          </div>
          {hud && (
            <div className="absolute right-3 top-3">
              <DiagnosticsHud stats={call.stats} connection={call.connection} turnAvailable={joined.turnAvailable} forced={joined.forceTurnRelay} />
            </div>
          )}
          {safety && (
            <div className="absolute left-1/2 top-14 w-72 -translate-x-1/2 rounded-2xl bg-white p-4 text-center text-[#141b2b]">
              <p className="text-xs font-semibold text-black/55">Safety fingerprint</p>
              <p className="mt-1 font-mono text-2xl font-extrabold tracking-widest" data-testid="safety-code">{call.code ?? "—"}</p>
              <p className="mt-1 text-xs text-black/60">Read it aloud. If you both see the same code, nobody is sitting in the middle of this call.</p>
            </div>
          )}
        </div>

        {chatOpen && (
          <aside className="absolute inset-x-0 bottom-20 top-14 z-10 flex flex-col rounded-2xl bg-[#1b2234] p-3 sm:static sm:ml-2 sm:w-80">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold">Chat</p>
              <button type="button" onClick={() => setChatOpen(false)} aria-label="Close chat"><X className="h-4 w-4" /></button>
            </div>
            <p className="text-[11px] text-white/40">Goes directly between you. Not saved by Edurack.</p>
            <div className="my-2 min-h-0 flex-1 space-y-2 overflow-y-auto">
              {call.chat.map((c) => (
                <p key={c.id} className={`w-fit max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm ${c.mine ? "ml-auto bg-white text-[#141b2b]" : "bg-white/10"}`}>
                  {c.text.split(/(https?:\/\/\S+)/g).map((part, i) =>
                    i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer noopener" className="underline">{part}</a> : part,
                  )}
                </p>
              ))}
              <div ref={chatEnd} />
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (call.sendChat(draft)) setDraft("");
              }}
              className="flex gap-2"
            >
              <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder={call.channelOpen ? "Message, link or formula" : "Available once connected"} aria-label="Chat message" className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2 text-sm outline-none" />
              <button type="submit" disabled={!call.channelOpen || !draft.trim()} className="rounded-full bg-white px-4 text-sm font-bold text-[#141b2b] disabled:opacity-40">Send</button>
            </form>
          </aside>
        )}
      </div>

      {!call.hasAudio && !call.hasCamera && (
        <p className="px-3 pt-2 text-center text-xs text-amber-200">This tab has no camera or microphone. Leave, then join again once they work on the preview screen.</p>
      )}

      {notice && (
        <p role="status" className="absolute bottom-28 left-1/2 z-20 w-max max-w-[90%] -translate-x-1/2 rounded-2xl bg-white px-4 py-2.5 text-center text-sm font-semibold text-[#141b2b] shadow-xl">
          {notice}
        </p>
      )}

      <footer className="mx-auto my-2 flex max-w-full flex-wrap items-start justify-center gap-x-0.5 gap-y-2 rounded-3xl bg-white/5 px-1.5 py-2.5 sm:gap-x-1 sm:px-3 ring-1 ring-white/10">
        <Control label={call.mic ? "Mute" : "Unmute"} text="Mic" active={!call.mic} disabled={!call.hasAudio} onClick={() => call.setMic(!call.mic)}>
          {call.mic ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </Control>
        <Control label={call.cam ? "Turn camera off" : "Turn camera on"} text="Camera" active={!call.cam} disabled={!call.hasCamera || call.audioOnly} onClick={() => call.setCam(!call.cam)}>
          {call.cam ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </Control>
        {cameras > 1 && (
          <Control label="Flip camera" text="Flip" disabled={!call.hasCamera || call.audioOnly || !call.cam} onClick={() => void call.flipCamera()}>
            <FlipCamera className="h-5 w-5" />
          </Control>
        )}
        <Control label={sharing ? "Stop sharing screen" : "Share screen"} text={sharing ? "Stop" : "Share"} active={sharing} dim={shareLocked || !canCapture} onClick={share}>
          {sharing ? <ScreenShareOff className="h-5 w-5" /> : <ScreenShare className="h-5 w-5" />}
        </Control>
        {isMentor && (
          <Control
            label={call.studentMayShare ? "Stop student screen sharing" : "Allow student screen sharing"}
            text={call.studentMayShare ? "Student: on" : "Student: off"}
            active={call.studentMayShare}
            onClick={() => {
              call.setStudentMayShare(!call.studentMayShare);
              setNotice(call.studentMayShare ? `${joined.counterpartName} can no longer share their screen.` : `${joined.counterpartName} can now share their screen.`);
            }}
          >
            {call.studentMayShare ? <ShareAllowed className="h-5 w-5" /> : <ShareLocked className="h-5 w-5" />}
          </Control>
        )}
        <Control label="Raise hand" text="Hand" active={call.hand} onClick={() => call.setHand(!call.hand)}>
          <Hand className="h-5 w-5" />
        </Control>
        <Control label="Audio only (saves data)" text="Data saver" active={call.audioOnly} onClick={() => call.setAudioOnly(!call.audioOnly)}>
          <LowData className="h-5 w-5" />
        </Control>
        <div className="relative">
          <Control label="Chat" text="Chat" active={chatOpen} onClick={() => setChatOpen((v) => !v)}>
            <Message className="h-5 w-5" />
          </Control>
          {unread > 0 && <span className="absolute -top-1 right-1 grid h-5 min-w-5 place-items-center rounded-full bg-rose-500 px-1 text-[11px] font-bold">{unread}</span>}
        </div>
        <Control label="Leave call" text="Leave" danger onClick={() => void call.leave(false)}>
          <PhoneOff className="h-5 w-5" />
        </Control>
        {isMentor && (
          <button
            type="button"
            onClick={() => (confirmEnd ? void call.leave(true) : setConfirmEnd(true))}
            onBlur={() => setConfirmEnd(false)}
            className={`h-12 rounded-2xl border px-4 text-sm font-bold ${confirmEnd ? "border-rose-500 bg-rose-600 text-white" : "border-rose-400/50 text-rose-200"}`}
          >
            {confirmEnd ? "Tap again to end for both" : "End for both"}
          </button>
        )}
      </footer>
      {call.peerFlags?.audioOnly && !call.audioOnly && <p className="pb-2 text-center text-xs text-white/50">{joined.counterpartName} switched to audio only to save data.</p>}
    </div>
  );
}
