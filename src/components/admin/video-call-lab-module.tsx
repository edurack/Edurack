// Admin → Video Call Lab. Run a full 1:1 call as both sides, without mentor or student logins.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import qrcode from "qrcode-generator";
import {
  checkCloudflareTurnHealth,
  cleanupExpiredTestCalls,
  createAdminTestCall,
  endAdminTestCall,
  listAdminTestCalls,
} from "@/server-functions/video-call-admin";

type AdminUser = { getIdToken: () => Promise<string> };
type Health = Awaited<ReturnType<typeof checkCloudflareTurnHealth>>;
type TestRoom = Awaited<ReturnType<typeof listAdminTestCalls>>["rooms"][number];
type Links = { mentorPath: string; studentPath: string };

function Qr({ value }: { value: string }) {
  const src = useMemo(() => {
    const qr = qrcode(0, "M");
    qr.addData(value);
    qr.make();
    return qr.createDataURL(4, 8);
  }, [value]);
  return <img src={src} alt="QR code for the student test link" className="h-48 w-48 rounded-xl bg-white p-1" style={{ imageRendering: "pixelated" }} />;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="clay space-y-4 p-5">
      <h3 className="font-display text-lg font-bold">{title}</h3>
      {children}
    </section>
  );
}

const button = "rounded-full border border-border px-4 py-2 text-xs font-bold text-foreground/80 disabled:opacity-50";
const primary = "rounded-full bg-foreground px-5 py-2 text-xs font-bold text-background disabled:opacity-50";
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "—");

