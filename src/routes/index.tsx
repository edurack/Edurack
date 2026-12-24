import { PrepStory } from "@/components/landing/prep-story";
import { createFileRoute, Link, Await } from "@tanstack/react-router";
import { pageHead, SITE_URL } from "@/lib/seo";
import { festivalLandingSeo, type FestivalSettings } from "@/lib/festival";
import { Suspense, lazy, useEffect, useRef, useState, type RefObject } from "react";
import {
  IconArrowRight as ArrowRight,
  IconArrowUpRight,
  IconAward as Award,
  IconSchool as GraduationCap,
  IconPlus as Plus,
  IconBook2,
  IconCalculator,
  IconClipboardText,
  IconDeviceDesktop,
  IconUsers,
  IconChartBar,
} from "@tabler/icons-react";
import { SiteFooter } from "@/components/landing/site-chrome";
import { LandingHeader } from "@/components/landing/landing-header";
import landingCss from "@/components/landing/landing.css?url";
import { MotionConfig } from "motion/react";
import { listMentorsForLanding } from "@/server-functions/catalog";
import { listPublishedPosts } from "@/server-functions/blog-public";
import { BLOG_CATEGORY_LABELS } from "@/lib/blog-types";
import type { PublicBlogPostSummary } from "@/lib/blog-types";
import { HeroMotion, PREMIUM_BTN, GHOST_BTN } from "@/components/landing/HeroMotion";
import { LandingFreeSessionsSection } from "@/components/landing-free-sessions-section";
import { LandingProSection } from "@/components/landing-pro-section";
import { FestivalSaleSection } from "@/components/festival/festival-sale-section";
import { QuickMockSection } from "@/components/landing/quick-mock-section";
import { DEMO_EXAM_KEYS, EXAM_DEMOS } from "@/components/landing/exam-demos";
import { LANDING_FAQS, LANDING_LAST_UPDATED } from "@/components/landing/landing-faq";
import { usePreferredExam } from "@/components/landing/use-preferred-exam";
import { useAuth } from "@/lib/auth-context";
import { TOOLS } from "@/lib/tools-list";
import { RELEASES, formatReleaseDate } from "@/lib/whats-new";
import { track, trackOnce } from "@/lib/analytics";
import { captureReferralFromUrl } from "@/lib/referral-client";

const CbtSimulator = lazy(() =>
  import("@/components/landing/CbtSimulator").then((m) => ({ default: m.CbtSimulator })),
);

export const Route = createFileRoute("/")({
  head: ({ matches }) => {
    // Keep the admin-controlled sale and its social preview in sync.
    const festival = (
      matches.find((m) => String(m.routeId) === "__root__")?.loaderData as
        { festival?: FestivalSettings } | undefined
    )?.festival;
    const sale = festivalLandingSeo(festival);
    const seo = pageHead({
      title: sale?.title ?? "NEET & JEE CBT Practice + Mentors | Edurack",
      rawTitle: true,
      path: "/",
      description:
        sale?.description ??
        "Exam-format CBT mocks and previous year questions with detailed solutions for NEET and JEE, plus mentors who cleared the exam. Free to start.",
      image: sale?.image,
      jsonLd: landingJsonLd(sale?.title),
    });
    return { ...seo, links: [...seo.links, { rel: "stylesheet", href: landingCss }] };
  },
  loader: () => {
    return {
      mentorsPromise: listMentorsForLanding().then(
        (res) => res.mentors as LandingMentor[],
        () => [],
      ),
      // Stream posts and mentors without delaying the first paint.
      postsPromise: listPublishedPosts({ data: { page: 1 } }).then(
        (res) => res.posts.slice(0, 3),
        () => [],
      ),
    };
  },
  component: Index,
});
const LANDING_FOUNDERS = [
  { name: "Vishal Sharma", linkedin: "https://www.linkedin.com/in/vishal-sharma-a59bb2370/" },
  { name: "Tarun Yadav", linkedin: "https://www.linkedin.com/in/tarun-yadav-37094337b/" },
  {
    name: "Archita Priyadarshinee",
    linkedin: "https://www.linkedin.com/in/archita-priyadarshinee-behuria-a01323335/",
  },
];

