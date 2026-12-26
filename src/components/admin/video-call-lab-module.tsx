import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Database,
  ExternalLink,
  Loader2,
  Play,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Video,
  XCircle,
} from "lucide-react";
import {
  cleanupAdminTestCalls,
  createAdminTestCall,
  endAdminTestCall,
  getVideoLabStatus,
  initVideoSchema,
  testCloudflareTurnConnection,
} from "@/server-functions/video-call-admin";

type AdminUser = { getIdToken: () => Promise<string> };

type TestRoomItem = {
  id: string;
  roomCode: string;
  title: string;
  status: string;
  durationMinutes: number;
  forceTurnRelay: boolean;
  mentorJoinedAt: string | null;
  studentJoinedAt: string | null;
  mentorGeneration: number;
  studentGeneration: number;
  signalCount: number;
  createdAt: string;
  mentorPath: string;
  studentPath: string;
  mentorUrl: string;
  studentUrl: string;
};

type LabStatus = {
  schemaReady: boolean;
  turnConfigured: boolean;
  signingConfigured: boolean;
  realtimeConfigured: boolean;
  testRooms: TestRoomItem[];
};

type TurnHealthResult = {
  ok: boolean;
  latencyMs: number;
  ttlSeconds: number;
  iceServerCount: number;
  urls: string[];
  hasStun: boolean;
  hasTurnUdp: boolean;
  hasTurnTcp: boolean;
  hasTurnTls: boolean;
};

function resolveCurrentOriginUrl(path: string): string {
  if (typeof window === "undefined") return path;
  return `${window.location.origin}${path}`;
}