function LaunchPad({ links }: { links: Links }) {
  const [copied, setCopied] = useState<string | null>(null);
  const [split, setSplit] = useState(false);
  const origin = window.location.origin;

  async function copy(which: string, path: string) {
    try {
      await navigator.clipboard.writeText(origin + path);
      setCopied(which);
    } catch {
      window.prompt("Copy this link", origin + path);
    }
  }

  return (
    <Card title="Dual launch pad">
      <div className="flex flex-wrap items-start gap-6">
        {(
          [
            ["mentor", "Mentor", links.mentorPath],
            ["student", "Student", links.studentPath],
          ] as const
        ).map(([key, label, path]) => (
          <div key={key} className="space-y-2">
            <p className="text-sm font-bold">{label}</p>
            <div className="flex gap-2">
              <a href={path} target="_blank" rel="noreferrer" className={primary}>Open as {label}</a>
              <button type="button" onClick={() => void copy(key, path)} className={button}>{copied === key ? "Copied" : "Copy link"}</button>
            </div>
            {key === "student" && (
              <>
                <Qr value={origin + path} />
                <p className="max-w-[12rem] text-xs text-foreground/55">Scan with a phone on mobile data to test across two networks.</p>
              </>
            )}
          </div>
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs font-semibold">
        <input type="checkbox" checked={split} onChange={(e) => setSplit(e.target.checked)} />
        Side-by-side tester (both mics start muted and sound is off, to prevent feedback)
      </label>
      {split && (
        <div className="grid gap-3 lg:grid-cols-2">
          {[links.mentorPath, links.studentPath].map((path, i) => (
            <iframe key={path} title={i ? "Student view" : "Mentor view"} src={`${path}&muted=1`} allow="camera; microphone; display-capture" className="h-[34rem] w-full rounded-2xl border border-border" />
          ))}
        </div>
      )}
    </Card>
  );
}

export function VideoCallLabModule({ adminUser }: { adminUser: AdminUser }) {
  const [health, setHealth] = useState<Health | null>(null);
  const [rooms, setRooms] = useState<TestRoom[] | null>(null);
  const [links, setLinks] = useState<Links | null>(null);
  const [duration, setDuration] = useState(30);
  const [title, setTitle] = useState("Admin test call");
  const [forceRelay, setForceRelay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setRooms((await listAdminTestCalls({ data: { token: await adminUser.getIdToken() } })).rooms);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't load test rooms.");
    }
  }, [adminUser]);

  useEffect(() => {
    void refresh();
    const t = setInterval(() => document.visibilityState === "visible" && void refresh(), 10_000);
    return () => clearInterval(t);
  }, [refresh]);

  async function run(fn: (token: string) => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await fn(await adminUser.getIdToken());
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const flag = (label: string, ok: boolean) => (
    <span className={`rounded-full px-3 py-1 text-xs font-bold ${ok ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"}`}>
      {ok ? "✓" : "✗"} {label}
    </span>
  );

  return (
    <div className="space-y-5">
      <h2 className="font-display text-xl font-bold text-foreground">Video Call Lab</h2>
      {error && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

      <Card title="Cloudflare TURN health">
        <button type="button" disabled={busy} className={primary} onClick={() => void run(async (token) => setHealth(await checkCloudflareTurnHealth({ data: { token } })))}>
          Run live check
        </button>
        {health && (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              {flag("TURN keys set", health.keysSet)}
              {flag("Room secret set", health.secretSet)}
              {flag("Database migrated", health.database === "ok")}
              {flag("STUN", health.stun)}
              {flag("TURN UDP", health.turnUdp)}
              {flag("TURN TCP", health.turnTcp)}
              {flag("TURN TLS", health.turnTls)}
            </div>
            <p className="text-sm text-foreground/70">
              {health.ok ? `OK · ${health.serverCount} ICE URLs in ${health.latencyMs} ms` : health.error}
            </p>
            {health.database !== "ok" && <p className="text-sm text-rose-700">Database: {health.database}</p>}
          </div>
        )}
      </Card>

      <Card title="Create a 1:1 test call">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async (token) => setLinks(await createAdminTestCall({ data: { token, title, durationMinutes: duration, forceTurnRelay: forceRelay } })));
          }}
        >
          <label className="text-xs font-semibold">
            Title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} className="mt-1 block rounded-xl border border-border bg-background px-3 py-2 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            Duration
            <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="mt-1 block rounded-xl border border-border bg-background px-3 py-2 text-sm">
              {[5, 15, 30, 60, 90].map((m) => (
                <option key={m} value={m}>{m} min</option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 pb-2 text-xs font-semibold">
            <input type="checkbox" checked={forceRelay} onChange={(e) => setForceRelay(e.target.checked)} />
            Force Cloudflare TURN relay
          </label>
          <button type="submit" disabled={busy} className={primary}>Create test call</button>
        </form>
      </Card>

      {links && <LaunchPad key={links.mentorPath} links={links} />}

      <Card title="Test rooms">
        <button type="button" disabled={busy} className={button} onClick={() => void run((token) => cleanupExpiredTestCalls({ data: { token } }))}>
          Clean up ended and expired
        </button>
        {!rooms?.length ? (
          <p className="text-sm text-foreground/55">{rooms ? "No test rooms yet." : "Loading…"}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="text-[11px] uppercase tracking-wide text-foreground/45">
                  <th className="py-2">Room</th>
                  <th>Status</th>
                  <th>Mentor joined</th>
                  <th>Student joined</th>
                  <th>Signals</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rooms.map((r) => {
                  const open = r.status !== "ended" && r.expiresAt > Date.now();
                  return (
                    <tr key={r.id} className="border-t border-border">
                      <td className="py-2">
                        <span className="font-semibold">{r.title}</span>
                        <span className="block text-xs text-foreground/50">{when(r.createdAt)}{r.forceTurnRelay ? " · forced relay" : ""}</span>
                      </td>
                      <td>{open ? r.status : r.status === "ended" ? "ended" : "expired"}</td>
                      <td>{when(r.mentorJoinedAt)}</td>
                      <td>{when(r.studentJoinedAt)}</td>
                      <td className="tabular-nums">{r.signalCount}</td>
                      <td className="space-x-2 text-right">
                        {open && (
                          <>
                            <button type="button" className={button} onClick={() => setLinks({ mentorPath: r.mentorPath, studentPath: r.studentPath })}>Links</button>
                            <button type="button" className={button} disabled={busy} onClick={() => void run((token) => endAdminTestCall({ data: { token, roomId: r.id } }))}>End</button>
                          </>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