function landingJsonLd(title?:string) {
  const org = { "@id": `${SITE_URL}/#organization` };
  // Advertise the upload date only when the publisher supplies it.
  const published = import.meta.env.VITE_EDURACK_DEMO_PUBLISHED_AT?.trim();
  const uploadDate = published && /^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(published) && Number.isFinite(Date.parse(published)) ? published : undefined;
  return [
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      "@id": `${SITE_URL}/#webpage`,
      url: `${SITE_URL}/`,
      name: title ?? "NEET & JEE CBT Practice + Mentors | Edurack",
      [uploadDate ? "video" : "hasPart"]: { "@id": SITE_URL + "/#demo" },
      inLanguage: "en-IN",
      datePublished: "2026-09-10",
      dateModified: LANDING_LAST_UPDATED,
      isPartOf: { "@id": `${SITE_URL}/#website` },
      about: org,
      mainEntity: org,
      // The pages a crawler should treat as part of this site's core: tools, release notes and the FAQ.
      significantLink: [
        ...["/explore","/simulator/live","/pyq","/mentorship-sessions","/free-resources","/ncert-line-by-line","/blog","/pro","/jee/chapter-wise-weightage","/neet/chapter-wise-weightage"].map(path=>SITE_URL+path),
        `${SITE_URL}/tools`,
        `${SITE_URL}/tools/jee-main-percentile-calculator`,
        `${SITE_URL}/tools/jee-main-countdown`,
        `${SITE_URL}/tools/neet-countdown`,
        `${SITE_URL}/whats-new`,
        `${SITE_URL}/faq`,
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "EducationalOrganization",
      "@id": `${SITE_URL}/#organization`,
      alternateName: "EDURACK.IN",
      foundingDate: "2026-09-10",
      founder: LANDING_FOUNDERS.map((f) => ({
        "@type": "Person",
        name: f.name,
        jobTitle: "Co-Founder",
        sameAs: [f.linkedin],
      })),
    },
    {
      "@context": "https://schema.org",
      "@type":uploadDate?"VideoObject":"MediaObject","@id":SITE_URL+"/#demo",
      encodingFormat:"video/mp4",uploadDate,
      name:"NCERT Line by Line walkthrough",
      description:"Follow a Botany question from chapter selection to the solution and chapter progress in Edurack.",
      thumbnailUrl:SITE_URL+"/landing/ncert-preview.webp",
      contentUrl:SITE_URL+"/landing/ncert-line-by-line.mp4",
      duration:"PT46S",inLanguage:"en-IN",publisher:org,
      isPartOf:{"@id":SITE_URL+"/#webpage"},
    },
    {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      "@id": `${SITE_URL}/#cbt-simulator`,
      name: "Edurack CBT Simulator",
      url: `${SITE_URL}/simulator/live`,
      description:
        "A free computer-based-test interface built to match the NTA exam screen, for NEET and JEE practice.",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Any (web browser)",
      inLanguage: "en-IN",
      isAccessibleForFree: true,
      offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
      publisher: org,
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "@id": `${SITE_URL}/#faq`,
      isPartOf: { "@id": `${SITE_URL}/#webpage` },
      mainEntity: LANDING_FAQS.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a },
      })),
    },
  ];
}