export function VideoCallLabModule({ adminUser }: { adminUser: AdminUser }) {
  const [status, setStatus] = useState<LabStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [turnHealth, setTurnHealth] = useState<TurnHealthResult | null>(null);
  const [turnTesting, setTurnTesting] = useState(false);
  const [schemaIniting, setSchemaIniting] = useState(false);

  const [title, setTitle] = useState("Admin QA · 1:1 Mentorship Test");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [forceTurnRelay, setForceTurnRelay] = useState(false);
  const [creating, setCreating] = useState(false);

  const [activeTestRoom, setActiveTestRoom] = useState<TestRoomItem | null>(null);
  const [splitPreview, setSplitPreview] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    setError(null);
    try {
      const token = await adminUser.getIdToken();
      const res = await getVideoLabStatus({ data: { token } });
      setStatus(res);
      if (!activeTestRoom && res.testRooms.length > 0) {
        const liveOrSched = res.testRooms.find((r) => r.status === "scheduled" || r.status === "live");
        if (liveOrSched) setActiveTestRoom(liveOrSched);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Video Call Lab status.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adminUser]);

  async function handleInitSchema() {
    setSchemaIniting(true);
    setError(null);
    setNotice(null);
    try {
      const token = await adminUser.getIdToken();
      await initVideoSchema({ data: { token } });
      setNotice("edurack_video tables initialized in Supabase PostgreSQL.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to initialize video schema.");
    } finally {
      setSchemaIniting(false);
    }
  }

  async function handleTestTurn() {
    setTurnTesting(true);
    setError(null);
    try {
      const token = await adminUser.getIdToken();
      const res = await testCloudflareTurnConnection({ data: { token } });
      setTurnHealth(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cloudflare TURN check failed.");
      setTurnHealth(null);
    } finally {
      setTurnTesting(false);
    }
  }

  async function handleCreateTestCall() {
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const token = await adminUser.getIdToken();
      const res = await createAdminTestCall({
        data: { token, title, durationMinutes, forceTurnRelay },
      });
      const created: TestRoomItem = {
        id: res.room.id,
        roomCode: res.room.roomCode,
        title: res.room.title,
        status: res.room.status,
        durationMinutes: res.room.durationMinutes,
        forceTurnRelay: res.room.forceTurnRelay,
        mentorJoinedAt: null,
        studentJoinedAt: null,
        mentorGeneration: 0,
        studentGeneration: 0,
        signalCount: 0,
        createdAt: res.room.createdAt,
        mentorPath: res.mentorPath,
        studentPath: res.studentPath,
        mentorUrl: res.mentorUrl,
        studentUrl: res.studentUrl,
      };
      setActiveTestRoom(created);
      setNotice("Test 1:1 room created. Open the Mentor link in one tab and Student link in Incognito or a phone.");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create test video call.");
    } finally {
      setCreating(false);
    }
  }

  async function handleEndRoom(roomId: string) {
    setBusyRoomId(roomId);
    setError(null);
    try {
      const token = await adminUser.getIdToken();
      await endAdminTestCall({ data: { token, roomId } });
      if (activeTestRoom?.id === roomId) {
        setSplitPreview(false);
      }
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to end test room.");
    } finally {
      setBusyRoomId(null);
    }
  }

  async function handleCleanup() {
    setError(null);
    setNotice(null);
    try {
      const token = await adminUser.getIdToken();
      const res = await cleanupAdminTestCalls({ data: { token } });
      setNotice(`Cleaned up ${res.deleted} ended/expired test room${res.deleted === 1 ? "" : "s"}.`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cleanup failed.");
    }
  }

  async function copyLink(key: string, path: string) {
    const full = resolveCurrentOriginUrl(path);
    try {
      await navigator.clipboard.writeText(full);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2000);
    } catch {
      window.prompt("Copy test link:", full);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Video Call Lab (Cloudflare TURN QA)
          </h1>
          <p className="mt-1 text-sm text-foreground/60">
            Test Edurack&apos;s end-to-end encrypted 1:1 mentorship calls as both Mentor and Student without needing mentor credentials.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={loading}
          className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">{error}</p>
        </div>
      )}

      {notice && (
        <div role="status" className="flex items-start gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="flex-1">{notice}</p>
        </div>
      )}

      {/* System Health & Cloudflare TURN Diagnostics */}
      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
              Infrastructure & Cloudflare TURN Health
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {status && !status.schemaReady && (
              <button
                type="button"
                onClick={() => void handleInitSchema()}
                disabled={schemaIniting}
                className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-60"
              >
                {schemaIniting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
                Initialize Video Schema
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleTestTurn()}
              disabled={turnTesting || !status?.turnConfigured}
              className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {turnTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Activity className="h-3.5 w-3.5" />}
              Test Cloudflare TURN API
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <HealthTile
            label="Supabase Schema"
            ok={Boolean(status?.schemaReady)}
            detail={status?.schemaReady ? "edurack_video ready" : "Click Initialize Video Schema"}
          />
          <HealthTile
            label="Cloudflare TURN Keys"
            ok={Boolean(status?.turnConfigured)}
            detail={status?.turnConfigured ? "Key ID & Token set" : "Set CLOUDFLARE_TURN_KEY_ID & API_TOKEN"}
          />
          <HealthTile
            label="Ticket Signing"
            ok={Boolean(status?.signingConfigured)}
            detail={status?.signingConfigured ? "HMAC-SHA256 active" : "Set VIDEO_ROOM_SECRET"}
          />
          <HealthTile
            label="Realtime Wake-Up"
            ok={Boolean(status?.realtimeConfigured)}
            detail={status?.realtimeConfigured ? "Supabase Realtime + Poll" : "Fallback HTTP Poll"}
          />
        </div>

        {turnHealth && (
          <div className="clay-inset mt-4 rounded-2xl p-4 text-xs">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-bold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Cloudflare TURN reachable in {turnHealth.latencyMs}ms
              </span>
              <span className="text-foreground/60">
                {turnHealth.iceServerCount} ICE blocks · STUN: {turnHealth.hasStun ? "Yes" : "No"} · UDP:{" "}
                {turnHealth.hasTurnUdp ? "Yes" : "No"} · TCP: {turnHealth.hasTurnTcp ? "Yes" : "No"} · TLS 443:{" "}
                {turnHealth.hasTurnTls ? "Yes" : "No"}
              </span>
            </div>
            <p className="mt-2 break-all font-mono text-[11px] text-foreground/55">
              {turnHealth.urls.join("  ·  ")}
            </p>
          </div>
        )}
      </div>

      {/* Create & Launch Test Room */}
      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex items-center gap-2">
          <Video className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
            Create 1:1 Admin Test Call
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <label className="block md:col-span-2">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
              Test Session Title
            </span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="clay-inset w-full rounded-2xl px-4 py-2.5 text-sm text-foreground focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-foreground/50">
              Duration
            </span>
            <select
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              className="clay-inset w-full rounded-2xl px-4 py-2.5 text-sm text-foreground focus:outline-none"
            >
              <option value={15}>15 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={60}>60 minutes</option>
            </select>
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-foreground/75">
            <input
              type="checkbox"
              checked={forceTurnRelay}
              onChange={(e) => setForceTurnRelay(e.target.checked)}
              className="h-4 w-4 rounded accent-primary"
            />
            <span>
              <strong>Force Cloudflare TURN Relay</strong> (`iceTransportPolicy: "relay"`) — proves TURN media relay even on localhost/same Wi-Fi
            </span>
          </label>

          <button
            type="button"
            onClick={() => void handleCreateTestCall()}
            disabled={creating || !status?.schemaReady || !status?.turnConfigured}
            className="clay-btn inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold disabled:opacity-50"
          >
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Generate Mentor & Student Test Links
          </button>
        </div>
      </div>

      {/* Active Dual Launch Pad */}
      {activeTestRoom && activeTestRoom.status !== "ended" && (
        <div className="clay border border-primary/25 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                  <Radio className="h-3 w-3" />
                  Ready to Test
                </span>
                {activeTestRoom.forceTurnRelay && (
                  <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-900">
                    Forced TURN Relay
                  </span>
                )}
              </div>
              <h3 className="mt-1.5 font-display text-lg font-bold">{activeTestRoom.title}</h3>
              <p className="text-xs text-foreground/60">
                Open Mentor in this browser and Student in an Incognito window or on your phone (mute one tab if on the same laptop).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSplitPreview((v) => !v)}
              className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <Columns2 className="h-3.5 w-3.5" />
              {splitPreview ? "Hide Side-by-Side Iframes" : "Quick Split-Screen Smoke Test"}
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <ParticipantLaunchCard
              roleLabel="Mentor (Simulated)"
              description="Impolite WebRTC peer · includes End Session & wrap-up controls"
              path={activeTestRoom.mentorPath}
              copied={copiedKey === `m-${activeTestRoom.id}`}
              onCopy={() => void copyLink(`m-${activeTestRoom.id}`, activeTestRoom.mentorPath)}
            />
            <ParticipantLaunchCard
              roleLabel="Student (Simulated)"
              description="Polite WebRTC peer · works in Incognito or mobile without login"
              path={activeTestRoom.studentPath}
              copied={copiedKey === `s-${activeTestRoom.id}`}
              onCopy={() => void copyLink(`s-${activeTestRoom.id}`, activeTestRoom.studentPath)}
            />
          </div>

          {splitPreview && (
            <div className="mt-5 space-y-2">
              <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900">
                Split-screen preview embeds both sides here. Mute your mic/speakers on one side to avoid echo, or use separate devices for full audio QA.
              </p>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <div className="overflow-hidden rounded-2xl border border-border bg-black">
                  <div className="bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white">Mentor Side</div>
                  <iframe
                    src={activeTestRoom.mentorPath}
                    title="Mentor call preview"
                    allow="camera; microphone; display-capture; autoplay"
                    className="h-[460px] w-full border-0"
                  />
                </div>
                <div className="overflow-hidden rounded-2xl border border-border bg-black">
                  <div className="bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white">Student Side</div>
                  <iframe
                    src={activeTestRoom.studentPath}
                    title="Student call preview"
                    allow="camera; microphone; display-capture; autoplay"
                    className="h-[460px] w-full border-0"
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Test Rooms */}
      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
            Recent Admin Test Rooms
          </h2>
          {status && status.testRooms.length > 0 && (
            <button
              type="button"
              onClick={() => void handleCleanup()}
              className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-foreground/70"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clean up ended/expired
            </button>
          )}
        </div>

        {!status || status.testRooms.length === 0 ? (
          <p className="text-sm text-foreground/55">
            No test rooms yet. Create one above to test 1:1 calls end-to-end.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {status.testRooms.map((r) => (
              <li
                key={r.id}
                className="clay-inset flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-foreground">{r.title}</p>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        r.status === "live"
                          ? "bg-emerald-100 text-emerald-900"
                          : r.status === "ended"
                            ? "bg-slate-200 text-slate-700"
                            : "bg-sky-100 text-sky-900"
                      }`}
                    >
                      {r.status}
                    </span>
                    {r.forceTurnRelay && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                        Relay-Only
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-foreground/55">
                    Mentor joins: {r.mentorGeneration} · Student joins: {r.studentGeneration} · Signals: {r.signalCount}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {r.status !== "ended" && (
                    <>
                      <button
                        type="button"
                        onClick={() => setActiveTestRoom(r)}
                        className="clay-btn-ghost inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold"
                      >
                        <Play className="h-3 w-3" />
                        Launch
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyLink(`list-m-${r.id}`, r.mentorPath)}
                        className="clay-btn-ghost rounded-full px-3 py-1.5 text-xs font-semibold"
                      >
                        {copiedKey === `list-m-${r.id}` ? "Copied!" : "Copy Mentor"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyLink(`list-s-${r.id}`, r.studentPath)}
                        className="clay-btn-ghost rounded-full px-3 py-1.5 text-xs font-semibold"
                      >
                        {copiedKey === `list-s-${r.id}` ? "Copied!" : "Copy Student"}
                      </button>
                      <button
                        type="button"
                        disabled={busyRoomId === r.id}
                        onClick={() => void handleEndRoom(r.id)}
                        className="clay-btn-ghost rounded-full px-3 py-1.5 text-xs font-semibold text-rose-700"
                      >
                        End
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function HealthTile({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <div className="clay-inset rounded-2xl p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-foreground">{label}</span>
        {ok ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
        ) : (
          <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
        )}
      </div>
      <p className="mt-1 text-[11px] text-foreground/60">{detail}</p>
    </div>
  );
}

function ParticipantLaunchCard({
  roleLabel,
  description,
  path,
  copied,
  onCopy,
}: {
  roleLabel: string;
  description: string;
  path: string;
  copied: boolean;
  onCopy: () => void;
}) {
  return (
    <div className="clay-inset rounded-2xl p-4">
      <p className="text-sm font-bold text-foreground">{roleLabel}</p>
      <p className="mt-0.5 text-xs text-foreground/60">{description}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a
          href={path}
          target="_blank"
          rel="noreferrer"
          className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold"
        >
          Open Call
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
        <button
          type="button"
          onClick={onCopy}
          className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
        >
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
          {copied ? "Copied link!" : "Copy link"}
        </button>
      </div>
    </div>
  );
}
