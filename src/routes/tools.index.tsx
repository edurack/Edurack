import { PageIntro } from "@/components/shared/page-intro";
import { useState } from "react";
import { IconArrowUpRight } from "@tabler/icons-react";
// src/routes/tools.index.tsx  →  /tools
import { createFileRoute, Link } from "@tanstack/react-router";
import { SITE_URL, breadcrumbJsonLd, pageHead } from "@/lib/seo";
import { itemListJsonLd } from "@/lib/neet-blueprint-copy";
import { SiteFooter, SiteHeader } from "@/components/landing/site-chrome";
import { TOOLS, ToolIcon } from "@/components/tools/tool-shell";

export const Route = createFileRoute("/tools/")({
  head: () =>
    pageHead({
      title: "Free NEET & JEE Tools: Rank, Percentile, Planner",
      description:
        "Free NEET and JEE tools: NEET rank predictor, percentile calculator, target score planner and a JEE Main percentile-to-rank calculator.",
      path: "/tools",
      jsonLd: [
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Free tools", path: "/tools" },
        ]),
        itemListJsonLd(
          "Free NEET and JEE tools",
          TOOLS.map((t) => ({ name: t.name, url: `${SITE_URL}${t.to}` })),
        ),
      ],
    }),
  component: ToolsHub,
});

const resources = [
  ...TOOLS,
  {
    to: "/neet/chapter-wise-weightage",
    name: "NEET chapter weightage",
    blurb: "Compare how often chapters appear across NEET papers.",
  },
  {
    to: "/jee/chapter-wise-weightage",
    name: "JEE chapter weightage",
    blurb: "See how JEE Main questions are distributed by chapter.",
  },
] as const;

const filters = ["All tools", "NEET", "JEE"] as const;

function ToolsHub() {
  const [exam, setExam] = useState<(typeof filters)[number]>("All tools");
  const visible = resources.filter((t) => exam === "All tools" || t.name.startsWith(exam));

  return (
    <>
      <SiteHeader />
      <main className="er-library mx-auto max-w-6xl px-5 pb-20">
        <PageIntro label="Free tools" title="Plan your" accent="next move.">
          Estimate your rank, set a target score or build a daily study plan for NEET and JEE. No
          login needed.
        </PageIntro>
        <div className="er-segments" role="group" aria-label="Filter by exam">
          {filters.map((label) => (
            <button
              type="button"
              key={label}
              aria-pressed={exam === label}
              onClick={() => setExam(label)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((t) => (
            <Link key={t.to} to={t.to} className="er-tool clay" data-exam={t.name.split(" ")[0]}>
              <div className="flex items-center justify-between">
                <ToolIcon to={t.to} />
                <IconArrowUpRight size={21} aria-hidden />
              </div>
              <h2>{t.name}</h2>
              <p>{t.blurb}</p>
            </Link>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