const WRAP = "mx-auto max-w-6xl px-5 sm:px-8";
function Index() {
  const ctaRef = useRef<HTMLDivElement>(null);
  // Open the relevant disclosure when a student follows a saved section link.
  useEffect(() => {
    function revealSection() {
      const element = document.getElementById(window.location.hash.slice(1));
      const details = element?.closest("details");
      if (details && !details.open) {
        details.open = true;
        element?.scrollIntoView();
      }
    }
    revealSection();
    window.addEventListener("hashchange", revealSection);
    return () => window.removeEventListener("hashchange", revealSection);
  }, []);
  // A friend's invite link (/?ref=CODE): remember the code until they sign up.
  useEffect(() => {
    captureReferralFromUrl();
  }, []);

  // Preserve the existing scroll-depth events, once per visit.
  useEffect(() => {
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        ticking = false;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        if (max <= 0) return;
        const pct = (window.scrollY / max) * 100;
        for (const mark of [25, 50, 75, 100]) {
          if (pct >= (mark === 100 ? 98 : mark))
            trackOnce(`landing-scroll-${mark}`, "landing_scroll_depth", { depth: mark });
        }
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="ed-home min-h-screen pb-24 md:pb-0">
        <LandingHeader />
        <main>
          <HeroMotion ctaRef={ctaRef} />
          <StudyLinks />
          <SimulatorSection />
          <QuickMockSection />
          <PrepStory />
          <MentorShowcase />
          <LandingFreeSessionsSection />
          <FestivalSaleSection />
          <LandingProSection />
          <Resources />
          <FaqSection />
          <FinalCta />
        </main>
        <SiteFooter />
        <MobileDock ctaRef={ctaRef} />
      </div>
    </MotionConfig>
  );
}

function MobileDock({ ctaRef }: { ctaRef: RefObject<HTMLDivElement | null> }) {
  const [exam] = usePreferredExam("dock");
  const [show, setShow] = useState(false);
  const { user } = useAuth();
  useEffect(() => {
    const node = ctaRef.current;
    if (!node || !("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver(([e]) =>
      setShow(!e.isIntersecting && e.boundingClientRect.top < 0),
    );
    io.observe(node);
    return () => io.disconnect();
  }, [ctaRef]);
  return (
    <div
      inert={!show}
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/90 px-3 pt-2 backdrop-blur-xl transition-transform duration-300 md:hidden ${show ? "translate-y-0" : "translate-y-full"}`}
      style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
    >
      {user ? (
        <Link to="/dashboard" className={PREMIUM_BTN + " w-full"}>
          Go to your dashboard
        </Link>
      ) : (
        <div className="grid grid-cols-[1fr_1.5fr] gap-2">
          <Link to="/auth" search={{ tab: "signin" }} className={GHOST_BTN}>
            Log in
          </Link>
          <Link to="/pyq" search={{ exam, quick: true }} className={PREMIUM_BTN}>
            Start practice
          </Link>
        </div>
      )}
    </div>
  );
}

function StudyLinks() {
  const [exam] = usePreferredExam("shortcuts");
  return (
    <nav aria-label="Study shortcuts" id="features" className="ed-links">
      <Link to="/pyq" search={{ exam }}>
        <IconBook2 /> Chapter-wise PYQs
      </Link>
      <Link to="/simulator/live">
        <IconDeviceDesktop /> CBT simulator
      </Link>
      <Link to="/mentorship-sessions">
        <IconUsers /> Mentor sessions
      </Link>
      <Link to="/tools">
        <IconCalculator /> Free tools
      </Link>
    </nav>
  );
}

function SimulatorSection() {
  const [exam, setExam] = usePreferredExam("simulator");
  const demo = EXAM_DEMOS[exam];
  return (
    <section id="simulator" className={WRAP + " ed-block ed-practice"}>
      <div>
        <div className="ed-switch" role="group" aria-label="Choose your exam">
          {DEMO_EXAM_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={exam === key}
              onClick={() => setExam(key)}
            >
              {EXAM_DEMOS[key].label}
            </button>
          ))}
        </div>
        <h2 className="ed-title">
          Try a question. <em>See how it works.</em>
        </h2>
        <p className="ed-lead">
          Pick an answer and check the reasoning. Then choose a chapter to practise or try the timed
          CBT simulator.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-5">
          <Link to="/pyq" search={{ exam }} className={PREMIUM_BTN}>
            Browse {demo.label} chapters <ArrowRight size={17} />
          </Link>
          <Link to="/simulator/live" className="ed-text-link">
            Try the simulator <IconArrowUpRight size={17} />
          </Link>
        </div>
      </div>
      <Suspense
        fallback={
          <div className="ed-question" aria-busy="true">
            Loading question…
          </div>
        }
      >
        <CbtSimulator key={exam} exam={exam} />
      </Suspense>
    </section>
  );
}

function Resources() {
  return (
    <section id="resources" className={WRAP + " ed-block"}>
      <div className="ed-between">
        <h2 className="ed-title">Study resources</h2>
        <Link to="/free-resources" className="ed-text-link">
          Browse free resources <ArrowRight size={17} />
        </Link>
      </div>
      <div className="ed-resources">
        <div id="exams">
          <IconChartBar aria-hidden />
          <h3>Exam guides</h3>
          <Link to="/neet/chapter-wise-weightage">NEET chapter weightage</Link>
          <Link to="/jee/chapter-wise-weightage">JEE chapter weightage</Link>
          <Link to="/neet/paper-analysis">NEET paper analysis</Link>
          <Link to="/jee/paper-analysis">JEE paper analysis</Link>
          <Link to="/jee-main-2027">JEE Main 2027 hub</Link>
        </div>
        <div id="free-resources">
          <IconClipboardText aria-hidden />
          <h3>Notes &amp; papers</h3>
          {(["neet", "jee", "cuet", "ipmat"] as const).map((exam) => (
            <Link key={exam} to="/free-resources" search={{ exam }}>
              {exam.toUpperCase()} resources
            </Link>
          ))}
          <Link to="/ncert-line-by-line">NCERT Line by Line</Link>
        </div>
        <div id="tools">
          <IconCalculator aria-hidden />
          <h3>Free tools</h3>
          {TOOLS.map((tool) => (
            <Link key={tool.to} to={tool.to}>
              {tool.name}
            </Link>
          ))}
        </div>
      </div>
      <a href="/explore" className="ed-text-link my-5 inline-flex min-h-11 items-center">
        Explore the full study directory <ArrowRight size={17} />
      </a>
      <details className="ed-more">
        <summary>
          From the Edurack blog <Plus size={20} />
        </summary>
        <BlogShowcase />
      </details>
      <details className="ed-more">
        <summary>
          What’s new on Edurack <Plus size={20} />
        </summary>
        <WhatsNewSection />
      </details>
    </section>
  );
}

function FaqSection() {
  return (
    <section id="faq" aria-labelledby="faq-heading" className="ed-faq ed-block">
      <div className={`${WRAP} grid gap-10 lg:grid-cols-[.8fr_1.2fr]`}>
        <div className="min-w-0 lg:sticky lg:top-28 lg:self-start">
          <h2 id="faq-heading" className="ed-title">
            Questions, <em>answered.</em>
          </h2>
          <p className="mt-4 text-muted-foreground">
            How the free practice, mock tests and mentoring work.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to="/simulator/live" className={PREMIUM_BTN}>
              Try the free CBT demo <ArrowRight className="h-4 w-4" />
            </Link>
            <Link to="/faq" className={GHOST_BTN}>
              All FAQs
            </Link>
          </div>
        </div>
        <div className="min-w-0 divide-y divide-border rounded-3xl border border-border bg-card">
          {LANDING_FAQS.map((f, i) => (
            <details
              key={f.q}
              id={i === 0 ? "what-is-edurack" : undefined}
              className="group px-5 py-3 sm:px-6"
              onToggle={(e) => {
                if ((e.currentTarget as HTMLDetailsElement).open)
                  track("landing_faq_opened", { index: i });
              }}
            >
              <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
                <h3 className="text-base font-bold text-foreground">{f.q}</h3>
                <Plus className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-45" />
              </summary>
              <p className="mt-3 leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function WhatsNewSection() {
  return (
    <section id="whats-new" aria-labelledby="whats-new-heading" className="py-6">
      <div className="w-full">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="whats-new-heading" className="text-xl font-bold">
            Latest releases
          </h2>
          <Link
            to="/whats-new"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-primary"
          >
            All updates <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {RELEASES.slice(0, 3).map((r) => (
            <div key={r.slug} className="min-w-0">
              <Link
                to="/whats-new/$slug"
                params={{ slug: r.slug }}
                className="flex h-full flex-col rounded-3xl border border-border bg-card p-6 transition-colors hover:border-primary"
              >
                <time
                  dateTime={r.date}
                  className="text-xs font-bold uppercase tracking-widest text-muted-foreground"
                >
                  {formatReleaseDate(r.date)}
                </time>
                <h3 className="font-display mt-2 text-lg font-extrabold text-foreground">
                  {r.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{r.summary}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-bold text-primary">
                  Read the details <ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
type LandingMentor = {
  id: string;
  name: string;
  profilePictureUrl: string | null;
  yearOfStudy: string;
  aiimsIitRank: string;
  expertAt: string;
  batches: { id: string; name: string; track: string; exam: string }[];
};

function getInitials(name: string) {
  const p = name.trim().split(/\s+/).filter(Boolean);
  if (!p.length) return "?";
  return p.length === 1
    ? p[0].slice(0, 2).toUpperCase()
    : (p[0][0] + p[p.length - 1][0]).toUpperCase();
}

function MentorAvatar({ src, name }: { src: string | null; name: string }) {
  if (!src)
    return (
      <div
        role="img"
        aria-label={name}
        className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary/10 font-display text-sm font-bold text-primary"
      >
        {getInitials(name)}
      </div>
    );
  return (
    <img
      src={src}
      alt={name}
      width={56}
      height={56}
      loading="lazy"
      decoding="async"
      className="h-14 w-14 shrink-0 rounded-full object-cover"
    />
  );
}

function MentorShowcase() {
  const { mentorsPromise } = Route.useLoaderData();
  return (
    <section id="mentors" className={WRAP + " ed-block"}>
      <div className="ed-between">
        <div>
          <h2 className="ed-title">
            Meet your <em className="ed-inline">mentors.</em>
          </h2>
          <p className="ed-lead">
            Ask a mentor who cleared your exam how to plan revision, manage time and tackle tricky
            chapters.
          </p>
        </div>
        <Link to="/mentorship-sessions" className="ed-button ed-outline">
          Browse sessions <ArrowRight size={17} />
        </Link>
      </div>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading mentors…</p>}>
        <Await promise={mentorsPromise}>{(mentors) => <MentorsResolved mentors={mentors} />}</Await>
      </Suspense>
    </section>
  );
}

function MentorsResolved({ mentors }: { mentors: LandingMentor[] }) {
  const [all, setAll] = useState(false);
  if (!mentors.length) return null;
  return (
    <>
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(all ? mentors : mentors.slice(0, 3)).map((m) => (
          <div key={m.id} className="min-w-0">
            <Link
              to="/mentor-profile/$mentorId"
              params={{ mentorId: m.id }}
              className="group flex h-full min-w-0 flex-col rounded-3xl border border-border bg-card p-5 transition-colors hover:border-primary"
            >
              <div className="flex items-center gap-3">
                <MentorAvatar src={m.profilePictureUrl} name={m.name} />
                <div className="min-w-0">
                  <h3 className="truncate font-display text-lg font-bold">{m.name}</h3>
                  <p className="flex flex-wrap gap-x-3 text-xs font-medium text-muted-foreground">
                    {m.aiimsIitRank && (
                      <span className="inline-flex items-center gap-1">
                        <Award className="h-3 w-3" />
                        {m.aiimsIitRank}
                      </span>
                    )}
                    {m.yearOfStudy && (
                      <span className="inline-flex items-center gap-1">
                        <GraduationCap className="h-3 w-3" />
                        {m.yearOfStudy}
                      </span>
                    )}
                  </p>
                </div>
              </div>
              {m.expertAt.length > 0 && (
                <p className="mt-4 break-words text-sm font-semibold text-primary [overflow-wrap:anywhere]">
                  Expert in {m.expertAt}
                </p>
              )}
              {m.batches.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                  {m.batches.map((b) => (
                    <li key={b.id} className="break-words [overflow-wrap:anywhere]">
                      {b.name} · {b.exam.toUpperCase()} · {b.track}
                    </li>
                  ))}
                </ul>
              )}
              <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-bold text-foreground">
                View profile{" "}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </Link>
          </div>
        ))}
      </div>
      {mentors.length > 3 && (
        <button className="ed-text-link mt-5" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer mentors" : "Show all mentors"}
        </button>
      )}
    </>
  );
}

function BlogShowcase() {
  const { postsPromise } = Route.useLoaderData();
  return (
    <section id="blog" className="py-6">
      <div>
        <div className="ed-between">
          <h2 className="text-xl font-bold">Exam strategy and mentor stories</h2>
          <Link to="/blog" className="ed-text-link">
            Read the blog <ArrowRight size={17} />
          </Link>
        </div>
        <Suspense fallback={<p className="mt-10 text-muted-foreground">Loading recent posts…</p>}>
          <Await promise={postsPromise}>{(posts) => <BlogPostsResolved posts={posts} />}</Await>
        </Suspense>
      </div>
    </section>
  );
}

function BlogPostsResolved({ posts }: { posts: PublicBlogPostSummary[] }) {
  if (!posts.length) return null;
  return (
    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {posts.map((p) => (
        <div key={p.id}>
          <Link
            to="/blog/$slug"
            params={{ slug: p.slug }}
            className="group flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card transition-colors hover:border-primary"
          >
            {p.coverImageUrl && (
              <img
                src={p.coverImageUrl}
                alt={p.coverImageAlt}
                loading="lazy"
                decoding="async"
                className="h-40 w-full object-cover"
              />
            )}
            <div className="flex flex-1 flex-col p-5">
              <span className="text-xs font-semibold text-primary">
                {BLOG_CATEGORY_LABELS[p.category]}
              </span>
              <h3 className="mt-2 font-display text-lg font-bold leading-snug">{p.title}</h3>
              {p.excerpt && (
                <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{p.excerpt}</p>
              )}
              <span className="mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-bold text-foreground">
                Read more{" "}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
              </span>
            </div>
          </Link>
        </div>
      ))}
    </div>
  );
}

function FinalCta() {
  const [exam] = usePreferredExam("footer");
  const { user } = useAuth();
  return (
    <section className="ed-finish ed-block">
      <h2 className="ed-title">
        Ready for <em className="ed-inline">five questions?</em>
      </h2>
      <div className="ed-actions">
        <Link to="/pyq" search={{ exam, quick: true }} className="ed-button ed-primary">
          Start {EXAM_DEMOS[exam].label} practice <ArrowRight size={18} />
        </Link>
        {user ? (
          <Link to="/dashboard" className="ed-button ed-outline">
            Dashboard
          </Link>
        ) : (
          <Link to="/auth" search={{ tab: "signup" }} className="ed-button ed-outline">
            Create account
          </Link>
        )}
      </div>
    </section>
  );
}
