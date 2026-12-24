import { ActionArt } from "./action-art";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  ClipboardList,
  Flag,
  GraduationCap,
  IndianRupee,
  LifeBuoy,
  Mail,
  PhoneCall,
  RefreshCw,
  ShoppingBag,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { getAdminAnalytics, getAdminWorkload } from "@/server-functions/admin";
import type { SalesDay } from "@/lib/admin-period";
import type { ModuleKey } from "@/lib/admin-sections";

type Metrics = Awaited<ReturnType<typeof getAdminAnalytics>>;
type Workload = Awaited<ReturnType<typeof getAdminWorkload>>;
type User = { getIdToken: () => Promise<string> };
const count = (n: number) => n.toLocaleString("en-IN");
const money = (n: number) => "₹" + n.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const timestamp = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const shortDate = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
  });

const queues: { key: keyof Workload & ModuleKey; label: string; icon: LucideIcon }[] = [
  { key: "tickets", label: "Student tickets", icon: LifeBuoy },
  { key: "reports", label: "Question reports", icon: Flag },
  { key: "applications", label: "Mentor applications", icon: GraduationCap },
  { key: "callbacks", label: "Callback requests", icon: PhoneCall },
  { key: "mentorTickets", label: "Mentor tickets", icon: UsersRound },
  { key: "promoterTickets", label: "Promoter tickets", icon: Mail },
];
const actions = [
  { key: "ncert", label: "Import NCERT", hint: "Subject JSON" },
  { key: "testCore", label: "Create mock test", hint: "Schedule a test" },
  { key: "questions", label: "Add questions", hint: "Type or import JSON" },
  { key: "bundles", label: "Create bundle", hint: "Package a test series" },
] as const;
function Metric({
  label,
  value,
  note,
  icon: Icon,
  to,
}: {
  label: string;
  value: string;
  note: string;
  icon: LucideIcon;
  to: ModuleKey;
}) {
  return (
    <Link to="/admin/dashboard" search={{ tab: to }} className="ed-stat">
      <span>
        <Icon size={16} />
        {label}
      </span>
      <strong>{value}</strong>
      <small>{note}</small>
    </Link>
  );
}

