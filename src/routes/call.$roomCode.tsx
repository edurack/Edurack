import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { IconLoader2 as Loader2 } from "@tabler/icons-react";
import { useAuth } from "@/lib/auth-context";
import { noindexHead } from "@/lib/seo";
import { completeCallSession, getCallRoomInfo, joinCallRoom, type CallAccess } from "@/server-functions/video-call";
import { GreenRoom, type LobbyChoice, type LobbyInfo } from "@/components/video/green-room";
import { CallRoom } from "@/components/video/call-room";
import type { EndReason, JoinedRoom } from "@/components/video/use-call";

export const Route = createFileRoute("/call/$roomCode")({
  // Camera, WebRTC and local tokens exist only in the browser.
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { testToken?: string; muted?: number } => ({
    testToken: typeof s.testToken === "string" ? s.testToken : undefined,
    muted: s.muted ? 1 : undefined,
  }),
  head: () => noindexHead("Video call"),
  component: CallPage,
});

type Stage =
  | { name: "loading" }
  | { name: "error"; message: string }
  | { name: "lobby"; info: LobbyInfo & { role: "mentor" | "student" } }
  | { name: "call"; info: LobbyInfo & { role: "mentor" | "student" }; joined: JoinedRoom; choice: LobbyChoice }
  | { name: "after"; joined: JoinedRoom; reason: EndReason; seconds: number };

function mentorToken(): string | undefined {
  try {
    return localStorage.getItem("mentor_session_token") ?? undefined;
  } catch {
    return undefined;
  }
}

function CallPage() {
  const { roomCode } = Route.useParams();
  const { testToken, muted } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [stage, setStage] = useState<Stage>({ name: "loading" });
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mentor = useMemo(() => (testToken ? undefined : mentorToken()), [testToken]);

  async function access(): Promise<CallAccess> {
    if (testToken) return { roomCode, testToken };
    return { roomCode, mentorToken: mentor, firebaseToken: await user?.getIdToken() };
  }

  useEffect(() => {
    if (!testToken && loading) return;
    if (!testToken && !user && !mentor) {
      void navigate({ to: "/auth", search: { redirect: `/call/${roomCode}` }, replace: true });
      return;
    }
    let cancelled = false;
    setStage({ name: "loading" });
    (async () => {
      try {
        const info = await getCallRoomInfo({ data: await access() });
        if (!cancelled) setStage({ name: "lobby", info });
      } catch (err) {
        if (!cancelled) setStage({ name: "error", message: err instanceof Error ? err.message : "Couldn't open this call." });
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomCode, testToken, loading, user?.uid, attempt]);

  // Release camera and mic whenever we leave the call screen.
  const media = stage.name === "call" ? stage.choice.media : null;
  useEffect(() => () => media?.getTracks().forEach((t) => t.stop()), [media]);

  async function join(choice: LobbyChoice) {
    if (stage.name !== "lobby") return;
    setJoining(true);
    setJoinError(null);
    try {
      const joined = await joinCallRoom({ data: await access() });
      setStage({ name: "call", info: stage.info, joined, choice });
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "Couldn't join the call.");
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-[#0f1524] text-white" data-ph-block>
      {stage.name === "loading" && (
        <div className="m-auto">
          <Loader2 className="h-7 w-7 animate-spin text-white/60" />
        </div>
      )}
      {stage.name === "error" && (
        <div className="m-auto max-w-md p-6 text-center">
          <h1 className="font-display text-2xl font-extrabold">Can't open this call</h1>
          <p className="mt-2 text-sm text-white/70">{stage.message}</p>
          <div className="mt-5 flex justify-center gap-3">
            <button type="button" onClick={() => setAttempt((a) => a + 1)} className="rounded-full bg-white px-5 py-2.5 text-sm font-bold text-[#141b2b]">Try again</button>
            {!testToken && !user && (
              <Link to="/auth" search={{ redirect: `/call/${roomCode}` }} className="rounded-full border border-white/25 px-5 py-2.5 text-sm font-bold">Sign in as student</Link>
            )}
            <Link to="/" className="rounded-full border border-white/25 px-5 py-2.5 text-sm font-bold">Go home</Link>
          </div>
        </div>
      )}
      {stage.name === "lobby" && (
        <div className="m-auto w-full">
          <GreenRoom info={stage.info} startMuted={!!muted} joining={joining} error={joinError} onJoin={(c) => void join(c)} />
        </div>
      )}
      {stage.name === "call" && (
        <CallRoom
          key={stage.joined.roomTicket}
          joined={stage.joined}
          roomCode={roomCode}
          media={stage.choice.media}
          initial={{ mic: stage.choice.mic, cam: stage.choice.cam }}
          muteRemote={!!muted}
          onEnd={(reason, seconds) => setStage({ name: "after", joined: stage.joined, reason, seconds })}
        />
      )}
      {stage.name === "after" && <AfterCall {...stage} onRejoin={() => setAttempt((a) => a + 1)} />}
    </div>
  );
}

const HEADLINE: Record<EndReason, string> = {
  left: "You left the call",
  ended: "The call has ended",
  replaced: "You joined from another tab or device",
  expired: "Your call session expired",
};

function AfterCall({ joined, reason, seconds, onRejoin }: { joined: JoinedRoom; reason: EndReason; seconds: number; onRejoin: () => void }) {
  const [done, setDone] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<string | null>(null);
  const isMentor = joined.role === "mentor" && !joined.isTest;

  async function complete() {
    setDone("busy");
    setError(null);
    try {
      await completeCallSession({ data: { roomTicket: joined.roomTicket } });
      setDone("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't mark it complete.");
      setDone("idle");
    }
  }

  return (
    <div className="m-auto max-w-md p-6 text-center">
      <h1 className="font-display text-3xl font-extrabold">{HEADLINE[reason]}</h1>
      <p className="mt-2 text-sm text-white/60">
        {joined.title} · {Math.floor(seconds / 60)} min {seconds % 60} s
      </p>
      {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      <div className="mt-6 flex flex-col gap-2">
        {isMentor && done !== "done" && (
          <button type="button" onClick={() => void complete()} disabled={done === "busy"} className="min-h-11 rounded-full bg-emerald-400 text-sm font-bold text-black disabled:opacity-50">
            Mark session complete
          </button>
        )}
        {done === "done" && <p className="text-sm font-bold text-emerald-300">Session marked complete.</p>}
        {(reason === "left" || reason === "replaced" || (reason === "ended" && isMentor && done !== "done")) && (
          <button type="button" onClick={onRejoin} className="min-h-11 rounded-full bg-white text-sm font-bold text-[#141b2b]">Rejoin</button>
        )}
        {joined.isTest ? (
          <a href="/admin/dashboard?tab=videoTest" className="min-h-11 content-center rounded-full border border-white/25 text-sm font-bold">Return to Admin Video Lab</a>
        ) : (
          <a href={joined.role === "mentor" ? "/mentor/dashboard" : "/my-sessions"} className="min-h-11 content-center rounded-full border border-white/25 text-sm font-bold">
            {joined.role === "mentor" ? "Back to mentor portal" : "Back to my sessions"}
          </a>
        )}
      </div>
    </div>
  );
}
