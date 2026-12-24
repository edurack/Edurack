import { DIRECTORY } from "@/lib/public-directory";
// src/routes/llms[.]txt.ts — serves GET /llms.txt
//
// An emerging, informal convention (not a W3C/Google standard, no
// guaranteed effect) that gives AI crawlers — the same kind of bot that
// powers ChatGPT browsing, Perplexity, and similar tools — a short,
// unambiguous, plain-text summary of what this site is and where its
// most important pages are, instead of making them infer it from HTML.
// Cheap to serve, no realistic downside. Keep this in sync by hand
// whenever a claim here (pricing model, exam list, etc.) changes
// elsewhere. The links under Public pages come from the shared directory.
import { createFileRoute } from "@tanstack/react-router";
import { SITE_URL, SITE_NAME } from "@/lib/seo";
import { LANDING_LAST_UPDATED } from "@/components/landing/landing-faq";

const BODY = `# ${SITE_NAME}

> ${SITE_NAME} is a mock-test and mentorship platform for Indian competitive exam aspirants (NEET and JEE today; CUET and IPMAT coming soon). It combines an exact replica of the NTA's real computer-based-test (CBT) interface with mentors who are verified for the exam rank and institution they claim, and topic-level performance analytics on every attempt.

## Start here
- Public study directory: ${SITE_URL}/explore
- Sitemap index with subject guides, public questions, mentors and published articles: ${SITE_URL}/sitemap.xml
- Video showing question selection, solutions and chapter progress: ${SITE_URL}/landing/ncert-line-by-line.mp4
- The platform combines timed practice, accuracy and timing analysis, revision and mentor sessions.

## What this site offers
- A free, no-signup CBT mock test that replicates the real NTA exam interface: ${SITE_URL}/simulator/live
- Paid test-series bundles and mentor-led mentorship batches, covering NEET and JEE
- Live 1:1 and group mentor sessions (some free, some paid), plus recorded lectures. Browse every bookable session: ${SITE_URL}/mentorship-sessions
- Subject- and topic-wise performance analytics on every test attempt
- Free downloadable notes, previous year papers, formula sheets and planners for NEET, JEE, CUET and IPMAT (no login needed): ${SITE_URL}/free-resources
- A blog with exam-specific syllabus and chapter breakdowns: ${SITE_URL}/blog
- NEET chapter-wise weightage for Physics, Chemistry, Botany and Zoology (previous-year question counts per chapter and topic, 2020–2026): ${SITE_URL}/neet/chapter-wise-weightage
- JEE Main chapter-wise weightage for Physics, Chemistry and Maths (question counts per chapter and concept, 2022–2026): ${SITE_URL}/jee/chapter-wise-weightage

## Who runs it
${SITE_URL}/about — background on the platform, how the marketplace model works, and how mentor credentials are verified.
${SITE_NAME} is the platform operator, not the instructor of record for any individual mentorship batch — mentors independently design, price and teach their own batches.

## Public pages
${DIRECTORY.map(section=> "### "+section.title+"\n"+section.links.map(([label,path])=>"- "+label+": "+SITE_URL+path).join("\n")).join("\n\n")}

## Updates and coverage
- Product release feed: ${SITE_URL}/whats-new/feed.xml
- Public question pages are listed in the question sitemaps. Private attempts, personal results and restricted questions are excluded.
- See ${SITE_URL}/ncert-line-by-line for current NCERT access and launch information.
- Check ${SITE_URL}/pro for active plan prices in INR. Time-limited promotions end at the displayed time in India.

## Source details
- This summary was reviewed on ${LANDING_LAST_UPDATED}.
- The public study directory covers NEET and JEE. Individual mentor profiles list their experience and credentials.
- Use the linked Edurack pages for current plan prices, course content and mentor availability.
- Official website: ${SITE_URL}
`;

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async () =>
        new Response(BODY, {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        }),
    },
  },
});