function Trend({ series }: { series: SalesDay[] }) {
  const [range, setRange] = useState(7);
  const [kind, setKind] = useState<"gross" | "purchases">("gross");
  const [selected, setSelected] = useState<string | null>(null);
  const rows = series.slice(-range);
  const current = rows.find((r) => r.date === selected) ?? rows[rows.length - 1];
  const format = kind === "gross" ? money : count;
  const max = Math.max(1, ...rows.map((row) => row[kind]));
  const total = rows.reduce((sum, row) => sum + row[kind], 0);
  if (!rows.length) return <p className="admin-panel p-6">Sales data is unavailable.</p>;
  const points = rows.map((r, i) => ({
    x: ((i + 0.5) * 600) / rows.length,
    y: 150 - (138 * r[kind]) / max,
  }));
  const line = points
    .map(({ x, y }, i) => {
      if (!i) return "M" + x + " " + y;
      const prev = points[i - 1],
        mid = (prev.x + x) / 2;
      return "C" + mid + " " + prev.y + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
  return (
    <section className="admin-panel ed-trend" aria-label="Sales trend">
      <div className="ed-row">
        <select
          aria-label="Chart metric"
          value={kind}
          onChange={(e) => setKind(e.target.value === "gross" ? "gross" : "purchases")}
          className="admin-heading bg-transparent"
        >
          <option value="gross">Gross revenue</option>
          <option value="purchases">Purchases</option>
        </select>
        <div className="ed-period" role="group" aria-label="Chart period">
          {[7, 30].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              onClick={() => {
                setRange(n);
                setSelected(null);
              }}
            >
              {n} days
            </button>
          ))}
        </div>
      </div>
      <div className="ed-total">
        <strong>{format(total)}</strong>
        <span>{total ? "Last " + range + " days" : "No activity in this period"}</span>
      </div>
      <div className="ed-chart">
        <div className="ed-scale" aria-hidden>
          <span>{format(max)}</span>
          <span>{format(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="ed-plot" role="group" aria-label="Daily values">
          <svg key={range + kind} aria-hidden viewBox="0 0 600 150" preserveAspectRatio="none">
            <defs>
              <linearGradient id="ed-area" x2="0" y2="1">
                <stop stopColor="#6170ff" stopOpacity=".24" />
                <stop offset="1" stopColor="#6667ff" stopOpacity=".015" />
              </linearGradient>
            </defs>
            {[12, 81, 150].map((y) => (
              <path key={y} d={"M0 " + y + "h600"} stroke="#e5e8f2" strokeDasharray="4 4" />
            ))}
            <path d={line + "V150H" + points[0].x + "Z"} fill="url(#ed-area)" />
            <path
              d={line}
              fill="none"
              stroke="#5360ed"
              strokeWidth="3"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          {rows.map((r, i) => (
            <button
              key={r.date}
              aria-label={shortDate(r.date) + " · " + format(r[kind])}
              onMouseEnter={() => setSelected(r.date)}
              onFocus={() => setSelected(r.date)}
              onClick={() => setSelected(r.date)}
              aria-pressed={current.date === r.date}
            >
              <i style={{ top: points[i].y / 1.5 + "%" }} />
              {(i === 0 || i === rows.length - 1 || i === Math.floor(rows.length / 2)) && (
                <span>{shortDate(r.date)}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="ed-row ed-readout">
        <span>
          {shortDate(current.date)} · <strong>{format(current[kind])}</strong>
        </span>
        <Link to="/admin/dashboard" search={{ tab: "revenue" }}>
          View ledger <ArrowRight size={15} />
        </Link>
      </div>
    </section>
  );
}

function Notice({ children, retry }: { children: ReactNode; retry: () => void }) {
  return (
    <div
      role="alert"
      className="admin-panel flex flex-wrap items-center justify-between gap-4 p-5 text-sm text-slate-700"
    >
      {children}
      <button className="admin-control" onClick={retry}>
        Try again
      </button>
    </div>
  );
}

export function OverviewModule({
  adminUser,
  warm,
}: {
  adminUser: User & { displayName?: string | null };
  warm: (key: ModuleKey) => void;
}) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      hourCycle: "h23",
      timeZone: "Asia/Kolkata",
    }).format(new Date()),
  );
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = adminUser.displayName?.trim().split(/\s+/)[0];
  const [showAll, setShowAll] = useState(false);
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [work, setWork] = useState<Workload | null>(null);
  const [metricsFailed, setMetricsFailed] = useState(false);
  const [workFailed, setWorkFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const refresh = () => setRevision((n) => n + 1);
  useEffect(() => {
    let stale = false;
    setLoading(true);
    setMetricsFailed(false);
    setWorkFailed(false);
    const token = adminUser.getIdToken();
    const summary = token
      .then((token) => getAdminAnalytics({ data: { token } }))
      .then((data) => {
        if (!stale) setMetrics(data);
      })
      .catch(() => {
        if (!stale) {
          setMetricsFailed(true);
        }
      });
    const inbox = token
      .then((token) => getAdminWorkload({ data: { token } }))
      .then((data) => {
        if (!stale) setWork(data);
      })
      .catch(() => {
        if (!stale) {
          setWorkFailed(true);
        }
      });
    Promise.all([summary, inbox]).then(() => {
      if (!stale) setLoading(false);
    });
    return () => {
      stale = true;
    };
  }, [adminUser, revision]);
  const pending =
    work && Object.values(work).every((n) => n !== null)
      ? Object.values(work).reduce<number>((sum, n) => sum + (n ?? 0), 0)
      : null;
  const shown = queues.filter(({ key }) => showAll || !work || workFailed || work[key] !== 0);
  return (
    <div className="admin-home">
      <div className="ed-row admin-intro">
        <div>
          <h1>
            {greeting}
            {name && (
              <>
                , <span>{name}</span>
              </>
            )}
            .
          </h1>
          <p role="status">
            {loading
              ? "Updating figures…"
              : metrics
                ? "Updated " + timestamp(metrics.asOf) + " IST"
                : "Some figures are unavailable"}
          </p>
        </div>
        <button aria-label="Refresh" className="admin-control" onClick={refresh} disabled={loading}>
          <RefreshCw size={15} className={loading ? "motion-safe:animate-spin" : ""} />
          <span>Refresh</span>
        </button>
      </div>
      <nav className="admin-actions" aria-label="Start a task">
        {actions.map(({ key, label, hint }) => (
          <Link
            key={key}
            to="/admin/dashboard"
            search={{ tab: key }}
            data-action={key}
            onPointerEnter={() => warm(key)}
            onFocus={() => warm(key)}
          >
            <ActionArt kind={key} />
            <ArrowUpRight size={17} />
            <strong>{label}</strong>
            <small>{hint}</small>
          </Link>
        ))}
      </nav>
      {(metricsFailed || workFailed || (!loading && work && pending === null)) && (
        <Notice retry={refresh}>
          {metricsFailed ? "Couldn’t update sales and activity. " : ""}
          {workFailed || (!loading && work && pending === null)
            ? "Some queue counts are unavailable. "
            : ""}
          {(metricsFailed && metrics) || (workFailed && work)
            ? "Showing the last available figures."
            : ""}
        </Notice>
      )}
      <div className="ed-featured">
        <section className="admin-panel ed-queue">
          <div className="ed-row">
            <h2 className="admin-heading">
              Review queue{" "}
              {pending !== null && !workFailed && (
                <span>{pending ? count(pending) : "All clear"}</span>
              )}
            </h2>
            {work && !workFailed && queues.some((q) => work[q.key] === 0) && (
              <button onClick={() => setShowAll(!showAll)}>
                {showAll ? "Open only" : "Show all"}
              </button>
            )}
          </div>
          {!shown.length && (
            <p className="py-8 text-sm text-slate-500">You’ve cleared all six queues.</p>
          )}
          {shown.map(({ key, label, icon: Icon }) => (
            <Link
              key={key}
              to="/admin/dashboard"
              search={{ tab: key }}
              onPointerEnter={() => warm(key)}
              onFocus={() => warm(key)}
            >
              <span data-queue={key}>
                <Icon size={17} />
              </span>
              {label}
              <b>{work?.[key] == null ? "—" : count(work[key])}</b>
              <ChevronRight size={15} />
            </Link>
          ))}
        </section>
        {metrics ? (
          <Trend series={metrics.series} />
        ) : metricsFailed ? (
          <Link
            className="admin-panel grid place-items-center p-6 text-sm font-semibold text-blue-700"
            to="/admin/dashboard"
            search={{ tab: "revenue" }}
          >
            Open sales ledger
          </Link>
        ) : (
          <div className="ed-skeleton min-h-72" role="status" aria-label="Loading sales" />
        )}
      </div>
      {metrics && (
        <div className="ed-stats admin-panel">
          <Metric
            label="Students"
            value={count(metrics.totalStudents)}
            note="Registered profiles"
            to="students"
            icon={Users}
          />
          <Metric
            label="Total revenue"
            value={money(metrics.totalRevenue)}
            note={money(metrics.monthlyRevenue) + " this month"}
            to="revenue"
            icon={IndianRupee}
          />
          <Metric
            label="Purchases"
            value={count(metrics.totalPurchases)}
            note="Includes free claims"
            to="revenue"
            icon={ShoppingBag}
          />
          <Metric
            label="Mock attempts"
            value={count(metrics.mockTestsTaken)}
            note={count(metrics.demoTestsTaken) + " separate demos"}
            to="analytics"
            icon={ClipboardList}
          />
        </div>
      )}
      <section className="admin-panel p-4 sm:p-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="admin-heading">Latest purchases</h2>
          <Link
            to="/admin/dashboard"
            search={{ tab: "revenue" }}
            className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-blue-700"
          >
            View all <ArrowRight size={14} />
          </Link>
        </div>
        {!metrics ? (
          <p className="py-4 text-sm text-slate-500">
            {metricsFailed ? "Purchases unavailable." : "Loading purchases…"}
          </p>
        ) : !metrics.recentPurchases.length ? (
          <p className="py-6 text-sm text-slate-500">No purchases yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {metrics.recentPurchases.map((row) => (
              <li key={row.id} className="flex items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{row.studentName}</p>
                  <p className="truncate text-xs text-slate-500">{row.itemTitle}</p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{money(row.amount)}</p>
                  <p className="text-xs text-slate-500">
                    {row.purchasedAt && timestamp(row.purchasedAt)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
