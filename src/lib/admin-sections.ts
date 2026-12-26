// One registry drives legacy URL validation, section links and the tool finder.
// Keep operations out of this registry. A selection must only open a screen.
export const adminSections = [
  {
    name: "Overview",
    tools: [{ key: "overview", label: "Home", terms: "home dashboard overview summary totals" }],
  },
  {
    name: "Question bank",
    tools: [
      {
        key: "questions",
        label: "Add questions",
        terms: "upload json add edit question ingestion exam",
      },
      {
        key: "ncert",
        label: "Import NCERT subject",
        terms: "subject json upload questions line by line",
      },
      {
        key: "ncertChapter",
        label: "Import NCERT chapter",
        terms: "upload topic json questions line by line",
      },
      {
        key: "ncertManage",
        label: "Edit NCERT questions",
        terms: "manage topic chapter delete questions line by line",
      },
      {
        key: "ncertAccess",
        label: "NCERT access",
        terms: "student beta visibility settings line by line",
      },
      {
        key: "neetAnalytics",
        label: "NEET analytics",
        terms: "pyq coverage chapter difficulty topics csv",
      },
    ],
  },
  {
    name: "Tests & bundles",
    tools: [
      { key: "bundleManage", label: "Manage bundles", terms: "catalogue edit pricing publish" },
      { key: "bundles", label: "Create bundle", terms: "new add series" },
      {
        key: "testCore",
        label: "Mock tests",
        terms: "mock exam create test series schedule test core",
      },
      { key: "inspector", label: "Preview bundle", terms: "review preview verify bundle" },
    ],
  },
  {
    name: "Publishing",
    tools: [
      { key: "blogs", label: "Blog posts", terms: "article post editor documents" },
      { key: "resources", label: "Free resources", terms: "study files notes pdf" },
      { key: "jeeResources", label: "JEE resources", terms: "mains study files notes" },
    ],
  },
  {
    name: "People",
    tools: [
      { key: "students", label: "Students", terms: "directory profile devices accounts" },
      { key: "mentors", label: "Mentors", terms: "mentor hub batches sessions" },
      {
        key: "videoTest",
        label: "Video Call Lab",
        terms: "video call webrtc cloudflare turn mentorship test qa",
      },
      {
        key: "applications",
        label: "Mentor applications",
        terms: "pending approve onboarding verify creator",
      },
      { key: "interns", label: "Interns", terms: "intern applications hire" },
      { key: "internTrials", label: "Intern trials", terms: "pre hire sample tasks" },
      { key: "team", label: "Team", terms: "admin staff activity" },
    ],
  },
  {
    name: "Sales",
    tools: [
      {
        key: "revenue",
        label: "Sales ledger",
        terms: "purchase ledger payments orders commission export csv",
      },
      { key: "sellTests", label: "Sell tests", terms: "standalone test sales" },
      {
        key: "pro",
        label: "Edurack Pro",
        terms: "subscription plan pricing membership sale festival",
      },
      { key: "promoters", label: "Promoters", terms: "referral promotion" },
    ],
  },
  {
    name: "Growth",
    tools: [
      { key: "analytics", label: "Product analytics", terms: "posthog usage engagement traffic" },
      { key: "growth", label: "Growth hub", terms: "conversion funnel trends" },
      { key: "growthOps", label: "Growth ops", terms: "operations campaigns" },
      { key: "outreach", label: "Outreach", terms: "email leads messages" },
      { key: "leaderboard", label: "Student of the week", terms: "leaderboard winners" },
    ],
  },
  {
    name: "Inbox",
    tools: [
      { key: "tickets", label: "Student tickets", terms: "support help complaints" },
      { key: "mentorTickets", label: "Mentor tickets", terms: "support help" },
      { key: "promoterTickets", label: "Promoter tickets", terms: "support help" },
      { key: "callbacks", label: "Callbacks", terms: "call back requests contact phone" },
      { key: "reports", label: "Question reports", terms: "flagged issues corrections mistakes" },
    ],
  },
  {
    name: "Maintenance",
    tools: [{ key: "dangerZone", label: "Maintenance", terms: "permanently delete bundle test" }],
  },
] as const;

export type ModuleKey = (typeof adminSections)[number]["tools"][number]["key"];
type AdminTool = { key: ModuleKey; label: string; terms: string };
export type AdminSection = { name: string; tools: readonly AdminTool[] };
export const sections: readonly AdminSection[] = adminSections;
export const tools = sections.flatMap((group) => group.tools);
export function isModuleKey(value: unknown): value is ModuleKey {
  return tools.some((tool) => tool.key === value);
}
export function sectionFor(key: ModuleKey) {
  return sections.find((group) => group.tools.some((tool) => tool.key === key))!;
}
export function readAdminSearch(search: Record<string, unknown>): AdminSearch {
  const ticketId =
    typeof search.ticketId === "string" && search.ticketId ? search.ticketId : undefined;
  const tab = isModuleKey(search.tab) ? search.tab : ticketId ? "tickets" : undefined;
  const result: AdminSearch = { tab, ticketId: tab === "tickets" ? ticketId : undefined };
  const valid = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{24}$/i.test(v);
  if ((tab === "testCore" || tab === "questions") && valid(search.bundleId)) {
    result.bundleId = search.bundleId;
    if (tab === "questions" && valid(search.testId)) result.testId = search.testId;
  }
  return result;
}

type AdminSearch = { tab?: ModuleKey; ticketId?: string; bundleId?: string; testId?: string };
export const primary: ModuleKey[] = ["overview", "students", "tickets", "revenue"];
export const defaults: ModuleKey[] = [
  "ncertManage",
  "testCore",
  "questions",
  "bundleManage",
  "blogs",
  "reports",
];
export const toolFor = (key: ModuleKey) => tools.find((t) => t.key === key)!;
export const canPin = (key: ModuleKey) => key !== "dangerZone" && !primary.includes(key);
export function readPins(value: string | null) {
  try {
    const parsed: unknown = value && JSON.parse(value);
    if (Array.isArray(parsed))
      return Array.from(new Set(parsed.filter(isModuleKey).filter(canPin)));
  } catch {
    /* Use defaults if the preference is damaged. */
  }
  return defaults;
}
export function findTools(input: string) {
  const words = input.trim().toLowerCase().split(/\s+/);
  return sections
    .map((g) => ({
      name: g.name,
      tools: g.tools.filter((t) =>
        words.every((w) => [t.label, t.terms, g.name].join(" ").toLowerCase().includes(w)),
      ),
    }))
    .filter((g) => g.tools.length);
}
