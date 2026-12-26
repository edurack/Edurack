import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { noindexHead } from "@/lib/seo";
import { getCallRoomPreview, joinCallRoom } from "@/server-functions/video-call";
import { GreenRoom, type RoomPreview } from "@/components/video/green-room";
import { CallRoom } from "@/components/video/call-room";
import type { CallRole, IceServerConfig } from "@/lib/video-room-core";

export const Route = createFileRoute("/call/$roomCode")({
  head: () => noindexHead("1:1 Mentorship Video Call"),
  validateSearch: (search: Record<string, unknown>): { testToken?: string } => ({
    testToken: typeof search.testToken === "string" && search.testToken ? search.testToken : undefined,
  }),
  component: CallPage,
});

const MENTOR_SESSION_KEY = "mentor_session_token";

type ActiveSession = {
  room: RoomPreview;
  role: CallRole;
  roomTicket: string;
  iceServers: IceServerConfig[];
  preJoinMaxSeq: number;
  peerPresent: boolean;
  peerGeneration: number;
  turnLatencyMs: number | null;
  stream: MediaStream | null;
  micMuted: boolean;
  camOff: boolean;
};

function CallPage() {
  const { roomCode } = Route.useParams();
  const { testToken } = Route.useSearch();
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [mentorToken, setMentorToken] = useState<string | null>(null);
  const [clientReady, setClientReady] = useState(false);

  const [preview, setPreview] = useState<{
    room: RoomPreview;
    role: CallRole;
    canEnter: boolean;
    windowReason: string | null;
  } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [active, setActive] = useState<ActiveSession | null>(null);
  const [endedNotice, setEndedNotice] = useState<string | null>(null);

  useEffect(() => {
    try {
      setMentorToken(localStorage.getItem(MENTOR_SESSION_KEY));
    } catch {
      setMentorToken(null);
    }
    setClientReady(true);
  }, []);

  useEffect(() => {
    if (!clientReady || authLoading) return;

    if (!testToken && !mentorToken && !user) {
      navigate({ to: "/auth", search: { redirect: `/call/${roomCode}` } as any });
      return;
    }

    let cancelled = false;
    (async () => {
      setLoadError(null);
      try {
        const firebaseToken = !testToken && user ? await user.getIdToken() : undefined;
        const res = await getCallRoomPreview({
          data: {
            roomCode,
            ...(testToken ? { testToken } : {}),
            ...(mentorToken && !testToken ? { mentorToken } : {}),
            ...(firebaseToken ? { firebaseToken } : {}),
          },
        });
        if (!cancelled) {
          setPreview(res as typeof preview);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "Could not open this 1:1 call room.");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [clientReady, authLoading, user, mentorToken, testToken, roomCode, navigate]);

  async function handleJoin(opts: { stream: MediaStream | null; micMuted: boolean; camOff: boolean }) {
    if (!preview) return;
    setJoining(true);
    setJoinError(null);
    try {
      const firebaseToken = !testToken && user ? await user.getIdToken() : undefined;
      const joined = await joinCallRoom({
        data: {
          roomCode,
          ...(testToken ? { testToken } : {}),
          ...(mentorToken && !testToken ? { mentorToken } : {}),
          ...(firebaseToken ? { firebaseToken } : {}),
        },
      });
      setActive({
        room: joined.room as RoomPreview,
        role: joined.role,
        roomTicket: joined.roomTicket,
        iceServers: joined.iceServers,
        preJoinMaxSeq: joined.preJoinMaxSeq,
        peerPresent: joined.peerPresent,
        peerGeneration: joined.peerGeneration,
        turnLatencyMs: joined.turnLatencyMs,
        stream: opts.stream,
        micMuted: opts.micMuted,
        camOff: opts.camOff,
      });
    } catch (err) {
      opts.stream?.getTracks().forEach((t) => t.stop());
      setJoinError(err instanceof Error ? err.message : "Failed to join the call.");
    } finally {
      setJoining(false);
    }
  }

  function backDestination() {
    if (testToken) return "/admin/dashboard?tab=videoTest";
    if (mentorToken && preview?.role === "mentor") return "/mentor/dashboard?tab=sessions";
    return "/my-sessions";
  }

  if (!clientReady || (authLoading && !testToken && !mentorToken)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c111d] text-white">
        <Loader2 className="h-6 w-6 animate-spin text-white/60" />
      </div>
    );
  }

  if (endedNotice !== null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c111d] p-4 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#141b2b] p-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="h-7 w-7" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold">Call ended</h1>
          <p className="mt-2 text-sm text-white/65">{endedNotice || "Your encrypted 1:1 session has wrapped up."}</p>
          <div className="mt-6 flex flex-col gap-2">
            <a
              href={backDestination()}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-6 text-sm font-bold text-[#141b2b]"
            >
              Return to dashboard
            </a>
            {preview?.canEnter && !/ended/i.test(endedNotice) && (
              <button
                type="button"
                onClick={() => {
                  setEndedNotice(null);
                  setActive(null);
                }}
                className="min-h-10 text-xs font-semibold text-white/65 hover:text-white"
              >
                Rejoin call
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (active) {
    return (
      <CallRoom
        room={active.room}
        role={active.role}
        roomTicket={active.roomTicket}
        iceServers={active.iceServers}
        preJoinMaxSeq={active.preJoinMaxSeq}
        peerPresent={active.peerPresent}
        peerGeneration={active.peerGeneration}
        turnLatencyMs={active.turnLatencyMs}
        initialStream={active.stream}
        initialMicMuted={active.micMuted}
        initialCamOff={active.camOff}
        onEnded={(reason) => {
          setActive(null);
          setEndedNotice(reason ?? "You left the call.");
        }}
      />
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c111d] p-4 text-white">
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#141b2b] p-8 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-rose-500/20 text-rose-300">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-xl font-bold">Cannot open call room</h1>
          <p className="mt-2 text-sm text-white/65">{loadError}</p>
          <Link
            to="/my-sessions"
            className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full bg-white px-6 text-sm font-bold text-[#141b2b]"
          >
            Go to My Sessions
          </Link>
        </div>
      </div>
    );
  }

  if (!preview) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0c111d] text-white">
        <Loader2 className="h-6 w-6 animate-spin text-white/60" />
      </div>
    );
  }

  return (
    <GreenRoom
      room={preview.room}
      role={preview.role}
      canEnter={preview.canEnter}
      windowReason={preview.windowReason}
      joining={joining}
      joinError={joinError}
      onJoin={handleJoin}
      onCancel={() => {
        window.location.href = backDestination();
      }}
    />
  );
}
