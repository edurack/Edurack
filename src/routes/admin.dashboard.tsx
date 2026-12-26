import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { AlertDialog, AlertDialogContent, AlertDialogTitle, AlertDialogDescription, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { CatchBoundary, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Activity, lazy, Suspense, type ComponentType, useEffect, useMemo, useState, useRef, type FormEvent } from "react";
import { listAllMentorTickets, respondToMentorTicket } from "@/server-functions/admin";
import { IconLoader2 as Loader2, IconShieldCheck as ShieldCheck, IconTrash as Trash2, IconSchool as GraduationCap, IconUsersGroup as Users2, IconCurrencyRupee as IndianRupee, IconX as X, IconSearch as Search, IconAlertCircle as AlertCircle, IconLifebuoy as LifeBuoy, IconSend as Send, IconArrowUpRight as ArrowUpRight, IconArrowLeft as ArrowLeft, IconShoppingBag as ShoppingBag, IconCircleCheck as CheckCircle2, IconStack2 as Layers3, IconMail as Mail, IconPhone as Phone, IconMapPin as MapPin, IconStar as Star, IconFileText as FileText, IconCopy as Copy, IconBrandYoutube as Youtube, IconBrandInstagram as Instagram, IconBrandLinkedin as Linkedin, IconBrandX as Twitter, IconSend as SendIcon, IconBuilding as Building2, IconCalendar as Calendar, IconRosetteDiscountCheck as BadgeCheck } from "@tabler/icons-react";
import { Download, ClipboardCheck, Smartphone, MonitorOff, ListChecks, RefreshCw, Inbox, MessageSquareText, UserPlus, ThumbsUp, ThumbsDown, Link2, PhoneCall, Flame, History } from "lucide-react";
import { useAdminClaim } from "@/lib/use-admin-claim";
import { getTeamOverview } from "@/server-functions/team";
import { StudentPracticeActivity } from "@/components/admin/student-practice-activity";
import { adminSignOutUser } from "@/lib/admin-auth-client";
import { installAdminFetchGuard } from "@/lib/admin-fetch-guard";
import { AdminWorkspace } from "@/components/admin/workspace";
import { OverviewModule } from "@/components/admin/overview";
import { isModuleKey, toolFor, readAdminSearch, type ModuleKey } from "@/lib/admin-sections";
import workspaceCss from "@/components/admin/workspace.css?url";
import {
  listAllPurchasesAdmin,
  listStudents,
  updateApplicationVerification,
  getAdminStudentFullProfile,
  adminListDevicesForUser,
  listAllTicketsAdmin,
  updateTicketStatus,
  replyToTicket,
  listCreatorApplications,
  adminTerminateDeviceSession,
  approveCreatorApplication,
  rejectCreatorApplication,
  reopenCreatorApplication,
  listBundlesForDeletion,
  listTestCoresForDeletion,
  deleteBundle,
  deleteTestCore,
  createMentor,
  updateMentorProfile,
  createMentorshipBatch,

} from "@/server-functions/admin";
import {
  listAllPromoterTicketsAdmin,
  respondToPromoterTicket,
} from "@/server-functions/promoter-admin"; // ← new import line
import {
  listCallbackRequestsAdmin,
  markCallbackRequestContacted,
} from "@/server-functions/callback-requests"; // ← new import line
import { updateMentorLockedInfo } from "@/server-functions/mentor-auth";
import { getMentorOnboardingDetails, markMentorProfileCreated, markMentorshipBatchLinked } from "@/server-functions/mentor-onboarding";
import { EXAM_KEYS, EXAM_LABELS as EXAM_LABEL_MAP, type Track, type ExamKey } from "@/lib/admin-types";
import { useForceLightTheme } from "@/lib/use-force-light-theme";


// Warm the module code only. Opening a screen still controls all data requests.
function onDemand<T extends ComponentType<any>>(load: () => Promise<{default:T}>) {
  return Object.assign(lazy(load), { warm: () => { void load().catch(() => {}); } });
}

// Editors and specialist tools are fetched only when opened.
const PromoterHubModule = onDemand(() => import("@/components/promoter-hub-module").then(m => ({ default: m.PromoterHubModule })));
const BlogHubModule = onDemand(() => import("@/components/admin/blog-hub-module").then(m => ({ default: m.BlogHubModule })));
const ProModule = onDemand(() => import("@/components/admin/pro-module").then(m => ({ default: m.ProModule })));
const ProductAnalyticsModule = onDemand(() => import("@/components/admin/product-analytics-module").then(m => ({ default: m.ProductAnalyticsModule })));
const ResourcesModule = onDemand(() => import("@/components/admin/resources-module").then(m => ({ default: m.ResourcesModule })));
const JeeResourcesModule = onDemand(() => import("@/components/admin/jee-resources-module").then(m => ({ default: m.JeeResourcesModule })));
const QuestionReportsModule = onDemand(() => import("@/components/admin/question-reports-module").then(m => ({ default: m.QuestionReportsModule })));
const OutreachModule = onDemand(() => import("@/components/admin/outreach-module").then(m => ({ default: m.OutreachModule })));
const TeamModule = onDemand(() => import("@/components/admin/team-module").then(m => ({ default: m.TeamModule })));
const GrowthHubModule = onDemand(() => import("@/components/admin/growth-hub-module").then(m => ({ default: m.GrowthHubModule })));
const GrowthOpsModule = onDemand(() => import("@/components/admin/growth-ops-module").then(m => ({ default: m.GrowthOpsModule })));
const LeaderboardModule = onDemand(() => import("@/components/admin/leaderboard-module").then(m => ({ default: m.LeaderboardModule })));
const NcertLineByLineModule = onDemand(() => import("@/components/admin/ncert-line-by-line-module").then(m => ({ default: m.NcertLineByLineModule })));
const NeetAnalyticsModule = onDemand(() => import("@/components/admin/neet-analytics-module").then(m => ({ default: m.NeetAnalyticsModule })));
const BundleCreationModule = onDemand(() => import("@/components/bundle-modules").then(m => ({ default: m.BundleCreationModule })));
const BundleManagementModule = onDemand(() => import("@/components/bundle-modules").then(m => ({ default: m.BundleManagementModule })));
const TestCoreModule = onDemand(() => import("@/components/test-core-module").then(m => ({ default: m.TestCoreModule })));
const QuestionIngestionModule = onDemand(() => import("@/components/question-ingestion-module").then(m => ({ default: m.QuestionIngestionModule })));
const BundleInspectorModule = onDemand(() => import("@/components/bundle-inspector-module").then(m => ({ default: m.BundleInspectorModule })));
const MentorHubModule = onDemand(() => import("@/components/mentor-hub-module").then(m => ({ default: m.MentorHubModule })));
const SellTestsAdminModule = onDemand(() => import("@/components/sell-tests-admin-module").then(m => ({ default: m.SellTestsAdminModule })));
const InternHubModule = onDemand(() => import("@/components/admin/intern-hub-module").then(m => ({ default: m.InternHubModule })));
const InternTrialModule = onDemand(() => import("@/components/admin/intern-trial-module").then(m => ({ default: m.InternTrialModule })));
const VideoCallLabModule = onDemand(() => import("@/components/admin/video-call-lab-module").then(m => ({ default: m.VideoCallLabModule })));

const deferred: Partial<Record<ModuleKey,{warm:()=>void}>> = {
  ncert: NcertLineByLineModule,
  bundles: BundleCreationModule,
  bundleManage: BundleManagementModule,
  testCore: TestCoreModule,
  questions: QuestionIngestionModule,
  neetAnalytics: NeetAnalyticsModule,
  inspector: BundleInspectorModule,
  sellTests: SellTestsAdminModule,
  pro: ProModule,
  outreach: OutreachModule,
  growth: GrowthHubModule,
  growthOps: GrowthOpsModule,
  analytics: ProductAnalyticsModule,
  leaderboard: LeaderboardModule,
  team: TeamModule,
  mentors: MentorHubModule,
  promoters: PromoterHubModule,
  blogs: BlogHubModule,
  resources: ResourcesModule,
  jeeResources: JeeResourcesModule,
  reports: QuestionReportsModule,
  interns: InternHubModule,
  internTrials: InternTrialModule,
  videoTest: VideoCallLabModule,
  ncertAccess: NcertLineByLineModule,
  ncertManage: NcertLineByLineModule,
  ncertChapter: NcertLineByLineModule,
};
function warmTool(key:ModuleKey) {
  const connection = (navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  if (connection?.saveData || connection?.effectiveType?.includes("2g")) return;
  deferred[key]?.warm();
}

export const Route = createFileRoute("/admin/dashboard")({
  head: () => ({
    links: [{ rel: "stylesheet", href: workspaceCss }],
    meta: [
      { title: "Admin dashboard · Edurack" },
      { name: "robots", content: "noindex" },
    ],
  }),
  validateSearch: readAdminSearch,
  component: AdminDashboardPage,
});

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
});

// Maps the exam keys stored on mentor applications (and, once catalog.ts
// is updated, bundles/batches) to their display labels.
const EXAM_LABELS: Record<string, string> = {
  neet: "NEET",
  jee: "JEE",
  cuet: "CUET",
  ipmat: "IPMAT",
};

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function formatDateTime(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

function AdminDashboardPage() {
  // Admin is light-only: pin the page to the light theme for as long as this
  // page is mounted, even if the visitor's saved/OS theme is dark.
  useForceLightTheme();
  const { adminUser, isAdmin, loading } = useAdminClaim();
  const navigate = useNavigate();
  const { tab, ticketId, bundleId, testId } = Route.useSearch();
  const activeModule: ModuleKey = tab ?? "overview";

  // De-dupe, briefly cache and quietly retry admin data calls.
  useEffect(() => installAdminFetchGuard(), []);

  useEffect(() => {
    if (loading) return;
    if (!adminUser || !isAdmin) {
      navigate({ to: "/admin/auth" });
    }
  }, [loading, adminUser, isAdmin, navigate]);

  // Creates/refreshes this person's team profile the moment they land on the dashboard.
  useEffect(() => {
    if (!adminUser || !isAdmin) return;
    // Deferred so it never competes with the first screen's data.
    const t = setTimeout(() => {
      adminUser.getIdToken().then((token) => getTeamOverview({ data: { token } })).catch(() => {});
    }, 2500);
    return () => clearTimeout(t);
  }, [adminUser, isAdmin]);

  function setActiveModule(key: ModuleKey) {
    navigate({ to: "/admin/dashboard", search: { tab: key } });
  }

  async function handleSignOut() {
    try {
      await adminSignOutUser();
    } catch (err) {
      console.error("Sign out failed:", err);
    } finally {
      navigate({ to: "/admin/auth" });
    }
  }

  if (loading || !adminUser || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-foreground/40" />
      </div>
    );
  }

  return (
    <AdminWorkspace key={adminUser.uid} uid={adminUser.uid} name={adminUser.displayName ?? undefined} warm={warmTool} active={activeModule} email={adminUser.email ?? undefined} signOut={handleSignOut} select={setActiveModule}>
      <CatchBoundary getResetKey={() => activeModule} errorComponent={() => (
        <div className="admin-panel p-5" role="alert">
          <h1 className="font-semibold">This tool couldn’t open</h1>
          <p className="my-3 text-sm text-slate-600">Reload this page or choose another tool from the menu.</p>
          <button className="admin-control" onClick={() => window.location.reload()}>Reload page</button>
        </div>
      )}>
      <Activity mode={activeModule === "overview" ? "visible" : "hidden"}>
        <OverviewModule adminUser={adminUser} warm={warmTool} />
      </Activity>
      <Suspense key={[activeModule.startsWith("ncert") ? "ncert" : activeModule,bundleId,testId].join("/")} fallback={<div role="status" className="space-y-5">
        <h1>Opening {toolFor(activeModule).label}…</h1>
        <div className="ed-skeleton h-28" /><div className="ed-skeleton h-48" />
      </div>}>
        <ModuleRouter activeModule={activeModule} adminUser={adminUser} ticketId={ticketId} bundleId={bundleId} testId={testId}
          onNavigate={key => { if (isModuleKey(key)) setActiveModule(key); }} />
      </Suspense>
      </CatchBoundary>
    </AdminWorkspace>
  );
}

function ModuleRouter({
  activeModule,
  adminUser,
  ticketId, bundleId, testId,
  onNavigate,
}: {
  activeModule: ModuleKey;
  adminUser: { getIdToken: () => Promise<string> };
  ticketId?: string; bundleId?: string; testId?: string;
  onNavigate?: (tab: string) => void;
}) {
  switch (activeModule) {
    case "overview":
      return null; // Activity preserves chart choices and data between visits.
    case "revenue":
      return <RevenueModule adminUser={adminUser} />;
    case "ncert":
    case "ncertChapter":
    case "ncertManage":
    case "ncertAccess":
      return <NcertLineByLineModule mode={activeModule} adminUser={adminUser} />;
    case "bundles":
      return <BundleCreationModule adminUser={adminUser} />;
    case "bundleManage":
      return <BundleManagementModule adminUser={adminUser} />;
    case "testCore":
      return <TestCoreModule adminUser={adminUser} initialBundle={bundleId} />;
    case "questions":
      return <QuestionIngestionModule adminUser={adminUser} initialBundle={bundleId} initialTest={testId} />;
    case "neetAnalytics":
      return <NeetAnalyticsModule adminUser={adminUser} />;
    case "inspector":
      return <BundleInspectorModule adminUser={adminUser} />;
    case "sellTests":
      return <SellTestsAdminModule adminUser={adminUser} />;
    case "pro":
      return <ProModule adminUser={adminUser} />;
    case "students":
      return <StudentsModule adminUser={adminUser} />;
    case "outreach":
      return <OutreachModule adminUser={adminUser} />;
    case "growth":
      return <GrowthHubModule adminUser={adminUser} onNavigate={onNavigate} />;
    case "growthOps":
      return <GrowthOpsModule adminUser={adminUser} />;
    case "analytics":
      return <ProductAnalyticsModule adminUser={adminUser} />;
    case "leaderboard":
      return <LeaderboardModule adminUser={adminUser} />;
    case "team":
      return <TeamModule adminUser={adminUser} />;
    case "applications":
      return <ApplicationsModule adminUser={adminUser} />;
    case "mentors":
      return <MentorHubModule adminUser={adminUser} />;
    case "videoTest":
      return <VideoCallLabModule adminUser={adminUser} />;
    case "promoters":
      return <PromoterHubModule adminUser={adminUser} />;
    case "blogs":
      return <BlogHubModule adminUser={adminUser} />;
    case "resources":
      return <ResourcesModule adminUser={adminUser} />;
    case "jeeResources":
      return <JeeResourcesModule adminUser={adminUser} />;
    case "reports":
      return <QuestionReportsModule adminUser={adminUser} />;
    case "interns":
      return <InternHubModule adminUser={adminUser} />;
    case "internTrials":
      return <InternTrialModule adminUser={adminUser} />;
    case "tickets":
      return <StudentTicketsPanel adminUser={adminUser} initialTicketId={ticketId} />;
    case "mentorTickets":
      return <MentorTicketsPanel adminUser={adminUser} />;
    case "promoterTickets":
      return <PromoterTicketsPanel adminUser={adminUser} />;
    case "callbacks":
      return <CallbackRequestsPanel adminUser={adminUser} />;
    case "dangerZone":
      return <DangerZoneModule adminUser={adminUser} />;
    default: {
      const missing: never = activeModule;
      throw new Error("Unknown admin tool " + missing);
    }
  }
}

function ModuleHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-6">
      <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">{title}</h1>
      <p className="mt-1 text-sm text-foreground/60">{subtitle}</p>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-8 text-center">
      <div className="clay-inset grid h-12 w-12 place-items-center rounded-2xl">
        <AlertCircle className="h-5 w-5 text-foreground/40" />
      </div>
      <p className="max-w-sm text-sm text-foreground/60">{message}</p>
      <button
        onClick={onRetry}
        className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200"
      >
        <RefreshCw className="h-3.5 w-3.5" />
        Try again
      </button>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-8 text-center">
      <div className="clay-inset grid h-12 w-12 place-items-center rounded-2xl">
        <Inbox className="h-5 w-5 text-foreground/30" />
      </div>
      <p className="text-sm text-foreground/60">{message}</p>
    </div>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all duration-200 ${
        active ? "clay-btn text-white" : "clay-chip text-foreground/70 hover:bg-foreground/5"
      }`}
    >
      {children}
    </button>
  );
}

// ─── Sales ledger ────────────────────────────────────────────────────────────
type PurchaseLedgerRow = {
  id: string;
  uid: string;
  studentName: string;
  studentEmail: string | null;
  studentMobile: string | null;
  itemType: "bundle" | "mentorship" | "mentorTest";
  itemId: string;
  itemTitle: string;
  amount: number;
  razorpayPaymentId: string | null;
  purchasedAt: string | null;
  mentorId: string | null;
  mentorName: string | null;
  platformAmount: number;
  mentorNetAmount: number;
  promotionPercent: number | null;
};

type TopRevenueItem = {
  itemId: string;
  itemType: "bundle" | "mentorship" | "mentorTest";
  title: string;
  mentorName: string | null;
  revenue: number;
  purchaseCount: number;
  platformAmount: number;
  mentorNetAmount: number;
  promotionPercent: number | null;
};

const RECENT_PAGE_SIZE = 8;

function purchaseMatchesQuery(row: PurchaseLedgerRow, query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    row.studentName,
    row.studentEmail ?? "",
    row.studentMobile ?? "",
    row.itemTitle,
    row.itemType,
    row.mentorName ?? "",
    row.razorpayPaymentId ?? "",
    String(row.amount),
    formatDate(row.purchasedAt),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function csvCell(value: string | number) {
  const raw = String(value);
  const str = typeof value === "string" && /^\s*[=+@-]/.test(raw) ? "'" + raw : raw;
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function RevenueModule({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [kind, setKind] = useState<"all" | PurchaseLedgerRow["itemType"]>("all");
  const [ledger, setLedger] = useState<PurchaseLedgerRow[] | null>(null);
  const [ledgerStatus, setLedgerStatus] = useState<"loading" | "ready" | "error">("loading");

  const [recentQuery, setRecentQuery] = useState("");
  const [recentVisible, setRecentVisible] = useState(RECENT_PAGE_SIZE);
  const [selectedPurchase, setSelectedPurchase] = useState<PurchaseLedgerRow | null>(null);

  async function loadLedger() {
    setLedgerStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { rows } = await listAllPurchasesAdmin({ data: { token } });
      setLedger(rows as PurchaseLedgerRow[]);
      setLedgerStatus("ready");
    } catch {
      setLedgerStatus("error");
    }
  }

  useEffect(() => {
    loadLedger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredRecent = useMemo(() => {
    if (!ledger) return [];
    return ledger.filter((r) => (kind === "all" || r.itemType === kind) && purchaseMatchesQuery(r, recentQuery));
  }, [ledger, recentQuery, kind]);

  const visibleRecent = filteredRecent.slice(0, recentVisible);

  const topRevenueItems: TopRevenueItem[] = useMemo(() => {
    const byItem = new Map<string, TopRevenueItem>();
    for (const r of filteredRecent) {
      const key = `${r.itemType}:${r.itemId}`;
      const entry = byItem.get(key) ?? {
        itemId: r.itemId,
        itemType: r.itemType,
        title: r.itemTitle,
        mentorName: r.mentorName,
        revenue: 0,
        purchaseCount: 0,
        platformAmount: 0,
        mentorNetAmount: 0,
        promotionPercent: r.promotionPercent,
      };
      entry.revenue += r.amount;
      entry.purchaseCount += 1;
      entry.platformAmount += r.platformAmount;
      entry.mentorNetAmount += r.mentorNetAmount;
      byItem.set(key, entry);
    }
    return Array.from(byItem.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);
  }, [filteredRecent]);

  function handleDownloadRevenueCsv() {
    if (filteredRecent.length === 0) return;

    const lines: string[] = [];
    lines.push(
      ["Date", "Student", "Item", "Type", "Amount", "Edurack Earned", "Mentor", "Mentor Net Earned", "Promotion Boost % (configured)", "Payment ID"]
        .map(csvCell)
        .join(","),
    );
    for (const r of filteredRecent) {
      lines.push(
        [
          formatDate(r.purchasedAt),
          r.studentName,
          r.itemTitle,
          r.itemType,
          r.amount,
          r.platformAmount,
          r.mentorName ?? "—",
          r.mentorNetAmount,
          r.promotionPercent != null ? `${r.promotionPercent}%` : "—",
          r.razorpayPaymentId ?? "—",
        ]
          .map(csvCell)
          .join(","),
      );
    }

    const totalPlatform = filteredRecent.reduce((sum, r) => sum + r.platformAmount, 0);
    const totalGross = filteredRecent.reduce((sum, r) => sum + r.amount, 0);
    const netByMentor = new Map<string, number>();
    for (const r of filteredRecent) {
      if (!r.mentorName) continue;
      netByMentor.set(r.mentorName, (netByMentor.get(r.mentorName) ?? 0) + r.mentorNetAmount);
    }

    lines.push("");
    lines.push(["SUMMARY"].map(csvCell).join(","));
    lines.push(["Total revenue (gross)", totalGross].map(csvCell).join(","));
    lines.push(["Total Edurack earned (platform commission)", totalPlatform].map(csvCell).join(","));
    lines.push("");
    lines.push(["Net earned by mentor"].map(csvCell).join(","));
    for (const [name, net] of netByMentor.entries()) {
      lines.push([name, net].map(csvCell).join(","));
    }
    lines.push("");
    lines.push(
      [
        "Note: \"Promotion Boost %\" is the configured promoter incentive rate on that mentorship batch. Purchase records do not currently store which promoter (if any) referred a specific sale, so actual promotion spend per transaction cannot be calculated from this export.",
      ]
        .map(csvCell)
        .join(","),
    );

    downloadCsv(`edurack-revenue-${new Date().toISOString().slice(0, 10)}.csv`, lines.join("\n"));
  }

  const summary = filteredRecent.reduce((totals, row) => ({
    gross: totals.gross + row.amount,
    platform: totals.platform + row.platformAmount,
    mentors: totals.mentors + row.mentorNetAmount,
  }), { gross: 0, platform: 0, mentors: 0 });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-bold">Revenue</h1>
          <p className="mt-1 text-sm text-slate-600">Purchases include free claims. Totals and exports follow your filters.</p>
        </div>
        <button type="button" className="admin-control" onClick={handleDownloadRevenueCsv}
          disabled={ledgerStatus !== "ready" || !filteredRecent.length}>
          <Download size={16} />Export CSV ({filteredRecent.length})
        </button>
      </div>
      <div className="mb-5 flex flex-col gap-3 sm:flex-row">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input type="search" aria-label="Search purchases" value={recentQuery}
            onChange={e => { setRecentQuery(e.target.value); setRecentVisible(RECENT_PAGE_SIZE); }}
            placeholder="Student, item, mentor or payment ID" className="clay-inset h-11 w-full pl-10 pr-3 text-sm" />
        </div>
        <select aria-label="Purchase type" className="clay-inset h-11 px-3 text-sm" value={kind}
          onChange={e => { setKind(e.target.value as typeof kind); setRecentVisible(RECENT_PAGE_SIZE); }}>
          <option value="all">All products</option>
          <option value="bundle">Test bundles</option>
          <option value="mentorship">Mentorships</option>
          <option value="mentorTest">Mentor tests</option>
        </select>
        {(kind !== "all" || recentQuery) && <button className="admin-control" onClick={() => {
          setKind("all"); setRecentQuery(""); setRecentVisible(RECENT_PAGE_SIZE);
        }}>Reset</button>}
      </div>
      {ledgerStatus === "ready" && <div className="grid gap-3 sm:grid-cols-3">
        {([["Gross revenue", summary.gross], ["Edurack share", summary.platform], ["Mentor share", summary.mentors]] as const).map(([name, amount]) =>
          <section key={name} className="admin-panel flex flex-wrap items-center justify-between gap-2 p-4 sm:block">
            <h2 className="text-sm font-medium text-slate-600">{name}</h2>
            <p className="text-xl font-bold tracking-tight sm:mt-2">{currency.format(amount)}</p>
          </section>)}
      </div>}
      <div className="mt-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        {/* Recent purchases feed — searchable, paginated, click for full detail */}
        <div className="clay p-5 sm:p-6">
          <h2 className="admin-heading mb-3" aria-live="polite">Purchases {ledgerStatus === "ready" && `(${filteredRecent.length})`}</h2>
          {ledgerStatus === "loading" ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="clay-inset h-14 animate-pulse rounded-2xl bg-foreground/5" />
              ))}
            </div>
          ) : ledgerStatus === "error" ? (
            <ErrorState message="Couldn't load purchases." onRetry={loadLedger} />
          ) : filteredRecent.length === 0 ? (
            <EmptyState message={(recentQuery || kind !== "all") ? "No purchases match these filters." : "No purchases yet."} />
          ) : (
            <>
              <ul className="space-y-2">
                {visibleRecent.map((p) => (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedPurchase(p)}
                      className="clay-inset flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors duration-200 hover:bg-foreground/5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{p.studentName}</p>
                        <p className="truncate text-xs text-foreground/50">
                          {p.itemTitle} · {formatDate(p.purchasedAt)}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full px-2.5 py-1 text-xs font-bold text-foreground/80">
                        {currency.format(p.amount)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              {recentVisible < filteredRecent.length && (
                <button
                  onClick={() => setRecentVisible((v) => v + RECENT_PAGE_SIZE)}
                  className="clay-btn-ghost mt-3 w-full rounded-full px-4 py-2 text-xs font-semibold"
                >
                  Show more ({filteredRecent.length - recentVisible} more)
                </button>
              )}
            </>
          )}
        </div>

        {/* Top revenue items — bundles (100% platform) vs mentorship batches (split) */}
        <div className="clay p-5 sm:p-6">
          <h2 className="admin-heading mb-3">Top items by revenue</h2>
          {ledgerStatus === "loading" ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="clay-inset h-20 animate-pulse rounded-2xl bg-foreground/5" />
              ))}
            </div>
          ) : ledgerStatus === "error" ? (
            <p className="text-sm text-slate-600">Rankings unavailable until purchases load.</p>
          ) : topRevenueItems.length === 0 ? (
            <EmptyState message="No sales to show." />
          ) : (
            <ul className="space-y-2">
              {topRevenueItems.map((b) => {
                const platformPct = b.revenue > 0 ? Math.round((b.platformAmount / b.revenue) * 100) : 0;
                return (
                  <li key={`${b.itemType}:${b.itemId}`} className="clay-inset px-4 py-3">
                    <div className="mb-1 flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-foreground">{b.title}</p>
                      <span className="shrink-0 text-sm font-bold text-[var(--sky-deep)]">
                        {currency.format(b.revenue)}
                      </span>
                    </div>
                    <p className="text-xs text-foreground/50">
                      {b.purchaseCount} purchase{b.purchaseCount !== 1 ? "s" : ""}
                      {b.itemType === "bundle" ? " · Test bundle" : " · " + (b.mentorName || "Unassigned mentor")}
                      {b.promotionPercent != null ? ` · Promo boost: ${b.promotionPercent}% (configured)` : ""}
                    </p>
                    <div className="clay-inset mt-2 flex h-2 overflow-hidden rounded-full">
                      <div className="h-full bg-[var(--sky-deep)]" style={{ width: `${platformPct}%` }} />
                      <div className="h-full bg-[var(--mint-soft)]" style={{ width: `${100 - platformPct}%` }} />
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-foreground/50">
                      <span>Edurack: {currency.format(b.platformAmount)} ({platformPct}%)</span>
                      {b.itemType !== "bundle" && (
                        <span>Mentor: {currency.format(b.mentorNetAmount)} ({100 - platformPct}%)</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {selectedPurchase && (
        <PurchaseDetailDrawer purchase={selectedPurchase} onClose={() => setSelectedPurchase(null)} />
      )}
    </div>
  );
}

function PurchaseDetailDrawer({ purchase, onClose }: { purchase: PurchaseLedgerRow; onClose: () => void }) {
  return (
    <Sheet open onOpenChange={open => { if (!open) onClose(); }}>
      <SheetContent aria-describedby={undefined} className="w-full max-w-md overflow-y-auto bg-white p-5 [overflow-wrap:anywhere] sm:p-6">
        <SheetTitle className="mb-5">Purchase details</SheetTitle>
        <div className="space-y-4">
          <div className="clay-inset p-4">
            <p className="font-display text-lg font-bold text-foreground">{purchase.itemTitle}</p>
            <p className="mt-1 text-xs uppercase tracking-wide text-foreground/40">
              {purchase.itemType === "bundle" ? "Test series bundle" : purchase.itemType === "mentorTest" ? "Mentor test" : "Mentorship batch"}
            </p>
            <p className="mt-3 text-2xl font-bold text-foreground">{currency.format(purchase.amount)}</p>
            <p className="text-xs text-foreground/50">{formatDateTime(purchase.purchasedAt)}</p>
          </div>

          <DrawerSection icon={Users2} title="Student">
            <ul className="clay-inset space-y-1.5 px-3.5 py-3 text-foreground/70">
              <li>
                Name: <strong className="text-foreground">{purchase.studentName}</strong>
              </li>
              <li>
                Email: <strong className="text-foreground">{purchase.studentEmail ?? "—"}</strong>
              </li>
              <li>
                Mobile: <strong className="text-foreground">{purchase.studentMobile ?? "—"}</strong>
              </li>
              <li>
                UID: <span className="font-mono text-xs">{purchase.uid}</span>
              </li>
            </ul>
          </DrawerSection>

          <DrawerSection icon={IndianRupee} title="Revenue split">
            <ul className="clay-inset space-y-1.5 px-3.5 py-3 text-foreground/70">
              <li>
                Edurack earned: <strong className="text-foreground">{currency.format(purchase.platformAmount)}</strong>
              </li>
              {purchase.itemType !== "bundle" && (
                <>
                  <li>
                    Mentor: <strong className="text-foreground">{purchase.mentorName ?? "Unassigned"}</strong>
                  </li>
                  <li>
                    Mentor net earned: <strong className="text-foreground">{currency.format(purchase.mentorNetAmount)}</strong>
                  </li>
                  {purchase.itemType === "mentorship" && <li>
                    Promotion boost rate:{" "}
                    <strong className="text-foreground">
                      {purchase.promotionPercent != null ? `${purchase.promotionPercent}% (configured on batch)` : "—"}
                    </strong>
                  </li>}
                </>
              )}
            </ul>
          </DrawerSection>

          <DrawerSection icon={FileText} title="Payment">
            <ul className="clay-inset space-y-1.5 px-3.5 py-3 text-foreground/70">
              <li>
                Payment ID: <span className="font-mono text-xs">{purchase.razorpayPaymentId ?? "—"}</span>
              </li>
              <li>
                Purchase ID: <span className="font-mono text-xs">{purchase.id}</span>
              </li>
              <li>
                Item ID: <span className="font-mono text-xs">{purchase.itemId}</span>
              </li>
            </ul>
          </DrawerSection>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ─── Module: Student Directory (with 360° profile drawer) ──────────────────
type StudentRow = {
  createdAt: string | null;
  uid: string;
  fullName: string;
  email: string | null;
  track: string;
  targetExam: string;
  deviceCount: number;
};

type StudentFullProfile = {
  profile: {
    uid: string;
    fullName: string;
    email: string | null;
    mobile: string;
    city: string;
    currentClass: string;
    board: string;
    targetExam: string;
    track: string;
    joinedAt: string | null;
  };
  purchases: {
    itemType: "bundle" | "mentorship" | "mentorTest" | "mentorSession";
    itemId: string;
    title: string;
    amount: number;
    razorpayPaymentId: string | null;
    purchasedAt: string | null;
  }[];
  batchPerformance: {
    bundleId: string;
    bundleTitle: string;
    testsAttempted: number;
    totalAttempts: number;
    averagePercent: number;
    bestPercent: number;
  }[];
  /** Every individual attempt, newest first — which test, when, what score. */
  testHistory: {
    attemptId: string;
    testId: string;
    testName: string;
    bundleId: string | null;
    bundleTitle: string | null;
    attemptNumber: number;
    score: number;
    totalMarks: number;
    percent: number;
    correctCount: number;
    incorrectCount: number;
    unansweredCount: number;
    timeTakenMinutes: number | null;
    submittedAt: string | null;
  }[];
  /** PYQ practice engagement — streak, notebook, drills. */
  practice: {
    streak: { current: number; longest: number; lastDay: string | null };
    questionsAttempted: number;
    questionsCorrect: number;
    bookmarked: number;
    mastered: number;
    dueForRevision: number;
    drillsTaken: number;
    drillsInProgress: number;
  };
  /** Booked 1:1 mentor sessions (Supabase-backed, separate from mentorship batches). */
  mentorSessions: {
    bookingId: string;
    title: string;
    durationMinutes: number | null;
    sessionDate: string | null;
    startTime: string | null;
    status: string;
  }[];
  devices: { deviceId: string; deviceLabel: string; ip: string; lastSeenAt: string | null }[];
  tickets: {
    id: string;
    subject: string;
    message: string;
    status: string;
    itemType: "platform" | "bundle" | "mentorship";
    createdAt: string | null;
  }[];
};

function StudentProfileDrawer({
  uid,
  adminUser,
  onClose,
}: {
  uid: string;
  adminUser: { getIdToken: () => Promise<string> };
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const [data, setData] = useState<StudentFullProfile | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [expandedPurchaseIdx, setExpandedPurchaseIdx] = useState<number | null>(null);
  const [terminatingDeviceId, setTerminatingDeviceId] = useState<string | null>(null);
  const [terminateError, setTerminateError] = useState<string | null>(null);

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const result = await getAdminStudentFullProfile({ data: { token, uid } });
      setData(result as StudentFullProfile);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  async function handleTerminateDevice(deviceId: string) {
    if (!confirm("Terminate this device? The student will be signed out of it immediately.")) return;
    setTerminatingDeviceId(deviceId);
    setTerminateError(null);
    try {
      const token = await adminUser.getIdToken();
      await adminTerminateDeviceSession({ data: { token, uid, deviceId } });
      setData((prev) => (prev ? { ...prev, devices: prev.devices.filter((d) => d.deviceId !== deviceId) } : prev));
    } catch (err) {
      setTerminateError(err instanceof Error ? err.message : "Could not terminate this device.");
    } finally {
      setTerminatingDeviceId(null);
    }
  }

  function goToTicket(ticketId: string) {
    navigate({ to: "/admin/dashboard", search: { tab: "tickets", ticketId } });
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="clay relative flex h-full w-full max-w-lg flex-col overflow-y-auto rounded-l-3xl rounded-r-none p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-foreground/60 hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Close
          </button>
          <button onClick={onClose} className="text-foreground/40 hover:text-foreground/70 sm:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        {status === "loading" ? (
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-2xl bg-foreground/5" />
            <div className="h-32 animate-pulse rounded-2xl bg-foreground/5" />
            <div className="h-32 animate-pulse rounded-2xl bg-foreground/5" />
          </div>
        ) : status === "error" || !data ? (
          <ErrorState message="Couldn't load this student's profile." onRetry={load} />
        ) : (
          <div className="space-y-5">
            {/* Identity */}
            <div className="clay-inset p-4">
              <div className="flex items-center gap-3">
                <div className="clay flex h-14 w-14 shrink-0 items-center justify-center rounded-full">
                  <span className="font-display text-xl font-bold text-foreground/60">
                    {data.profile.fullName.charAt(0).toUpperCase()}
                  </span>
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold text-foreground">{data.profile.fullName}</p>
                  <p className="text-xs text-foreground/50">Joined {formatDate(data.profile.joinedAt)}</p>
                </div>
              </div>
              <div className="mt-4 space-y-1.5 text-sm text-foreground/70">
                {data.profile.email && (
                  <p className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-foreground/40" />
                    {data.profile.email}
                  </p>
                )}
                {data.profile.mobile && (
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-foreground/40" />
                    {data.profile.mobile}
                  </p>
                )}
                {data.profile.city && (
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-foreground/40" />
                    {data.profile.city}
                  </p>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="clay-chip px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground/70">
                  Class: {data.profile.currentClass || "—"}
                </span>
                <span className="clay-chip px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground/70">
                  Board: {data.profile.board || "—"}
                </span>
                <span className="clay-chip bg-[var(--sky-soft)] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground">
                  Target: {data.profile.targetExam}
                </span>
                <span className="clay-chip px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-foreground/70">
                  Track: {data.profile.track || "—"}
                </span>
              </div>
            </div>

            {/* Purchases — click to see the full stored payment record */}
            <DrawerSection icon={ShoppingBag} title={`Purchases (${data.purchases.length})`}>
              {data.purchases.length === 0 ? (
                <p className="text-sm text-foreground/60">No purchases yet.</p>
              ) : (
                <ul className="space-y-2">
                  {data.purchases.map((p, i) => (
                    <li key={i}>
                      <button
                        type="button"
                        onClick={() => setExpandedPurchaseIdx(expandedPurchaseIdx === i ? null : i)}
                        className="clay-inset flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{p.title}</p>
                          <p className="text-xs text-foreground/50">{formatDate(p.purchasedAt)}</p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold text-foreground/80">
                          {currency.format(p.amount)}
                        </span>
                      </button>
                      {expandedPurchaseIdx === i && (
                        <div className="clay-inset mt-1.5 space-y-1.5 rounded-2xl bg-foreground/5 px-4 py-3 text-xs text-foreground/70">
                          <p>
                            Type: <strong className="text-foreground">{p.itemType}</strong>
                          </p>
                          <p>
                            Item ID: <span className="font-mono">{p.itemId}</span>
                          </p>
                          <p>
                            Amount: <strong className="text-foreground">{currency.format(p.amount)}</strong>
                          </p>
                          <p>
                            Razorpay payment ID:{" "}
                            <span className="font-mono">{p.razorpayPaymentId ?? "—"}</span>
                          </p>
                          <p>
                            Purchased at:{" "}
                            <strong className="text-foreground">{formatDateTime(p.purchasedAt)}</strong>
                          </p>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>

            {/* Performance */}
            <DrawerSection icon={ClipboardCheck as any} title="Batch performance">
              {data.batchPerformance.length === 0 ? (
                <p className="text-sm text-foreground/60">No test attempts yet.</p>
              ) : (
                <ul className="space-y-3">
                  {data.batchPerformance.map((b) => (
                    <li key={b.bundleId} className="clay-inset px-3.5 py-3">
                      <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                        <span className="truncate font-semibold text-foreground">{b.bundleTitle}</span>
                        <span className="shrink-0 text-xs text-foreground/50">
                          {b.testsAttempted} tests · {b.totalAttempts} attempts
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-xs text-foreground/60">
                        <span>Avg {b.averagePercent}%</span>
                        <span>Best {b.bestPercent}%</span>
                      </div>
                      <div className="clay-inset mt-2 h-2 overflow-hidden rounded-full">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            b.averagePercent < 40 ? "bg-[var(--coral-soft)]" : "bg-[var(--sky-deep)]"
                          }`}
                          style={{ width: `${b.averagePercent}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>

            {/* Test history — every individual attempt: which test, when, what score */}
            <DrawerSection icon={History as any} title={`Test history (${data.testHistory.length})`}>
              {data.testHistory.length === 0 ? (
                <p className="text-sm text-foreground/60">No test attempts yet.</p>
              ) : (
                <ul className="space-y-2">
                  {data.testHistory.slice(0, 50).map((t) => (
                    <li key={t.attemptId} className="clay-inset px-3.5 py-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">{t.testName}</p>
                          <p className="truncate text-xs text-foreground/50">
                            {t.bundleTitle ? `${t.bundleTitle} · ` : ""}Attempt {t.attemptNumber} · {formatDateTime(t.submittedAt)}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-sm font-bold text-foreground">
                            {t.score}/{t.totalMarks}
                          </p>
                          <p className="text-[11px] text-foreground/50">{t.percent}%</p>
                        </div>
                      </div>
                      <div className="mt-1.5 flex items-center gap-3 text-[11px] text-foreground/50">
                        <span>✓ {t.correctCount} correct</span>
                        <span>✗ {t.incorrectCount} wrong</span>
                        <span>– {t.unansweredCount} skipped</span>
                        {t.timeTakenMinutes != null && <span>{t.timeTakenMinutes} min</span>}
                      </div>
                    </li>
                  ))}
                  {data.testHistory.length > 50 && (
                    <p className="pt-1 text-center text-xs text-foreground/40">+{data.testHistory.length - 50} more attempts</p>
                  )}
                </ul>
              )}
            </DrawerSection>

            {/* PYQ practice — streak, notebook, drills */}
            <DrawerSection icon={Flame as any} title="PYQ practice">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <PracticeStat label="Streak" value={`${data.practice.streak.current}d`} sub={`best ${data.practice.streak.longest}d`} />
                <PracticeStat label="Attempted" value={data.practice.questionsAttempted} />
                <PracticeStat label="Correct" value={data.practice.questionsCorrect} />
                <PracticeStat label="Bookmarked" value={data.practice.bookmarked} />
                <PracticeStat label="Mastered" value={data.practice.mastered} />
                <PracticeStat label="Due now" value={data.practice.dueForRevision} />
                <PracticeStat label="Drills done" value={data.practice.drillsTaken} />
                {data.practice.drillsInProgress > 0 && <PracticeStat label="Drill running" value={data.practice.drillsInProgress} />}
              </div>
              <div className="mt-4">
                <StudentPracticeActivity uid={uid} adminUser={adminUser} />
              </div>
            </DrawerSection>

            {/* Booked 1:1 mentor sessions (separate from mentorship batch purchases) */}
            <DrawerSection icon={PhoneCall as any} title={`Mentor sessions (${data.mentorSessions.length})`}>
              {data.mentorSessions.length === 0 ? (
                <p className="text-sm text-foreground/60">No sessions booked.</p>
              ) : (
                <ul className="space-y-2">
                  {data.mentorSessions.map((s) => (
                    <li key={s.bookingId} className="clay-inset flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{s.title}</p>
                        <p className="truncate text-xs text-foreground/50">
                          {s.sessionDate ?? "—"} {s.startTime ?? ""}
                          {s.durationMinutes ? ` · ${s.durationMinutes}m` : ""}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                          s.status === "cancelled" ? "bg-[var(--coral-soft)]/60 text-foreground" : "bg-[var(--mint-soft)] text-foreground"
                        }`}
                      >
                        {s.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>

            {/* Devices — terminate a session directly */}
            <DrawerSection icon={Smartphone as any} title={`Devices (${data.devices.length})`}>
              {terminateError && (
                <p className="mb-2 text-xs font-medium text-rose-600">{terminateError}</p>
              )}
              {data.devices.length === 0 ? (
                <p className="text-sm text-foreground/60">No device history.</p>
              ) : (
                <ul className="space-y-2">
                  {data.devices.map((d) => (
                    <li key={d.deviceId} className="clay-inset flex items-center justify-between gap-2 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-foreground">{d.deviceLabel}</p>
                        <p className="truncate text-xs text-foreground/50">
                          {d.ip} · {d.lastSeenAt ? new Date(d.lastSeenAt).toLocaleString() : "unknown"}
                        </p>
                      </div>
                      <button
                        onClick={() => handleTerminateDevice(d.deviceId)}
                        disabled={terminatingDeviceId === d.deviceId}
                        className="clay-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-destructive disabled:opacity-50"
                      >
                        {terminatingDeviceId === d.deviceId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <MonitorOff className="h-3.5 w-3.5" />
                        )}
                        Terminate
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>

            {/* Tickets — click to jump straight to Tickets and resolve it */}
            <DrawerSection icon={LifeBuoy} title={`Tickets (${data.tickets.length})`}>
              {data.tickets.length === 0 ? (
                <p className="text-sm text-foreground/60">No tickets filed.</p>
              ) : (
                <ul className="space-y-2">
                  {data.tickets.map((t) => (
                    <li key={t.id}>
                      <button
                        type="button"
                        onClick={() => goToTicket(t.id)}
                        className="clay-inset flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left transition-colors duration-200 hover:bg-foreground/5"
                      >
                        <div className="min-w-0">
                          <div className="mb-1 flex flex-wrap items-center gap-1.5">
                            <SourceBadge itemType={t.itemType} />
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                                t.status === "resolved"
                                  ? "bg-[var(--mint-soft)] text-foreground"
                                  : "bg-[var(--coral-soft)]/60 text-foreground"
                              }`}
                            >
                              {t.status}
                            </span>
                          </div>
                          <p className="truncate text-sm font-semibold text-foreground">{t.subject}</p>
                          <p className="mt-0.5 truncate text-xs text-foreground/60">{t.message}</p>
                          <p className="mt-1 text-[11px] text-foreground/40">{formatDateTime(t.createdAt)}</p>
                        </div>
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-foreground/30" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </DrawerSection>
          </div>
        )}
      </div>
    </div>
  );
}

function StudentsModule({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [students, setStudents] = useState<StudentRow[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [exam, setExam] = useState("");
  const [openUid, setOpenUid] = useState<string | null>(null);
  const [track, setTrack] = useState("");
  const [joined, setJoined] = useState("");
  const [devices, setDevices] = useState("");
  const [sort, setSort] = useState("new");
  const clearFilters = () => { setPage(0); setQuery(""); setExam(""); setTrack(""); setJoined(""); setDevices(""); };

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { students: rows } = await listStudents({ data: { token } });
      setStudents(rows as StudentRow[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    if (!students) return [];
    const q = query.trim().toLowerCase();
    const since = joined ? Date.now() - Number(joined) * 86_400_000 : 0;
    const list = students.filter(s => (!exam || s.targetExam === exam) && (!track || s.track === track) &&
      (!since || (!!s.createdAt && Date.parse(s.createdAt) >= since)) &&
      (!devices || (devices === "none" ? s.deviceCount === 0 : devices === "one" ? s.deviceCount === 1 : s.deviceCount > 1)) &&
      (!q || [s.fullName, s.uid, s.email, s.track, s.targetExam].join(" ").toLowerCase().includes(q)));
    if (sort === "name") return list.sort((a, b) => a.fullName.localeCompare(b.fullName));
    if (sort === "devices") return list.sort((a, b) => b.deviceCount - a.deviceCount);
    return list.sort((a, b) => (sort === "old" ? 1 : -1) * (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  }, [students, query, exam, track, joined, devices, sort]);

  const tracks = [...new Set(students?.map(s => s.track).filter(Boolean))].sort();

  const exams = [...new Set(students?.map(s => s.targetExam).filter(Boolean))].sort();
  const pageSize = 25;
  const rows = filtered.slice(page * pageSize, (page + 1) * pageSize);
  return (
    <div>
      <ModuleHeader title="Students" subtitle="Open a profile to review practice, purchases, tickets and devices." />

      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/30" />
            <input
              value={query}
              onChange={(e) => { setPage(0); setQuery(e.target.value); }}
              type="search" aria-label="Search students" placeholder="Name, email, UID, track or exam"
              className="clay-inset w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
            />
          </div>
          <select aria-label="Filter by target exam" className="clay-inset min-h-11 px-3 text-sm sm:ml-auto"
            value={exam} onChange={e => { setPage(0); setExam(e.target.value); }}>
            <option value="">All exams</option>
            {exams.map(e => <option key={e} value={e}>{e}</option>)}
          </select>
          {([
            ["Filter by track", track, setTrack, [["", "All tracks"], ...tracks.map((t) => [t, t])]],
            ["Filter by join date", joined, setJoined, [["", "Joined any time"], ["1", "Last 24 hours"], ["7", "Last 7 days"], ["30", "Last 30 days"]]],
            ["Filter by devices", devices, setDevices, [["", "Any devices"], ["none", "No device"], ["one", "1 device"], ["many", "2 or more"]]],
            ["Sort students", sort, setSort, [["new", "Newest first"], ["old", "Oldest first"], ["name", "Name A–Z"], ["devices", "Most devices"]]],
          ] as [string, string, (v: string) => void, string[][]][]).map(([label, value, set, options]) => (
            <select key={label} aria-label={label} className="clay-inset min-h-11 px-3 text-sm" value={value}
              onChange={(e) => { setPage(0); set(e.target.value); }}>
              {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
            </select>
          ))}
          {students && (
            <span className="shrink-0 text-xs text-foreground/50">
              {filtered.length} of {students.length} students
            </span>
          )}
        </div>

        {status === "loading" ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="clay-inset h-14 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load students." onRetry={load} />
        ) : students!.length === 0 ? (
          <EmptyState message="No students yet." />
        ) : filtered.length === 0 ? (
          <div className="text-center">
            <EmptyState message="No students match your search." />
            <button className="admin-control" onClick={clearFilters}>Clear search and filters</button>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] border-separate border-spacing-y-2 text-sm">
                <thead>
                  <tr className="text-left text-xs font-semibold uppercase tracking-wide text-foreground/50">
                    <th className="px-3 pb-1">Name</th>
                    <th className="px-3 pb-1">Track</th>
                    <th className="px-3 pb-1">Target</th>
                    <th className="px-3 pb-1">Devices</th>
                    <th className="px-3 pb-1" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((s) => (
                    <tr key={s.uid} className="clay-inset transition-colors duration-200 hover:bg-foreground/5">
                      <td className="max-w-[220px] rounded-l-2xl px-3 py-3">
                        <p className="truncate font-medium text-foreground">{s.fullName || "—"}</p>
                        <p className="truncate text-xs text-foreground/50">{s.email}</p>
                      </td>
                      <td className="px-3 py-3 text-foreground/80">{s.track || "—"}</td>
                      <td className="px-3 py-3 text-foreground/80">{s.targetExam || "—"}</td>
                      <td className="px-3 py-3 text-foreground/80">{s.deviceCount}</td>
                      <td className="rounded-r-2xl px-3 py-3 text-right">
                        <button
                          onClick={() => setOpenUid(s.uid)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--sky-deep)] hover:underline"
                        >
                          View full profile
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-2 sm:hidden">
              {rows.map((s) => (
                <li key={s.uid} className="clay-inset px-4 py-3">
                  <p className="truncate text-sm font-semibold text-foreground">{s.fullName || "—"}</p>
                  <p className="truncate text-xs text-foreground/50">{s.email}</p>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-foreground/60">
                      {s.track || "—"} · {s.targetExam || "—"}
                    </span>
                    <button
                      onClick={() => setOpenUid(s.uid)}
                      className="inline-flex items-center gap-1 font-semibold text-[var(--sky-deep)]"
                    >
                      Full profile <ArrowUpRight className="h-3 w-3" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            {filtered.length > pageSize && <nav aria-label="Student pages" className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm">
              <button className="admin-control" disabled={!page} onClick={() => { setPage(page - 1); window.scrollTo(0, 0); }}>Previous</button>
              <span aria-live="polite">Page {page + 1} of {Math.ceil(filtered.length / pageSize)}</span>
              <button className="admin-control" disabled={(page + 1) * pageSize >= filtered.length} onClick={() => { setPage(page + 1); window.scrollTo(0, 0); }}>Next</button>
            </nav>}
          </>
        )}
      </div>

      {openUid && <StudentProfileDrawer uid={openUid} adminUser={adminUser} onClose={() => setOpenUid(null)} />}
    </div>
  );
}


function DrawerSection({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof ShoppingBag;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <Icon className="h-4 w-4 text-foreground/50" />
        <h3 className="text-xs font-semibold uppercase tracking-[0.15em] text-foreground/50">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function PracticeStat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="clay-inset px-3 py-2.5 text-center">
      <p className="font-display text-lg font-bold text-foreground">{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-foreground/50">{label}</p>
      {sub && <p className="text-[10px] text-foreground/40">{sub}</p>}
    </div>
  );
}

function SourceBadge({ itemType, itemTitle }: { itemType: "platform" | "bundle" | "mentorship"; itemTitle?: string }) {
  if (itemType === "platform") {
    return (
      <span className="rounded-full bg-foreground/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground/60">
        Platform
      </span>
    );
  }
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
        itemType === "bundle" ? "bg-[var(--sky-soft)] text-foreground" : "bg-[var(--mint-soft)] text-foreground"
      }`}
    >
      From: {itemTitle ?? (itemType === "bundle" ? "Test series" : "Mentorship batch")}
    </span>
  );
}

// ─── Module: Creator / Mentor Applications ──────────────────────────────────
type SocialLink = { platform: string; url: string };
type ApplicationStatus = "pending" | "approved" | "rejected";
type Application = {
  id: string;
  personal: { fullName: string; email: string; mobileNumber: string; city: string };
  credentials: { institution: string; yearOfStudy: string; examRank: string };
  mentorship: {
    batchTitle: string;
    targetCategory: string;
    pricingTier: string;
    examsTaught?: string[];
  };
    socialLinks: SocialLink[];
    status: ApplicationStatus;
    rejectionReason: string | null;
    reviewedAt: string | null;
    submittedAt: string | null;
    verification: {
      agreementDone: boolean;
      userVerified: boolean;
      verifiedUserTag: string | null;
      verifiedAt: string | null;
  };
};

function socialIcon(platform: string) {
  switch (platform) {
    case "YouTube":
      return Youtube;
    case "Instagram":
      return Instagram;
    case "LinkedIn":
      return Linkedin;
    case "X (Twitter)":
      return Twitter;
    case "Telegram":
      return SendIcon;
    default:
      return Link2;
  }
}

// ─── Approved-application onboarding details drawer ─────────────────────────
// Shows what the mentor filled in on the post-approval onboarding wizard
// (src/routes/mentor-onboarding/$applicationId.tsx) plus whether they've
// requested their agreement call. Only reachable from an "approved"
// application card below.
//
// Kept in sync with server-functions/mentor-onboarding.ts's
// getMentorOnboardingDetails return shape — the wizard no longer collects
// a batch thumbnail (EDURACK designs every thumbnail) or an intro-video
// URL, and signing happens live on a Google Meet call instead of a typed
// signature, so this type has no `batchThumbnailUrl`, `introVideoUrl`,
// `needsThumbnailFromEdurack`, `hasSyllabusPdf`, or `signature` fields.
type MentorOnboardingDetails = {
  profilePhotoUrl: string;
  fullName: string;
  college: string;
  rank: string;
  aboutText: string;
  weeklyHours: number;
  wantsToSellTestSeries: boolean;
  wantsToRecordIntroVideo: boolean;
  batchName: string;
  batchPrice: number;
  batchDurationMonths: number;
  hasMinStudentCriteria: boolean;
  minStudentCriteriaDetails: string;
  needsPromotionAssistance: boolean;
  promotionPercent: number;
  syllabusPdfUrl: string;
  plannerPdfUrl: string;
  wantsPlannerDiscussionCall: boolean;
  commissionPercent: number;
  commissionAgreed: boolean;
  wantsPlatformTour: boolean;
  preferredLaunchDate: string;
  submittedAt: string | null;
  updatedAt: string | null;
  // Replaces the old typed-signature flow — the mentor picks a date for a
  // live Google Meet call where the Mentor Agreement is walked through and
  // signed with them, rather than signing on their own beforehand.
  meetingRequest: {
    preferredMeetDate: string;
    requestedAt: string | null;
  } | null;
  profileCreated: boolean;
  mentorProfileId: string | null;
  batchCreated: boolean;
  mentorshipBatchId: string | null;
};

// ─── Credential generation for one-click mentor login creation ─────────────
function slugifyName(name: string) {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
  return slug.slice(0, 16) || "mentor";
}

function randomSuffix(length = 4) {
  return Math.random().toString(36).slice(2, 2 + length);
}

function randomPassword(length = 12) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  let out = "";
  for (let i = 0; i < length; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function randomSecretCode() {
  return `MNT-${new Date().getFullYear()}-${randomSuffix(3).toUpperCase()}`;
}

function OnboardingDetailsDrawer({
  applicationId,
  examsTaughtHint,
  adminUser,
  onClose,
}: {
  applicationId: string;
  examsTaughtHint: string[];
  adminUser: { getIdToken: () => Promise<string> };
  onClose: () => void;
}) {
  const [details, setDetails] = useState<MentorOnboardingDetails | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error" | "none">("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [createProfileError, setCreateProfileError] = useState<string | null>(null);
  const [generatedCredentials, setGeneratedCredentials] = useState<{
    username: string;
    password: string;
    secretCode: string;
  } | null>(null);

  // ─── Batch publishing form state ───────────────────────────────────────
  // Prefills whatever the onboarding wizard actually collected (name,
  // price) and the application's examsTaught (if one resolves to a real
  // ExamKey) — everything else (highlights, track, a crossed reference
  // price, and now the thumbnail too, since EDURACK designs it separately)
  // genuinely wasn't collected anywhere, so those start blank for the
  // admin to fill in here before publishing.
  const defaultExam: ExamKey = (examsTaughtHint.find((e) => (EXAM_KEYS as string[]).includes(e)) as ExamKey) ?? "neet";
  const [batchHighlights, setBatchHighlights] = useState<string[]>(["", ""]);
  const [batchTrack, setBatchTrack] = useState<Track>("Dropper");
  const [batchExam, setBatchExam] = useState<ExamKey>(defaultExam);
  const [batchCrossedPrice, setBatchCrossedPrice] = useState("");
  const [publishingBatch, setPublishingBatch] = useState(false);
  const [publishBatchError, setPublishBatchError] = useState<string | null>(null);

  // ─── Locked-info form state ─────────────────────────────────────────────
  // Prefilled from onboarding where available (rank/college); the rest —
  // pursuedCourse and the Expertise Showcase — aren't collected anywhere
  // during onboarding, so they always start blank for the admin to fill in
  // here before creating the mentor login. Sent via updateMentorLockedInfo
  // inside handleCreateProfile below, which is where the earlier
  // "Cannot read properties of undefined (reading 'trim')" crash came from
  // — that function calls .trim() on every field, so all seven must always
  // be real strings (never undefined) by the time it's called.
  const [lockedRank, setLockedRank] = useState("");
  const [lockedCollege, setLockedCollege] = useState("");
  const [lockedCourse, setLockedCourse] = useState("");
  const [lockedExpertAt, setLockedExpertAt] = useState("");
  const [lockedWhyExpertAt, setLockedWhyExpertAt] = useState("");
  const [lockedScoreType, setLockedScoreType] = useState<"" | "rank" | "percentile" | "score">("");
  const [lockedScoreValue, setLockedScoreValue] = useState("");

 async function load() {
  setStatus("loading");
  setErrorMessage(null);
  try {
    const token = await adminUser.getIdToken();
    const result = await getMentorOnboardingDetails({ data: { token, applicationId } });
    setDetails(result.details);
      if (!result.details) {
        setStatus("none");
        return;
      }
      setLockedRank(result.details.rank || "");
      setLockedCollege(result.details.college || "");
      setStatus("ready");
  } catch (err) {
      // Log the full error to the browser console for debugging, and keep
      // a short version on screen so it's visible without opening dev
      // tools — a bare "couldn't load" message hides exactly the info
      // needed to fix whatever actually broke (expired token, missing
      // admin claim, a mismatched import in the server function, etc.).
      console.error("getMentorOnboardingDetails failed:", err);
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStatus("error");
    }
  }

  // Creating a "mentor profile" here means creating a real mentor LOGIN —
  // that's what src/lib/admin-types.ts's Mentor type and MentorList
  // actually are (username + hashed password + secretCode), the same
  // system the "Onboard a mentor" form in Mentor Hub already uses. Rather
  // than inserting a differently-shaped document straight into that same
  // "mentors" collection (which is what broke MentorList earlier), this
  // reuses the existing, already-correct createMentor / updateMentorProfile
  // / updateMentorLockedInfo functions — just auto-fills them with what
  // was reviewed above, plus freshly generated credentials.
  //
  // Gated on a meeting request existing rather than a signature — signing
  // now happens live on the Google Meet call, so an admin should have
  // already walked through and signed the agreement with this mentor by
  // the time they click this.
  //
  // Note: this deliberately does NOT auto-create a mentorship batch. The
  // batch price/duration collected during onboarding don't map cleanly
  // onto MentorshipBatch's required fields (highlights, Track, ExamKey
  // aren't collected in the onboarding wizard at all), so guessing those
  // would risk creating a malformed batch the same way the old mentor
  // insert did. Use the batch details shown above to fill in "Create
  // mentorship batch" in Mentor Hub yourself, with this mentor selected
  // in the assignment dropdown.
  async function handleCreateProfile() {
    if (!details) return;
    setCreatingProfile(true);
    setCreateProfileError(null);
    try {
      const token = await adminUser.getIdToken();
      const baseUsername = slugifyName(details.fullName);
      const password = randomPassword();
      const secretCode = randomSecretCode();

      let mentorId: string | null = null;
      let usedUsername = "";
      let lastError: unknown = null;

      // A couple of retries with a random suffix in case the base
      // username collides with an existing mentor login.
      for (let attempt = 0; attempt < 5 && !mentorId; attempt++) {
        const candidate = attempt === 0 ? baseUsername : `${baseUsername}${randomSuffix(3)}`;
        try {
          const result = await createMentor({
            data: { token, mentor: { username: candidate, password, secretCode, name: details.fullName } },
          });
          mentorId = result.id;
          usedUsername = candidate;
        } catch (err) {
          lastError = err;
        }
      }
      if (!mentorId) throw lastError instanceof Error ? lastError : new Error("Could not create a mentor login.");

      await updateMentorProfile({
        data: {
          token,
          id: mentorId,
          profile: { name: details.fullName, profilePictureUrl: details.profilePhotoUrl || null, trackingIndex: "" },
        },
      });

      await updateMentorLockedInfo({
  data: {
    token,
    mentorId,
    lockedInfo: {
      aiimsIitRank: lockedRank.trim() || "Not specified",
      enrolledCollege: lockedCollege.trim() || "Not specified",
      pursuedCourse: lockedCourse.trim() || "Not specified",
      expertAt: lockedExpertAt.trim(),
      whyExpertAt: lockedWhyExpertAt.trim(),
      scoreType: lockedScoreType,
      scoreValue: lockedScoreValue.trim(),
    },
  },
});

      await markMentorProfileCreated({ data: { token, applicationId, mentorId } });

      setGeneratedCredentials({ username: usedUsername, password, secretCode });
      await load();
    } catch (err) {
      console.error("Create profile failed:", err);
      setCreateProfileError(err instanceof Error ? err.message : "Could not create the profile. Try again.");
    } finally {
      setCreatingProfile(false);
    }
  }

  // Publishes the mentorship batch using createMentorshipBatch — the same
  // function "Create mentorship batch" in Mentor Hub uses, so the result
  // is indistinguishable from one created there by hand. Requires a
  // mentor profile to already exist (mentorProfileId), since a batch has
  // to be assigned to someone. No thumbnail is passed here — EDURACK
  // designs it separately, so it's added afterward from Manage Bundles.
  async function handlePublishBatch() {
    if (!details || !details.mentorProfileId) return;
    setPublishBatchError(null);

    const cleanHighlights = batchHighlights.map((h) => h.trim()).filter(Boolean);
    if (cleanHighlights.length < 2) return setPublishBatchError("Add at least 2 highlights for this batch.");
    const selling = details.batchPrice;
    const crossed = Number(batchCrossedPrice);
    if (!selling || selling <= 0) return setPublishBatchError("The batch price from onboarding looks invalid.");
    if (!crossed || crossed <= selling) return setPublishBatchError("Crossed price must be higher than the selling price.");

    setPublishingBatch(true);
    try {
      const token = await adminUser.getIdToken();
      const result = await createMentorshipBatch({
        data: {
          token,
          batch: {
            thumbnailUrl: null,
            name: details.batchName,
            syllabusPdfUrl: details.syllabusPdfUrl || null,
            highlights: cleanHighlights,
            track: batchTrack,
            exam: batchExam,
            sellingPrice: selling,
            crossedPrice: crossed,
            assignedMentorId: details.mentorProfileId,
          },
        },
      });
      await markMentorshipBatchLinked({ data: { token, applicationId, mentorshipBatchId: result.id } });
      await load();
    } catch (err) {
      console.error("Publish batch failed:", err);
      setPublishBatchError(err instanceof Error ? err.message : "Could not publish the batch. Try again.");
    } finally {
      setPublishingBatch(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="clay relative flex h-full w-full max-w-lg flex-col overflow-y-auto rounded-l-3xl rounded-r-none p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-foreground/60 hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Close
          </button>
          <button onClick={onClose} className="text-foreground/40 hover:text-foreground/70 sm:hidden">
            <X className="h-5 w-5" />
          </button>
        </div>

        {status === "loading" ? (
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-2xl bg-foreground/5" />
            <div className="h-32 animate-pulse rounded-2xl bg-foreground/5" />
            <div className="h-24 animate-pulse rounded-2xl bg-foreground/5" />
          </div>
        ) : status === "none" ? (
          <EmptyState message="This mentor hasn't submitted onboarding details yet." />
        ) : status === "error" ? (
          <div className="space-y-3">
            <ErrorState message="Couldn't load onboarding details." onRetry={load} />
            {errorMessage && (
              <div className="clay-inset rounded-2xl bg-[var(--coral-soft)]/20 p-3">
                <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-foreground/40">
                  Error detail (for debugging)
                </p>
                <p className="break-words font-mono text-xs text-foreground/70">{errorMessage}</p>
              </div>
            )}
          </div>
        ) : details ? (
          <div className="space-y-4 text-sm">
            {/* Identity / bio */}
            <div className="clay-inset p-4">
              <div className="flex items-center gap-3">
                <div className="clay flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full">
                  {details.profilePhotoUrl ? (
                    <img src={details.profilePhotoUrl} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="font-display text-xl font-bold text-foreground/60">
                      {details.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-lg font-bold text-foreground">{details.fullName}</p>
                  <p className="truncate text-xs text-foreground/50">
                    {details.college} {details.rank ? `· ${details.rank}` : ""}
                  </p>
                </div>
              </div>
              {details.aboutText && (
                <p className="mt-3 whitespace-pre-line text-foreground/70">{details.aboutText}</p>
              )}
              <p className="mt-2 flex items-center gap-1.5 text-xs text-foreground/50">
                <Calendar className="h-3 w-3" />
                Weekly commitment: {details.weeklyHours ? `${details.weeklyHours} hrs/week` : "—"}
              </p>
            </div>

            {/* Batch — no thumbnail preview anymore since EDURACK designs
                every batch thumbnail; nothing was uploaded during
                onboarding for this. */}
            <DrawerSection icon={GraduationCap} title="Proposed batch">
              <div className="clay-inset px-3.5 py-3">
                <p className="font-semibold text-foreground">{details.batchName || "—"}</p>
                <p className="mt-0.5 text-xs text-foreground/50">
                  {currency.format(details.batchPrice || 0)} · {details.batchDurationMonths || 0} month
                  {details.batchDurationMonths === 1 ? "" : "s"} ·{" "}
                  {details.hasMinStudentCriteria
                    ? details.minStudentCriteriaDetails || "Has criteria"
                    : "Open to all"}
                </p>
                <p className="mt-1 text-xs font-semibold text-[var(--sky-deep)]">
                  Thumbnail: designed by EDURACK
                </p>
              </div>
            </DrawerSection>

            {/* Everything else */}
            <DrawerSection icon={ListChecks  as any} title="Onboarding answers">
              <ul className="clay-inset space-y-1.5 px-3.5 py-3 text-foreground/70">
                <li>
                  Sell test series too: <strong className="text-foreground">{details.wantsToSellTestSeries ? "Yes" : "No"}</strong>
                </li>
                <li>
                  Intro video:{" "}
                  <strong className="text-foreground">
                    {details.wantsToRecordIntroVideo ? "Yes — team will follow up" : "No"}
                  </strong>
                </li>
                <li>
                  Needs promotion assistance:{" "}
                  <strong className="text-foreground">
                    {details.needsPromotionAssistance ? `Yes — ${details.promotionPercent}% commission` : "No"}
                  </strong>
                </li>
                <li>
                  Syllabus PDF:{" "}
                  {details.syllabusPdfUrl ? (
                    <a
                      href={details.syllabusPdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--sky-deep)] hover:underline"
                    >
                      View file
                    </a>
                  ) : (
                    <strong className="text-foreground">Not provided</strong>
                  )}
                </li>
                <li>
                  Planner PDF:{" "}
                  {details.plannerPdfUrl ? (
                    <a
                      href={details.plannerPdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--sky-deep)] hover:underline"
                    >
                      View file
                    </a>
                  ) : (
                    <strong className="text-foreground">
                      {details.wantsPlannerDiscussionCall ? "Wants a planning call" : "Not provided"}
                    </strong>
                  )}
                </li>
                <li>
                  Commission rate: <strong className="text-foreground">{details.commissionPercent}%</strong>
                </li>
                <li>
                  Wants platform tour: <strong className="text-foreground">{details.wantsPlatformTour ? "Yes" : "No"}</strong>
                </li>
                <li>
                  Preferred launch date:{" "}
                  <strong className="text-foreground">{formatDate(details.preferredLaunchDate) !== "—" ? formatDate(details.preferredLaunchDate) : details.preferredLaunchDate || "—"}</strong>
                </li>
              </ul>
            </DrawerSection>

            {/* Agreement call — the mentor requested a date, but the actual
                signing happens live on that Google Meet call, not here. */}
            <div
              className={`clay-inset rounded-2xl p-4 ${
                details.meetingRequest ? "bg-[var(--mint-soft)]/30" : "bg-[var(--coral-soft)]/30"
              }`}
            >
              {details.meetingRequest ? (
                <>
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <CheckCircle2 className="h-4 w-4" />
                    Agreement call requested
                  </p>
                  <p className="mt-1 text-xs text-foreground/60">
                    Preferred date:{" "}
                    {formatDate(details.meetingRequest.preferredMeetDate) !== "—"
                      ? formatDate(details.meetingRequest.preferredMeetDate)
                      : details.meetingRequest.preferredMeetDate}{" "}
                    · requested {formatDateTime(details.meetingRequest.requestedAt)}
                  </p>
                  <p className="mt-1 text-xs text-foreground/50">
                    Sign the Mentor Agreement with them live on this call before creating their profile below.
                  </p>
                </>
              ) : (
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <AlertCircle className="h-4 w-4" />
                  Hasn't requested an agreement call yet
                </p>
              )}
            </div>

            {/* Locked profile info — collected here since none of it comes
                from onboarding except rank/college. Shown only until the
                profile is created; updateMentorLockedInfo isn't called
                again from this drawer once that's done. */}
            {!details.profileCreated && (
              <div className="clay-inset rounded-2xl p-4">
                <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Locked profile info (shown on their public mentor page)
                </p>
                <div className="space-y-2.5">
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      AIIMS/IIT Rank
                    </p>
                    <input
                      value={lockedRank}
                      onChange={(e) => setLockedRank(e.target.value)}
                      placeholder="e.g. AIR 342"
                      className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      Enrolled College
                    </p>
                    <input
                      value={lockedCollege}
                      onChange={(e) => setLockedCollege(e.target.value)}
                      placeholder="e.g. AIIMS Delhi"
                      className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                    />
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      Pursued Course
                    </p>
                    <input
                      value={lockedCourse}
                      onChange={(e) => setLockedCourse(e.target.value)}
                      placeholder="e.g. MBBS"
                      className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                    />
                  </div>

                  <div className="border-t border-foreground/10 pt-2.5">
                    <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      Expertise Showcase (optional)
                    </p>
                    <div className="space-y-2.5">
                      <input
                        value={lockedExpertAt}
                        onChange={(e) => setLockedExpertAt(e.target.value)}
                        placeholder="Expert at (e.g. Organic Chemistry)"
                        className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                      />
                      <textarea
                        value={lockedWhyExpertAt}
                        onChange={(e) => setLockedWhyExpertAt(e.target.value)}
                        placeholder="Why they're an expert…"
                        rows={2}
                        className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <select
                          value={lockedScoreType}
                          onChange={(e) => setLockedScoreType(e.target.value as typeof lockedScoreType)}
                          className="clay-inset rounded-2xl px-3.5 py-2 text-xs text-foreground focus:outline-none"
                        >
                          <option value="">No score type</option>
                          <option value="rank">Rank</option>
                          <option value="percentile">Percentile</option>
                          <option value="score">Score</option>
                        </select>
                        <input
                          value={lockedScoreValue}
                          onChange={(e) => setLockedScoreValue(e.target.value)}
                          placeholder="Value (e.g. 99.8)"
                          className="clay-inset flex-1 rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Create profile — the actual "add this mentor to the portal"
                action, gated on a meeting request existing (signing itself
                happens live on that call, not through this drawer). */}
            <div className="clay-inset rounded-2xl p-4">
              {details.profileCreated ? (
                <>
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-[var(--sky-deep)]" />
                    Mentor login created
                  </p>
                  {generatedCredentials ? (
                    <div className="mt-3 space-y-2">
                      <p className="text-xs font-medium text-amber-700">
                        Save these now — the password won't be shown again. Share them with the mentor
                        directly.
                      </p>
                      <div className="clay-inset space-y-1 rounded-2xl bg-[var(--mint-soft)]/30 px-4 py-3 font-mono text-xs text-foreground/80">
                        <p>Username: {generatedCredentials.username}</p>
                        <p>Password: {generatedCredentials.password}</p>
                        <p>Secret code: {generatedCredentials.secretCode}</p>
                      </div>
                      <button
                        onClick={() =>
                          navigator.clipboard.writeText(
                            `Username: ${generatedCredentials.username}\nPassword: ${generatedCredentials.password}\nSecret code: ${generatedCredentials.secretCode}`,
                          )
                        }
                        className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy credentials
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-foreground/50">
                      Login credentials were generated when this was created — they're not stored in
                      plain text, so they can't be shown again from here.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p className="mb-3 text-xs text-foreground/60">
                    {details.meetingRequest
                      ? "Creates this mentor's login (username, password, secret code) from what they submitted above. Make sure you've signed the agreement with them on their Google Meet call first. You'll publish their mentorship batch next."
                      : "This mentor needs to request their agreement call before a profile can be created."}
                  </p>
                  <button
                    onClick={handleCreateProfile}
                    disabled={!details.meetingRequest || creatingProfile}
                    className="clay-btn inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold transition-transform duration-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {creatingProfile ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <UserPlus className="h-4 w-4" />
                    )}
                    Create Profile
                  </button>
                  {createProfileError && (
                    <p className="mt-2 text-xs font-medium text-rose-600">{createProfileError}</p>
                  )}
                </>
              )}
            </div>

            {/* Publish mentorship batch — only once the mentor login
                exists (a batch has to be assigned to somebody). Everything
                already known from onboarding is shown read-only; the
                genuinely-missing fields (highlights, track, exam, a
                crossed reference price, and the thumbnail — EDURACK
                designs that separately) are filled in here or afterward
                via createMentorshipBatch / Manage Bundles. */}
            {details.profileCreated && (
              <div className="clay-inset rounded-2xl p-4">
                {details.batchCreated ? (
                  <p className="flex items-center gap-1.5 font-semibold text-foreground">
                    <CheckCircle2 className="h-4 w-4 text-[var(--sky-deep)]" />
                    Batch published — live on the student dashboard
                  </p>
                ) : (
                  <>
                    <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-foreground/50">
                      <Layers3 className="h-3.5 w-3.5" />
                      Publish mentorship batch
                    </p>

                    <p className="text-sm font-semibold text-foreground">{details.batchName || "—"}</p>
                    <p className="mb-3 text-xs text-foreground/50">
                      {currency.format(details.batchPrice || 0)} · {details.batchDurationMonths || 0} month
                      {details.batchDurationMonths === 1 ? "" : "s"} (from onboarding) · no thumbnail yet — add
                      one from Manage Bundles after publishing
                    </p>

                    <div className="space-y-2.5">
                      <div>
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                          Highlights (min. 2)
                        </p>
                        <div className="space-y-1.5">
                          {batchHighlights.map((h, i) => (
                            <input
                              key={i}
                              value={h}
                              onChange={(e) => {
                                const next = [...batchHighlights];
                                next[i] = e.target.value;
                                setBatchHighlights(next);
                              }}
                              placeholder={`Highlight ${i + 1}`}
                              className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                            />
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                          Track
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {(["11th", "12th", "Dropper", "All"] as Track[]).map((t) => (
                            <button
                              key={t}
                              type="button"
                              onClick={() => setBatchTrack(t)}
                              className={`rounded-xl px-2 py-1.5 text-xs font-semibold transition-all ${
                                batchTrack === t ? "clay-btn text-white" : "clay-chip text-foreground/70"
                              }`}
                            >
                              {t}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                          Exam
                        </p>
                        <div className="grid grid-cols-4 gap-1.5">
                          {EXAM_KEYS.map((e) => (
                            <button
                              key={e}
                              type="button"
                              onClick={() => setBatchExam(e)}
                              className={`rounded-xl px-2 py-1.5 text-xs font-semibold transition-all ${
                                batchExam === e ? "clay-btn text-white" : "clay-chip text-foreground/70"
                              }`}
                            >
                              {EXAM_LABEL_MAP[e]}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                          Crossed price (₹) — the strike-through reference price
                        </p>
                        <input
                          value={batchCrossedPrice}
                          onChange={(e) => setBatchCrossedPrice(e.target.value)}
                          inputMode="numeric"
                          placeholder={`Higher than ₹${details.batchPrice}`}
                          className="clay-inset w-full rounded-2xl px-3.5 py-2 text-xs text-foreground placeholder:text-foreground/40 focus:outline-none"
                        />
                      </div>
                    </div>

                    {publishBatchError && (
                      <p className="mt-2 text-xs font-medium text-rose-600">{publishBatchError}</p>
                    )}

                    <button
                      onClick={handlePublishBatch}
                      disabled={publishingBatch}
                      className="clay-btn mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-sm font-semibold transition-transform duration-200 disabled:opacity-50"
                    >
                      {publishingBatch ? <Loader2 className="h-4 w-4 animate-spin" /> : <Layers3 className="h-4 w-4" />}
                      Publish Batch
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// Builds the public onboarding wizard link for an approved application —
// see src/routes/mentor-onboarding/$applicationId.tsx. Nothing sends this
// automatically yet, so this is the admin's only way to hand it to the
// mentor (email, WhatsApp, wherever) until an auto-send is wired up.
function onboardingLinkFor(applicationId: string) {
  if (typeof window === "undefined") return "";
  return `${window.location.origin}/mentor-onboarding/${applicationId}`;
}

function CopyLinkButton({ applicationId }: { applicationId: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    const link = onboardingLinkFor(applicationId);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API can fail on non-secure contexts / older browsers —
      // fall back to a prompt so the admin can still grab the link.
      window.prompt("Copy the onboarding link:", link);
    }
  }

  return (
    <button
      onClick={handleCopy}
      className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200"
    >
      {copied ? (
        <>
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--sky-deep)]" />
          Copied!
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          Copy onboarding link
        </>
      )}
    </button>
  );
}

type AppStatusFilter = "pending" | "approved" | "rejected" | "all";

function ApplicationsModule({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<AppStatusFilter>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [onboardingApp, setOnboardingApp] = useState<Application | null>(null);

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { applications: rows } = await listCreatorApplications({ data: { token } });
      setApplications(rows as Application[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleApprove(id: string) {
    setBusyId(id);
    try {
      const token = await adminUser.getIdToken();
      await approveCreatorApplication({ data: { token, applicationId: id } });
      setApplications(
        (prev) =>
          prev?.map((a) => (a.id === id ? { ...a, status: "approved", rejectionReason: null } : a)) ?? null,
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleReject(id: string) {
    if (!rejectReason.trim()) return;
    setBusyId(id);
    try {
      const token = await adminUser.getIdToken();
      await rejectCreatorApplication({ data: { token, applicationId: id, reason: rejectReason } });
      setApplications(
        (prev) =>
          prev?.map((a) => (a.id === id ? { ...a, status: "rejected", rejectionReason: rejectReason.trim() } : a)) ??
          null,
      );
      setRejectingId(null);
      setRejectReason("");
    } finally {
      setBusyId(null);
    }
  }

  async function handleReopen(id: string) {
    setBusyId(id);
    try {
      const token = await adminUser.getIdToken();
      await reopenCreatorApplication({ data: { token, applicationId: id } });
      setApplications(
        (prev) => prev?.map((a) => (a.id === id ? { ...a, status: "pending", rejectionReason: null } : a)) ?? null,
      );
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    if (!applications) return [];
    const q = query.trim().toLowerCase();
    return applications.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      const examMatch = (a.mentorship.examsTaught ?? []).some(
        (exam) => exam.toLowerCase().includes(q) || (EXAM_LABELS[exam] ?? "").toLowerCase().includes(q),
      );
      if (
        q &&
        !a.personal.fullName.toLowerCase().includes(q) &&
        !a.mentorship.batchTitle.toLowerCase().includes(q) &&
        !a.credentials.institution.toLowerCase().includes(q) &&
        !examMatch
      )
        return false;
      return true;
    });
  }, [applications, query, statusFilter]);

  const pendingCount = applications?.filter((a) => a.status === "pending").length ?? 0;

  return (
    <div>
      <ModuleHeader title="Mentor Applications" subtitle="Review creator applications from the public onboarding form." />

      {applications && pendingCount > 0 && (
        <div className="clay-inset mb-4 flex items-center gap-2 rounded-2xl bg-[var(--sky-soft)]/50 px-4 py-3 text-sm text-foreground/70">
          <UserPlus className="h-4 w-4 shrink-0" />
          <p>
            <strong>{pendingCount}</strong> application{pendingCount !== 1 ? "s" : ""} awaiting review.
          </p>
        </div>
      )}

      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, institution, batch, or exam (NEET/JEE/CUET/IPMAT)…"
              className="clay-inset w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {(["pending", "approved", "rejected", "all"] as AppStatusFilter[]).map((f) => (
              <FilterChip key={f} active={statusFilter === f} onClick={() => setStatusFilter(f)}>
                {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
              </FilterChip>
            ))}
          </div>
        </div>

        {status === "loading" ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="clay-inset h-48 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load applications." onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState
            message={applications && applications.length > 0 ? "No applications match your filters." : "No applications yet."}
          />
        ) : (
          <ul className="space-y-4">
            {filtered.map((app) => (
              <li key={app.id} className="clay-inset rounded-2xl p-4 sm:p-5">
                {/* Header row */}
                                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-display text-base font-bold text-foreground">
                      {app.verification.verifiedUserTag ?? app.personal.fullName}
                    </p>
                    {app.verification.verifiedUserTag && (
                      <p className="text-xs text-foreground/40">Real name: {app.personal.fullName}</p>
                    )}
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-foreground/50">
                      <Calendar className="h-3 w-3" />
                      Applied {formatDate(app.submittedAt)}
                    </p>
                  </div>
                  <StatusPill status={app.status} />
                </div>

                {/* Contact */}
                <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-foreground/60">
                  <a href={`mailto:${app.personal.email}`} className="inline-flex items-center gap-1 text-[var(--sky-deep)] hover:underline">
                    <Mail className="h-3 w-3" />
                    {app.personal.email}
                  </a>
                  <a href={`tel:${app.personal.mobileNumber}`} className="inline-flex items-center gap-1 text-[var(--sky-deep)] hover:underline">
                    <Phone className="h-3 w-3" />
                    {app.personal.mobileNumber}
                  </a>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" />
                    {app.personal.city}
                  </span>
                </div>

                {/* Credentials + mentorship intent */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="clay px-3.5 py-2.5">
                    <p className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      <Building2 className="h-3 w-3" />
                      Institution
                    </p>
                    <p className="truncate text-sm font-semibold text-foreground">{app.credentials.institution}</p>
                    <p className="text-xs text-foreground/50">
                      {app.credentials.yearOfStudy} · {app.credentials.examRank}
                    </p>
                  </div>
                  <div className="clay px-3.5 py-2.5">
                    <p className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      <GraduationCap className="h-3 w-3" />
                      Proposed batch
                    </p>
                    <p className="truncate text-sm font-semibold text-foreground">{app.mentorship.batchTitle}</p>
                    <p className="text-xs text-foreground/50">
                      {app.mentorship.targetCategory} · {app.mentorship.pricingTier}
                    </p>
                  </div>
                </div>

                {/* Exams applied to mentor for */}
                {app.mentorship.examsTaught && app.mentorship.examsTaught.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                      Mentoring for:
                    </span>
                    {app.mentorship.examsTaught.map((exam) => (
                      <span
                        key={exam}
                        className="rounded-full bg-[var(--sky-deep)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white"
                      >
                        {EXAM_LABELS[exam] ?? exam}
                      </span>
                    ))}
                  </div>
                )}

                {/* Social links */}
                {app.socialLinks.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {app.socialLinks.map((l, i) => {
                      const Icon = socialIcon(l.platform);
                      const href = /^https?:\/\//i.test(l.url) ? l.url : `https://${l.url}`;
                      return (
                        <a
                          key={i}
                          href={href}
                          target="_blank"
                          rel="noreferrer"
                          className="clay-chip inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-foreground/70 transition-colors duration-200 hover:text-[var(--sky-deep)]"
                        >
                          <Icon className="h-3 w-3" />
                          {l.platform}
                        </a>
                      );
                    })}
                  </div>
                )}

                {/* Rejection reason, if any */}
                {app.status === "rejected" && app.rejectionReason && (
                  <div className="clay-inset mt-3 rounded-xl bg-[var(--coral-soft)]/30 px-4 py-3">
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-foreground/40">
                      Rejection reason
                    </p>
                    <p className="text-sm text-foreground/80">{app.rejectionReason}</p>
                  </div>
                )}

                {/* Actions */}
                {rejectingId === app.id ? (
                  <div className="mt-3 space-y-2">
                    <textarea
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Explain why this application is being rejected…"
                      rows={2}
                      className="clay-inset w-full rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleReject(app.id)}
                        disabled={busyId === app.id || !rejectReason.trim()}
                        className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200 disabled:opacity-50"
                      >
                        {busyId === app.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ThumbsDown className="h-3.5 w-3.5" />}
                        Confirm rejection
                      </button>
                      <button
                        onClick={() => {
                          setRejectingId(null);
                          setRejectReason("");
                        }}
                        className="clay-btn-ghost rounded-full px-4 py-2 text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {app.status !== "approved" && (
                      <button
                        onClick={() => handleApprove(app.id)}
                        disabled={busyId === app.id}
                        className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200 disabled:opacity-50"
                      >
                        {busyId === app.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ThumbsUp className="h-3.5 w-3.5" />}
                        Approve
                      </button>
                    )}
                    {app.status !== "rejected" && (
                      <button
                        onClick={() => setRejectingId(app.id)}
                        disabled={busyId === app.id}
                        className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200 disabled:opacity-50"
                      >
                        <ThumbsDown className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    )}
                    {app.status !== "pending" && (
                      <button
                        onClick={() => handleReopen(app.id)}
                        disabled={busyId === app.id}
                        className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200 disabled:opacity-50"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Reopen
                      </button>
                    )}
                      {app.status === "approved" && (
                      <>
                        <CopyLinkButton applicationId={app.id} />
                        <button
                          onClick={() => setOnboardingApp(app)}
                          className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          View onboarding details
                        </button>
                      </>
                    )}
                  </div>
                )}

                {app.status === "approved" && (
                  <VerificationChecklist
                    app={app}
                    adminUser={adminUser}
                    onUpdated={(verification) =>
                      setApplications((prev) => prev?.map((a) => (a.id === app.id ? { ...a, verification } : a)) ?? null)
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {onboardingApp && (
        <OnboardingDetailsDrawer
          applicationId={onboardingApp.id}
          examsTaughtHint={onboardingApp.mentorship.examsTaught ?? []}
          adminUser={adminUser}
          onClose={() => setOnboardingApp(null)}
        />
      )}
    </div>
  );
}

function StatusPill({ status }: { status: ApplicationStatus }) {
  const styles: Record<ApplicationStatus, string> = {
    pending: "bg-[var(--sky-soft)] text-foreground",
    approved: "bg-[var(--mint-soft)] text-foreground",
    rejected: "bg-[var(--coral-soft)]/60 text-foreground",
  };
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${styles[status]}`}>
      {status}
    </span>
  );
}

function VerificationChecklist({
  app,
  adminUser,
  onUpdated,
}: {
  app: Application;
  adminUser: { getIdToken: () => Promise<string> };
  onUpdated: (verification: Application["verification"]) => void;
}) {
  const [agreementDone, setAgreementDone] = useState(app.verification.agreementDone);
  const [userVerified, setUserVerified] = useState(app.verification.userVerified);
  const [saving, setSaving] = useState(false);

  const isFullyVerified = app.verification.agreementDone && app.verification.userVerified && app.verification.verifiedUserTag;

  async function save(nextAgreementDone: boolean, nextUserVerified: boolean) {
    setSaving(true);
    try {
      const token = await adminUser.getIdToken();
      const result = await updateApplicationVerification({
        data: { token, applicationId: app.id, agreementDone: nextAgreementDone, userVerified: nextUserVerified },
      });
      onUpdated({
        agreementDone: nextAgreementDone,
        userVerified: nextUserVerified,
        verifiedUserTag: result.verifiedUserTag,
        verifiedAt: result.verifiedUserTag ? new Date().toISOString() : null,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="clay-inset mt-3 space-y-2.5 rounded-2xl p-4">
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-foreground/50">
        <ShieldCheck className="h-3.5 w-3.5" />
        Verification checklist
      </p>

      <label className="flex items-center gap-2.5 text-sm text-foreground/80">
        <input
          type="checkbox"
          checked={agreementDone}
          disabled={saving}
          onChange={(e) => {
            setAgreementDone(e.target.checked);
            save(e.target.checked, userVerified);
          }}
        />
        Agreement done (signed live on the Google Meet call)
      </label>

      <label className="flex items-center gap-2.5 text-sm text-foreground/80">
        <input
          type="checkbox"
          checked={userVerified}
          disabled={saving}
          onChange={(e) => {
            setUserVerified(e.target.checked);
            save(agreementDone, e.target.checked);
          }}
        />
        User identity verified
      </label>

      {isFullyVerified && (
        <div className="clay-inset flex items-center gap-2 rounded-xl bg-[var(--mint-soft)]/40 px-3 py-2">
          <BadgeCheck className="h-4 w-4 shrink-0 text-[var(--sky-deep)]" />
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-wide text-foreground/50">Verified user tag</p>
            <p className="truncate font-mono text-sm font-semibold text-foreground">{app.verification.verifiedUserTag}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Module: Support Tickets — 4 tabs: Student / Mentor / Promoter / Callback ──
type AdminTicket = {
  id: string;
  uid: string;
  studentName: string;
  studentEmail: string | null;
  studentMobile: string | null;
  subject: string;
  message: string;
  status: string;
  source: { type: "platform" } | { type: "bundle" | "mentorship"; itemTitle: string };
  adminReply: string | null;
  rating: number | null;
  createdAt: string | null;
  repliedAt: string | null;
};

type AdminMentorTicket = {
  id: string;
  mentorId: string;
  mentorName: string;
  category: string;
  message: string;
  status: string;
  adminResponse: string | null;
  respondedAt: string | null;
  createdAt: string | null;
};

type AdminPromoterTicket = {
  id: string;
  promoterId: string;
  promoterName: string;
  subject: string;
  category: string;
  description: string;
  status: string;
  adminResponse: string | null;
  respondedAt: string | null;
  createdAt: string | null;
};

type CallbackRequest = {
  id: string;
  studentName: string;
  mobileNumber: string;
  examTrack: string;
  academicClass: string;
  discussionTopic: string;
  status: "pending" | "contacted";
  requestedAt: string | null;
  contactedAt: string | null;
};

type SourceFilter = "all" | "platform" | "bundle" | "mentorship";
type StatusFilter = "all" | "open" | "resolved";
function StudentTicketsPanel({
  adminUser,
  initialTicketId,
}: {
  adminUser: { getIdToken: () => Promise<string> };
  initialTicketId?: string;
}) {
  const [tickets, setTickets] = useState<AdminTicket[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(initialTicketId ? "all" : "open");
  const [highlightedId, setHighlightedId] = useState<string | null>(initialTicketId ?? null);
  const ticketRefs = useRef<Record<string, HTMLLIElement | null>>({});

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { tickets: rows } = await listAllTicketsAdmin({ data: { token } });
      setTickets(rows as AdminTicket[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!initialTicketId || !tickets) return;
    const exists = tickets.some((t) => t.id === initialTicketId);
    if (!exists) return;
    setQuery("");
    setSourceFilter("all");
    setStatusFilter("all");
    setHighlightedId(initialTicketId);
    const el = ticketRefs.current[initialTicketId];
    if (el) requestAnimationFrame(() => el.scrollIntoView({ behavior: "smooth", block: "center" }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTicketId, tickets]);

  const filtered = useMemo(() => {
    if (!tickets) return [];
    const q = query.trim().toLowerCase();
    return tickets.filter((t) => {
      if (sourceFilter !== "all" && t.source.type !== sourceFilter) return false;
      if (statusFilter !== "all" && (statusFilter === "resolved") !== (t.status === "resolved")) return false;
      if (q && !(t.studentName.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [tickets, query, sourceFilter, statusFilter]);

  const openCount = tickets?.filter((t) => t.status !== "resolved").length ?? 0;

  return (
    <div>
      <h1 className="mb-5 font-bold">Student tickets</h1>
      {tickets && openCount > 0 && (
        <div className="clay-inset mb-4 flex items-center gap-2 rounded-2xl bg-[var(--coral-soft)]/30 px-4 py-3 text-sm text-foreground/70">
          <MessageSquareText className="h-4 w-4 shrink-0" />
          <p>
            <strong>{openCount}</strong> ticket{openCount !== 1 ? "s" : ""} still open.
          </p>
        </div>
      )}

      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by student or subject…"
              className="clay-inset w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", "platform", "bundle", "mentorship"] as SourceFilter[]).map((f) => (
              <FilterChip key={f} active={sourceFilter === f} onClick={() => setSourceFilter(f)}>
                {f === "all" ? "All sources" : f === "platform" ? "Platform" : f === "bundle" ? "Test series" : "Mentorship"}
              </FilterChip>
            ))}
            <span className="mx-1 hidden text-foreground/20 sm:inline">|</span>
            {(["all", "open", "resolved"] as StatusFilter[]).map((f) => (
              <FilterChip key={f} active={statusFilter === f} onClick={() => setStatusFilter(f)}>
                {f === "all" ? "All statuses" : f === "open" ? "Open" : "Resolved"}
              </FilterChip>
            ))}
          </div>
        </div>

        {status === "loading" ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="clay-inset h-32 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load tickets." onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState message={tickets && tickets.length > 0 ? "No tickets match your filters." : "No tickets filed yet."} />
        ) : (
          <ul className="space-y-3">
            {filtered.map((t) => (
              <AdminTicketCard
                key={t.id}
                ticket={t}
                adminUser={adminUser}
                highlighted={highlightedId === t.id}
                onCardRef={(el) => {
                  ticketRefs.current[t.id] = el;
                }}
                onReplied={(reply) => {
                  setTickets(
                    (prev) => prev?.map((row) => (row.id === t.id ? { ...row, adminReply: reply, status: "resolved" } : row)) ?? null,
                  );
                  if (highlightedId === t.id) setHighlightedId(null);
                }}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function AdminTicketCard({
  ticket,
  adminUser,
  highlighted,
  onCardRef,
  onReplied,
}: {
  ticket: AdminTicket;
  adminUser: { getIdToken: () => Promise<string> };
  highlighted?: boolean;
  onCardRef?: (el: HTMLLIElement | null) => void;
  onReplied: (reply: string) => void;
}) {
  const [replyDraft, setReplyDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [showReplyBox, setShowReplyBox] = useState(Boolean(highlighted) && ticket.status !== "resolved");

  async function sendReply() {
    if (!replyDraft.trim()) return;
    setSending(true);
    try {
      const token = await adminUser.getIdToken();
      await replyToTicket({ data: { token, ticketId: ticket.id, reply: replyDraft } });
      onReplied(replyDraft.trim());
      setReplyDraft("");
      setShowReplyBox(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <li
      ref={onCardRef}
      className={`clay-inset rounded-2xl p-4 transition-shadow duration-300 ${highlighted ? "ring-2 ring-[var(--sky-deep)]" : ""}`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <SourceBadge itemType={ticket.source.type} itemTitle={ticket.source.type !== "platform" ? ticket.source.itemTitle : undefined} />
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              ticket.status === "resolved" ? "bg-[var(--mint-soft)] text-foreground" : "bg-[var(--coral-soft)]/60 text-foreground"
            }`}
          >
            {ticket.status}
          </span>
        </div>
        <span className="text-xs text-foreground/40">{formatDateTime(ticket.createdAt)}</span>
      </div>

      <p className="text-sm font-semibold text-foreground">{ticket.subject}</p>
      <p className="mt-1 text-sm text-foreground/70">{ticket.message}</p>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-foreground/60">
        <span className="font-semibold text-foreground">{ticket.studentName}</span>
        {ticket.studentEmail && (
          <a href={`mailto:${ticket.studentEmail}`} className="inline-flex items-center gap-1 text-[var(--sky-deep)] hover:underline">
            <Mail className="h-3 w-3" />
            {ticket.studentEmail}
          </a>
        )}
        {ticket.studentMobile && (
          <a href={`tel:${ticket.studentMobile}`} className="inline-flex items-center gap-1 text-[var(--sky-deep)] hover:underline">
            <Phone className="h-3 w-3" />
            {ticket.studentMobile}
          </a>
        )}
        {!ticket.studentEmail && !ticket.studentMobile && (
          <span className="italic text-foreground/35">No contact details on file (filed before this was tracked)</span>
        )}
      </div>

      {ticket.adminReply ? (
        <div className="clay-inset mt-3 rounded-xl px-4 py-3">
          <div className="mb-1 flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wide text-foreground/40">Your reply</p>
            {ticket.rating ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-foreground/60">
                <Star className="h-3 w-3 fill-[var(--sky-deep)] text-[var(--sky-deep)]" />
                Rated {ticket.rating}/5
              </span>
            ) : (
              <span className="text-[10px] text-foreground/35">Awaiting student rating</span>
            )}
          </div>
          <p className="text-sm text-foreground/80">{ticket.adminReply}</p>
        </div>
      ) : showReplyBox ? (
        <div className="mt-3 space-y-2">
          <textarea
            value={replyDraft}
            onChange={(e) => setReplyDraft(e.target.value)}
            placeholder="Write a reply to the student…"
            rows={3}
            autoFocus={highlighted}
            className="clay-inset w-full rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              onClick={sendReply}
              disabled={sending || !replyDraft.trim()}
              className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200 disabled:opacity-50"
            >
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Send reply & resolve
            </button>
            <button onClick={() => setShowReplyBox(false)} className="clay-btn-ghost rounded-full px-4 py-2 text-xs font-semibold">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setShowReplyBox(true)}
          className="clay-btn-ghost mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition-transform duration-200"
        >
          <MessageSquareText className="h-3.5 w-3.5" />
          Reply to student
        </button>
      )}
    </li>
  );
}

// ─── B) Mentor tickets ────────────────────────────────────────────────────
function MentorTicketsPanel({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [tickets, setTickets] = useState<AdminMentorTicket[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [openOnly,setOpenOnly]=useState(true);
  const [query, setQuery] = useState("");

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { tickets: rows } = await listAllMentorTickets({ data: { token } });
      setTickets(rows as AdminMentorTicket[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    if (!tickets) return [];
    const q = query.trim().toLowerCase();
    const visible = openOnly ? tickets.filter(t=>t.status!=="Resolved") : tickets;
    if (!q) return visible;
    return visible.filter((t) => t.mentorName.toLowerCase().includes(q) || t.category.toLowerCase().includes(q));
  }, [tickets, query, openOnly]);

  const openCount = tickets?.filter((t) => t.status !== "Resolved").length ?? 0;

  return (
    <div>
      <h1 className="mb-5 font-bold">Mentor tickets</h1>
      {tickets && openCount > 0 && (
        <div className="clay-inset mb-4 flex items-center gap-2 rounded-2xl bg-[var(--coral-soft)]/30 px-4 py-3 text-sm text-foreground/70">
          <MessageSquareText className="h-4 w-4 shrink-0" />
          <p>
            <strong>{openCount}</strong> mentor ticket{openCount !== 1 ? "s" : ""} not yet resolved.
          </p>
        </div>
      )}
      <div className="clay p-5 sm:p-6">
        <div className="relative mb-4 w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by mentor or category…"
            className="clay-inset w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
          />
        </div>

        <div className="mb-4 flex gap-2">
          <FilterChip active={openOnly} onClick={()=>setOpenOnly(true)}>Unresolved</FilterChip>
          <FilterChip active={!openOnly} onClick={()=>setOpenOnly(false)}>All tickets</FilterChip>
        </div>
        {status === "loading" ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="clay-inset h-28 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load mentor tickets." onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState message={tickets && tickets.length > 0 ? "No tickets match your search." : "No mentor tickets filed yet."} />
        ) : (
          <ul className="space-y-3">
            {filtered.map((t) => (
              <MentorTicketCard
                key={t.id}
                ticket={t}
                adminUser={adminUser}
                onResolved={(response, newStatus) =>
                  setTickets(
                    (prev) => prev?.map((row) => (row.id === t.id ? { ...row, adminResponse: response, status: newStatus } : row)) ?? null,
                  )
                }
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MentorTicketCard({
  ticket,
  adminUser,
  onResolved,
}: {
  ticket: AdminMentorTicket;
  adminUser: { getIdToken: () => Promise<string> };
  onResolved: (response: string, status: string) => void;
}) {
  const [replyDraft, setReplyDraft] = useState(ticket.adminResponse ?? "");
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [sending, setSending] = useState(false);

  async function sendReply(status: "In Progress" | "Resolved") {
    if (!replyDraft.trim()) return;
    setSending(true);
    try {
      const token = await adminUser.getIdToken();
      await respondToMentorTicket({ data: { token, ticketId: ticket.id, adminResponse: replyDraft, status } });
      onResolved(replyDraft.trim(), status);
      setShowReplyBox(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <li className="clay-inset rounded-2xl p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[var(--sky-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground">
            {ticket.category}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              ticket.status === "Resolved"
                ? "bg-[var(--mint-soft)] text-foreground"
                : ticket.status === "In Progress"
                  ? "bg-[var(--sky-soft)] text-foreground"
                  : "bg-[var(--coral-soft)]/60 text-foreground"
            }`}
          >
            {ticket.status}
          </span>
        </div>
        <span className="text-xs text-foreground/40">{formatDateTime(ticket.createdAt)}</span>
      </div>

      <p className="text-sm font-semibold text-foreground">{ticket.mentorName}</p>
      <p className="mt-1 text-sm text-foreground/70">{ticket.message}</p>

      {ticket.adminResponse && !showReplyBox ? (
        <div className="clay-inset mt-3 rounded-xl px-4 py-3">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-foreground/40">Your response</p>
          <p className="text-sm text-foreground/80">{ticket.adminResponse}</p>
          <button
            onClick={() => setShowReplyBox(true)}
            className="mt-2 text-xs font-semibold text-[var(--sky-deep)] hover:underline"
          >
            Edit response
          </button>
        </div>
      ) : showReplyBox || !ticket.adminResponse ? (
        <div className="mt-3 space-y-2">
          {!showReplyBox && (
            <button
              onClick={() => setShowReplyBox(true)}
              className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Respond
            </button>
          )}
          {showReplyBox && (
            <>
              <textarea
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                placeholder="Write a response to the mentor…"
                rows={3}
                className="clay-inset w-full rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => sendReply("Resolved")}
                  disabled={sending || !replyDraft.trim()}
                  className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Send & mark resolved
                </button>
                <button
                  onClick={() => sendReply("In Progress")}
                  disabled={sending || !replyDraft.trim()}
                  className="clay-btn-ghost rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  Send & keep in progress
                </button>
                <button onClick={() => setShowReplyBox(false)} className="text-xs font-semibold text-foreground/50 hover:text-foreground/70">
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </li>
  );
}

// ─── C) Promoter tickets ──────────────────────────────────────────────────
function PromoterTicketsPanel({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [tickets, setTickets] = useState<AdminPromoterTicket[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [openOnly,setOpenOnly]=useState(true);
  const [query, setQuery] = useState("");

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { tickets: rows } = await listAllPromoterTicketsAdmin({ data: { token } });
      setTickets(rows as AdminPromoterTicket[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    if (!tickets) return [];
    const q = query.trim().toLowerCase();
    const visible = openOnly ? tickets.filter(t=>t.status!=="resolved") : tickets;
    if (!q) return visible;
    return visible.filter(
      (t) => t.promoterName.toLowerCase().includes(q) || t.subject.toLowerCase().includes(q) || t.category.toLowerCase().includes(q),
    );
  }, [tickets, query, openOnly]);

  const openCount = tickets?.filter((t) => t.status !== "resolved").length ?? 0;

  return (
    <div>
      <h1 className="mb-5 font-bold">Promoter tickets</h1>
      {tickets && openCount > 0 && (
        <div className="clay-inset mb-4 flex items-center gap-2 rounded-2xl bg-[var(--coral-soft)]/30 px-4 py-3 text-sm text-foreground/70">
          <MessageSquareText className="h-4 w-4 shrink-0" />
          <p>
            <strong>{openCount}</strong> promoter ticket{openCount !== 1 ? "s" : ""} not yet resolved.
          </p>
        </div>
      )}
      <div className="clay p-5 sm:p-6">
        <div className="relative mb-4 w-full sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/30" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by promoter, subject, or category…"
            className="clay-inset w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
          />
        </div>

        <div className="mb-4 flex gap-2">
          <FilterChip active={openOnly} onClick={()=>setOpenOnly(true)}>Unresolved</FilterChip>
          <FilterChip active={!openOnly} onClick={()=>setOpenOnly(false)}>All tickets</FilterChip>
        </div>
        {status === "loading" ? (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="clay-inset h-28 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load promoter tickets." onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState message={tickets && tickets.length > 0 ? "No tickets match your search." : "No promoter tickets filed yet."} />
        ) : (
          <ul className="space-y-3">
            {filtered.map((t) => (
              <PromoterTicketCard
                key={t.id}
                ticket={t}
                adminUser={adminUser}
                onResolved={(response, newStatus) =>
                  setTickets(
                    (prev) => prev?.map((row) => (row.id === t.id ? { ...row, adminResponse: response, status: newStatus } : row)) ?? null,
                  )
                }
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function PromoterTicketCard({
  ticket,
  adminUser,
  onResolved,
}: {
  ticket: AdminPromoterTicket;
  adminUser: { getIdToken: () => Promise<string> };
  onResolved: (response: string, status: string) => void;
}) {
  const [replyDraft, setReplyDraft] = useState(ticket.adminResponse ?? "");
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [sending, setSending] = useState(false);

  async function sendReply(status: "in_progress" | "resolved") {
    if (!replyDraft.trim()) return;
    setSending(true);
    try {
      const token = await adminUser.getIdToken();
        await respondToPromoterTicket({ data: { token, ticketId: ticket.id, adminResponse: replyDraft, status: status === "resolved" ? "Resolved" : "In Progress" } });      onResolved(replyDraft.trim(), status);
      setShowReplyBox(false);
    } finally {
      setSending(false);
    }
  }

  return (
    <li className="clay-inset rounded-2xl p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full bg-[var(--mint-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground">
            {ticket.category}
          </span>
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
              ticket.status === "resolved"
                ? "bg-[var(--mint-soft)] text-foreground"
                : ticket.status === "in_progress"
                  ? "bg-[var(--sky-soft)] text-foreground"
                  : "bg-[var(--coral-soft)]/60 text-foreground"
            }`}
          >
            {ticket.status.replace("_", " ")}
          </span>
        </div>
        <span className="text-xs text-foreground/40">{formatDateTime(ticket.createdAt)}</span>
      </div>

      <p className="text-sm font-semibold text-foreground">{ticket.promoterName}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground/80">{ticket.subject}</p>
      <p className="mt-1 text-sm text-foreground/70">{ticket.description}</p>

      {ticket.adminResponse && !showReplyBox ? (
        <div className="clay-inset mt-3 rounded-xl px-4 py-3">
          <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-foreground/40">Your response</p>
          <p className="text-sm text-foreground/80">{ticket.adminResponse}</p>
          <button onClick={() => setShowReplyBox(true)} className="mt-2 text-xs font-semibold text-[var(--sky-deep)] hover:underline">
            Edit response
          </button>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          {!showReplyBox && (
            <button
              onClick={() => setShowReplyBox(true)}
              className="clay-btn-ghost inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold"
            >
              <MessageSquareText className="h-3.5 w-3.5" />
              Respond
            </button>
          )}
          {showReplyBox && (
            <>
              <textarea
                value={replyDraft}
                onChange={(e) => setReplyDraft(e.target.value)}
                placeholder="Write a response to the promoter…"
                rows={3}
                className="clay-inset w-full rounded-2xl px-4 py-3 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => sendReply("resolved")}
                  disabled={sending || !replyDraft.trim()}
                  className="clay-btn inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  Send & mark resolved
                </button>
                <button
                  onClick={() => sendReply("in_progress")}
                  disabled={sending || !replyDraft.trim()}
                  className="clay-btn-ghost rounded-full px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  Send & keep in progress
                </button>
                <button onClick={() => setShowReplyBox(false)} className="text-xs font-semibold text-foreground/50 hover:text-foreground/70">
                  Cancel
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

// ─── D) Call back requests (from edurack.in/contact) ──────────────────────
function CallbackRequestsPanel({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [requests, setRequests] = useState<CallbackRequest[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "contacted">("pending");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const { requests: rows } = await listCallbackRequestsAdmin({ data: { token } });
      setRequests(rows as CallbackRequest[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function toggleContacted(id: string, contacted: boolean) {
    setBusyId(id);
    try {
      const token = await adminUser.getIdToken();
      await markCallbackRequestContacted({ data: { token, requestId: id, contacted } });
      setRequests(
        (prev) =>
          prev?.map((r) =>
            r.id === id ? { ...r, status: contacted ? "contacted" : "pending", contactedAt: contacted ? new Date().toISOString() : null } : r,
          ) ?? null,
      );
    } finally {
      setBusyId(null);
    }
  }

  const filtered = useMemo(() => {
    if (!requests) return [];
    const q = query.trim().toLowerCase();
    return requests.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (q && !(r.studentName.toLowerCase().includes(q) || r.mobileNumber.includes(q))) return false;
      return true;
    });
  }, [requests, query, statusFilter]);

  const pendingCount = requests?.filter((r) => r.status === "pending").length ?? 0;

  return (
    <div>
      <h1 className="mb-5 font-bold">Callback requests</h1>
      {requests && pendingCount > 0 && (
        <div className="clay-inset mb-4 flex items-center gap-2 rounded-2xl bg-[var(--sky-soft)]/50 px-4 py-3 text-sm text-foreground/70">
          <PhoneCall className="h-4 w-4 shrink-0" />
          <p>
            <strong>{pendingCount}</strong> call back request{pendingCount !== 1 ? "s" : ""} waiting.
          </p>
        </div>
      )}
      <div className="clay p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground/30" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or mobile number…"
              className="clay-inset w-full rounded-2xl py-2.5 pl-10 pr-4 text-sm text-foreground placeholder:text-foreground/40 focus:outline-none"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {(["pending", "contacted", "all"] as const).map((f) => (
              <FilterChip key={f} active={statusFilter === f} onClick={() => setStatusFilter(f)}>
                {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
              </FilterChip>
            ))}
          </div>
        </div>

        {status === "loading" ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="clay-inset h-20 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load callback requests." onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyState message={requests && requests.length > 0 ? "No requests match your filters." : "No callback requests yet."} />
        ) : (
          <ul className="space-y-2">
            {filtered.map((r) => (
              <li key={r.id} className="clay-inset rounded-2xl px-4 py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-foreground">{r.studentName}</p>
                    <a href={`tel:${r.mobileNumber}`} className="inline-flex items-center gap-1 text-xs text-[var(--sky-deep)] hover:underline">
                      <Phone className="h-3 w-3" />
                      {r.mobileNumber}
                    </a>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                      r.status === "contacted" ? "bg-[var(--mint-soft)] text-foreground" : "bg-[var(--sky-soft)] text-foreground"
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-foreground/60">
                  <span className="clay-chip px-2.5 py-1">{r.examTrack}</span>
                  <span className="clay-chip px-2.5 py-1">{r.academicClass}</span>
                  <span className="clay-chip px-2.5 py-1">{r.discussionTopic}</span>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2">
                  <p className="text-[11px] text-foreground/40">
                    Requested {formatDateTime(r.requestedAt)}
                    {r.contactedAt && ` · Contacted ${formatDateTime(r.contactedAt)}`}
                  </p>
                  <button
                    onClick={() => toggleContacted(r.id, r.status !== "contacted")}
                    disabled={busyId === r.id}
                    className="clay-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    {busyId === r.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : r.status === "contacted" ? (
                      <RefreshCw className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {r.status === "contacted" ? "Mark pending" : "Mark contacted"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ─── Module: Danger Zone — cascade-safe deletion ────────────────────────────
type DeletableBundle = { id: string; title: string; track: string; testCount: number; purchaseCount: number };
type DeletableTestCore = { id: string; name: string; bundleTitle: string; questionCount: number; attemptCount: number };

function DangerZoneModule({ adminUser }: { adminUser: { getIdToken: () => Promise<string> } }) {
  const [tab, setTab] = useState<"bundles" | "tests">("bundles");
  const [bundles, setBundles] = useState<DeletableBundle[] | null>(null);
  const [testCores, setTestCores] = useState<DeletableTestCore[] | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [target, setTarget] = useState<{ kind: "bundle" | "test"; id: string; label: string } | null>(null);

  async function load() {
    setStatus("loading");
    try {
      const token = await adminUser.getIdToken();
      const [{ bundles: b }, { testCores: t }] = await Promise.all([
        listBundlesForDeletion({ data: { token } }),
        listTestCoresForDeletion({ data: { token } }),
      ]);
      setBundles(b as DeletableBundle[]);
      setTestCores(t as DeletableTestCore[]);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function confirmDelete() {
    if (!target) return;
    const token = await adminUser.getIdToken();
    if (target.kind === "bundle") {
      await deleteBundle({ data: { token, bundleId: target.id } });
      setBundles((prev) => prev?.filter((b) => b.id !== target.id) ?? null);
    } else {
      await deleteTestCore({ data: { token, testId: target.id } });
      setTestCores((prev) => prev?.filter((t) => t.id !== target.id) ?? null);
    }
    setTarget(null);
  }

  return (
    <div>
      <ModuleHeader
        title="Danger Zone"
        subtitle="Permanently delete bundles and test series — every dependent record goes with them."
      />

      <div className="clay-inset mb-4 flex items-start gap-2 rounded-2xl bg-[var(--coral-soft)]/30 px-4 py-3 text-sm text-foreground/70">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          Deleting a bundle removes every test, question, purchase, and student attempt tied to it.
          This cannot be undone. Deleting a test series removes its questions and every student's
          attempts on it.
        </p>
      </div>

      <div className="mb-4 flex gap-2">
        <FilterChip active={tab === "bundles"} onClick={() => setTab("bundles")}>
          Bundles {bundles ? `(${bundles.length})` : ""}
        </FilterChip>
        <FilterChip active={tab === "tests"} onClick={() => setTab("tests")}>
          Test Series {testCores ? `(${testCores.length})` : ""}
        </FilterChip>
      </div>

      <div className="clay p-5 sm:p-6">
        {status === "loading" ? (
          <div className="space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="clay-inset h-16 animate-pulse rounded-2xl bg-foreground/5" />
            ))}
          </div>
        ) : status === "error" ? (
          <ErrorState message="Couldn't load deletable items." onRetry={load} />
        ) : tab === "bundles" ? (
          !bundles || bundles.length === 0 ? (
            <EmptyState message="No bundles exist." />
          ) : (
            <ul className="space-y-2">
              {bundles.map((b) => (
                <li key={b.id} className="clay-inset flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{b.title}</p>
                    <p className="text-xs text-foreground/50">
                      {b.track || "No track"} · {b.testCount} test{b.testCount !== 1 ? "s" : ""} ·{" "}
                      {b.purchaseCount} purchase{b.purchaseCount !== 1 ? "s" : ""}
                    </p>
                  </div>
                  <button
                    onClick={() => setTarget({ kind: "bundle", id: b.id, label: b.title })}
                    className="clay-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-destructive transition-transform duration-200"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          )
        ) : !testCores || testCores.length === 0 ? (
          <EmptyState message="No test series exist." />
        ) : (
          <ul className="space-y-2">
            {testCores.map((t) => (
              <li key={t.id} className="clay-inset flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{t.name}</p>
                  <p className="text-xs text-foreground/50">
                    {t.bundleTitle} · {t.questionCount} question{t.questionCount !== 1 ? "s" : ""} ·{" "}
                    {t.attemptCount} attempt{t.attemptCount !== 1 ? "s" : ""}
                  </p>
                </div>
                <button
                  onClick={() => setTarget({ kind: "test", id: t.id, label: t.name })}
                  className="clay-btn-ghost inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold text-destructive transition-transform duration-200"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {target && (
        <ConfirmDeleteDialog
          label={target.label}
          kind={target.kind}
          onCancel={() => setTarget(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}

function ConfirmDeleteDialog({
  label,
  kind,
  onCancel,
  onConfirm,
}: {
  label: string;
  kind: "bundle" | "test";
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const matches = typed.trim().length > 0 && typed.trim() === label.trim();

  async function handleConfirm() {
    if (!matches || deleting) return;
    setDeleting(true);
    setError("");
    try {
      await onConfirm();
    } catch {
      setError("Couldn’t confirm deletion. Close this dialog and refresh the list before trying again.");
      setTyped("");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AlertDialog open onOpenChange={open => { if (!open && !deleting) onCancel(); }}>
      <AlertDialogContent className="max-h-[90dvh] w-[92vw] max-w-md overflow-y-auto rounded-2xl bg-white p-6 [overflow-wrap:anywhere]">
        <div className="mb-4 flex items-center gap-2">
          <div className="clay-inset grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--coral-soft)]/40">
            <AlertCircle className="h-5 w-5 text-foreground/70" />
          </div>
          <div>
            <AlertDialogTitle className="font-display text-base font-bold text-foreground">
              Delete this {kind === "bundle" ? "bundle" : "test series"}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-slate-600">This action is permanent and cannot be undone.</AlertDialogDescription>
          </div>
        </div>

        <p className="mb-3 text-sm text-foreground/70">
          Type <strong className="text-foreground">{label}</strong> below to confirm.
        </p>
        <input
          aria-label="Type the item name to confirm"
          disabled={deleting || !!error}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={label}
          className="clay-inset w-full rounded-2xl px-4 py-2.5 text-sm text-foreground placeholder:text-foreground/30 focus:outline-none"
        />

        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <AlertDialogCancel className="mt-0 min-h-11" disabled={deleting}>Cancel</AlertDialogCancel>
          <button
            onClick={handleConfirm}
            disabled={!matches || deleting || !!error}
            className="clay-btn inline-flex items-center gap-1.5 rounded-full bg-destructive! px-5 py-2.5 text-sm font-semibold text-white! transition-transform duration-200 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            Delete permanently
          </button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
