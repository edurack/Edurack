import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  defaults,
  findTools,
  readPins,
  readAdminSearch,
  sectionFor,
  sections,
  tools,
} from "../src/lib/admin-sections.ts";
import { salesWindow, fillDays } from "../src/lib/admin-period.ts";

test("legacy dashboard URLs resolve to exactly one tool, including maintenance", () => {
  const old =
    "overview bundles bundleManage testCore questions neetAnalytics sellTests pro inspector students outreach growth growthOps analytics leaderboard team applications mentors promoters blogs resources jeeResources interns reports internTrials dangerZone tickets".split(
      " ",
    );
  assert.equal(new Set(tools.map((t) => t.key)).size, tools.length);
  for (const tab of old) assert.equal(readAdminSearch({ tab }).tab, tab);
  assert.equal(sections.filter((s) => s.name !== "Maintenance").length, 8);
  assert.equal(sectionFor("ncert").name, "Question bank");
  assert.equal(sectionFor("revenue").name, "Sales");
  assert.deepEqual(
    sectionFor("dangerZone").tools.map((t) => t.key),
    ["dangerZone"],
  );
});

test("unknown tabs fall back safely and ticket deep links stay in the student queue", () => {
  for (const tab of ["__proto__", "toString", "refunds", 123, ["students"]]) {
    assert.equal(readAdminSearch({ tab }).tab, undefined);
  }
  const ticket = { tab: "tickets", ticketId: "ticket-123" };
  assert.deepEqual(readAdminSearch(ticket), ticket);
  assert.deepEqual(readAdminSearch({ ticketId: ticket.ticketId }), ticket);
  assert.equal(readAdminSearch({ ...ticket, tab: "students" }).ticketId, undefined);
});

test("each searchable tool is connected to a module", () => {
  const source = readFileSync(
    new URL("../src/routes/admin.dashboard.tsx", import.meta.url),
    "utf8",
  );
  const router = source.slice(
    source.indexOf("function ModuleRouter("),
    source.indexOf("function ModuleHeader("),
  );
  const cases = Array.from(router.matchAll(/case "([^"]+)":/g), (match) => match[1]);
  assert.deepEqual(cases.sort(), tools.map((t) => t.key).sort());
});

test("reporting uses IST at month and year boundaries", () => {
  const before = salesWindow(new Date("2026-12-31T18:29:59.999Z"));
  const after = salesWindow(new Date("2026-12-31T18:30:00.000Z"));
  assert.equal(before.days.at(-1), "2026-12-31");
  assert.equal(after.days.at(-1), "2027-01-01");
  assert.equal(after.monthStart.toISOString(), "2026-12-31T18:30:00.000Z");
  assert.equal(after.start.toISOString(), "2026-12-02T18:30:00.000Z");
  assert.equal(new Set(after.days).size, 30);
  const march = salesWindow(new Date("2024-03-31T15:00:00Z"));
  assert.equal(march.days[0], "2024-03-02");
  assert.equal(march.monthStart.toISOString(), "2024-02-29T18:30:00.000Z");
});

test("charts fill missing dates and preserve zero-priced purchases", () => {
  const days = ["2026-12-21", "2026-12-22", "2026-12-23"];
  const paid = { date: days[2], purchases: 2, gross: 558 };
  const free = { date: days[0], purchases: 1, gross: 0 };
  assert.deepEqual(fillDays(days, [paid, free]), [
    free,
    { date: days[1], purchases: 0, gross: 0 },
    paid,
  ]);
});

test("every action is discoverable, including the separate NCERT tasks", () => {
  const matches = (q: string) => findTools(q).flatMap((g) => g.tools.map((t) => t.key));
  assert.deepEqual(
    matches(""),
    tools.map((t) => t.key),
  );
  assert.deepEqual(matches("NCERT"), ["ncert", "ncertChapter", "ncertManage", "ncertAccess"]);
  assert.deepEqual(matches("import   CHAPTER"), ["ncertChapter"]);
  assert.deepEqual(matches("student visibility"), ["ncertAccess"]);
  assert.deepEqual(matches("mock schedule"), ["testCore"]);
  assert.deepEqual(matches("payments"), ["revenue"]);
});
test("pins respect an empty choice, remove duplicates and ignore missing tools", () => {
  assert.deepEqual(readPins(null), defaults);
  assert.deepEqual(readPins("[]"), []);
  assert.deepEqual(readPins("{broken"), defaults);
  assert.deepEqual(
    readPins(
      JSON.stringify([
        "reports",
        "tickets",
        "reports",
        "removed",
        "dangerZone",
        42,
        "ncertChapter",
      ]),
    ),
    ["reports", "ncertChapter"],
  );
});
test("carry IDs only into matching screens and never accept a test without a valid parent", () => {
  const bundleId = "a".repeat(24),
    testId = "b".repeat(24);
  const read = (tab: string) => readAdminSearch({ tab, bundleId, testId });
  assert.equal(read("testCore").bundleId, bundleId);
  assert.equal(read("testCore").testId, undefined);
  assert.equal(read("questions").testId, testId);
  assert.equal(read("ncert").bundleId, undefined);
  assert.equal(readAdminSearch({ tab: "questions", bundleId: "oops", testId }).testId, undefined);
  assert.equal(readAdminSearch({ tab: "questions", bundleId, testId: ["123"] }).testId, undefined);
});
