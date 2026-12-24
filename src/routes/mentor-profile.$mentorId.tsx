import { createFileRoute, useNavigate, Link, notFound, isNotFound } from "@tanstack/react-router";
import { pageHead, noindexHead, breadcrumbJsonLd, SITE_URL } from "@/lib/seo";
import { useEffect, useRef, useState } from "react";
import { IconLoader2 as Loader2, IconArrowLeft as ArrowLeft, IconRosetteDiscountCheck as BadgeCheck, IconTrophy as Trophy, IconBuilding as Building2, IconBookmark as BookMarked, IconStar as Star, IconStack2 as Layers3, IconChevronRight as ChevronRight, IconTag as Tag, IconClipboardList as ClipboardList, IconAward as Award, IconTarget as Target } from "@tabler/icons-react";
import { UserX, Timer } from "lucide-react"; // TODO: no Tabler mapping found yet
import { useAuth } from "@/lib/auth-context";
import { AppHeader } from "@/components/app-header";
import { VideoPlayer } from "@/components/clay-video-player";
import { getPublicMentorFullProfile } from "@/server-functions/batch-hub";
import { listPublicMentorSessions } from "@/server-functions/public-sessions";
import { SessionCard } from "@/components/sessions/session-card";
import { listPublicSoldTestsForMentor } from "@/server-functions/catalog";
import { track } from "@/lib/analytics";

export const Route = createFileRoute("/mentor-profile/$mentorId")({
  // Runs on the server for the first request, so crawlers and link
  // previews get this mentor's real name/description instead of the
  // generic site title. The page component still does its own fetch.
  loader: async ({ params }) => {
    try {
      const { mentor, batches } = await getPublicMentorFullProfile({ data: { token: "", mentorId: params.mentorId } });
      // A mentor who doesn't exist is a real 404 for search engines.
      if (!mentor) throw notFound();
      // Their bookable sessions, so the profile links to them in the HTML.
      const sessions = await listPublicMentorSessions({ data: { mentorId: params.mentorId, limit: 12 } })
        .then((r) => r.sessions)
        .catch(() => []);
      return {
        seo: {
          name: mentor.name as string,
          about: (mentor.aboutText as string) ?? "",
          photo: (mentor.profilePictureUrl as string | null) ?? null,
          expertAt: (mentor.expertAt as string) ?? "",
          college: ((mentor.enrolledCollege as string) ?? "").trim(),
          rank: ((mentor.aiimsIitRank as string) ?? "").trim(),
        },
        // The page renders from this on the server and refreshes in the browser.
        initial: { mentor, batches },
        sessions,
      };
    } catch (err) {
      if (isNotFound(err)) throw err;
      return { seo: null, initial: null, sessions: [] };
    }
  },
  head: ({ loaderData, params }) => {
    const m = loaderData?.seo;
    if (!m) return noindexHead("Mentor not found");
    const path = `/mentor-profile/${params.mentorId}`;
    const role = m.expertAt ? `${m.expertAt} Mentor` : "Mentor";
    return pageHead({
      title: `${m.name} — ${role}`,
      description:
        m.about ||
        `${m.name}${[m.rank, m.college].filter(Boolean).length ? ` (${[m.rank, m.college].filter(Boolean).join(", ")})` : ""} is a mentor on Edurack. See their background, mentorship batches and test series, and book a session.`,
      path,
      image: m.photo,
      type: "profile",
      jsonLd: [
        {
          "@context": "https://schema.org",
          "@type": "Person",
          name: m.name,
          image: m.photo ?? undefined,
          description: m.about || undefined,
          jobTitle: role,
          ...(m.college ? { alumniOf: { "@type": "CollegeOrUniversity", name: m.college } } : {}),
          ...(m.expertAt ? { knowsAbout: m.expertAt.split(/[,/]/).map((x: string) => x.trim()).filter(Boolean) } : {}),
          url: `${SITE_URL}${path}`,
          worksFor: { "@type": "Organization", name: "Edurack", url: SITE_URL },
        },
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: m.name, path },
        ]),
      ],
    });
  },
  component: MentorProfilePage,
});

type Mentor = {
  id: string;
  name: string;
  profilePictureUrl: string | null;
  aboutText: string;
  yearOfStudy: string;
  introVideoUrl: string | null;
  aiimsIitRank: string;
  enrolledCollege: string;
  pursuedCourse: string;
  // Expertise Showcase — admin-set, read-only here.
  expertAt: string;
  whyExpertAt: string;
  scoreType: string;
  scoreValue: string;
  avgRating: number | null;
  reviewCount: number;
};

type Batch = { id: string; name: string; track: string; thumbnailUrl: string | null };

type SoldTestEntry = {
  id: string;
  name: string;
  totalQuestions: number;
  durationMinutes: number;
  subjects: string[];
  price: number;
};

function StarRating({ rating }: { rating: number }) {
  const rounded = Math.round(rating);
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3.5 w-3.5 ${
            i < rounded ? "fill-[var(--sky-deep)] text-[var(--sky-deep)]" : "text-foreground/15"
          }`}
        />
      ))}
    </div>
  );
}

// Turns a stored score type + value into a short display label, e.g.
// "99.8 Percentile", "AIR 342", "178/180 Score". Falls back to just the
// raw value if no type is set (shouldn't happen once admin fills it in,
// but keeps this resilient to older/partial data).
function formatScore(scoreType: string, scoreValue: string): string | null {
  if (!scoreValue.trim()) return null;
  if (scoreType === "percentile") return `${scoreValue} Percentile`;
  if (scoreType === "rank") return `Rank: ${scoreValue}`;
  if (scoreType === "score") return `Score: ${scoreValue}`;
  return scoreValue;
}

// ---------------------------------------------------------------------------
// This page is public — a mentor's profile and their batch list should be
// browsable by anyone, logged in or not, so it's shareable and indexable.
// We no longer redirect anonymous visitors to /auth. Login is only required
// further down the funnel, when a visitor opens a specific batch or test to
// purchase it (/course/$kind/$id and /sold-test/$id already gate on auth
// themselves) — this page just doesn't force that gate prematurely.
//
// IMPORTANT: `user` is genuinely `null` for anonymous visitors on this page
// by design. Don't force it non-null with `user!` when passing it down —
// AppHeader is built to render its own login/signup CTAs for a null user,
// and asserting it non-null just hides a real null from the type system
// without changing the runtime value, so anything downstream that expects
// a real user object still blows up for anonymous visitors.
// ---------------------------------------------------------------------------
function MentorProfilePage() {
  const { mentorId } = Route.useParams();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { initial, sessions } = Route.useLoaderData();
  const [mentor, setMentor] = useState<Mentor | null>((initial?.mentor as Mentor | undefined) ?? null);
  const [batches, setBatches] = useState<Batch[]>((initial?.batches as Batch[] | undefined) ?? []);
  const [soldTests, setSoldTests] = useState<SoldTestEntry[] | null>(null);
  const [notFound, setNotFound] = useState(false);
  // The fetch effect below re-runs when auth resolves, so the view is sent from a ref-guarded spot: once per mentor per visit.
  const viewedMentor = useRef<string | null>(null);

  // ---------------------------------------------------------------------
  // PERF: fetch immediately, don't wait on `loading` (Firebase Auth
  // resolving). This page is public and both endpoints already treat an
  // empty token as "anonymous visitor" and return the same public data
  // either way, so there is nothing to gain by waiting for auth here —
  // only ~1-2s of extra blank-spinner time, which was previously the
  // single biggest contributor to this route's load time and CLS.
  useEffect(() => {
    (async () => {
      try {
        const token = user ? await user.getIdToken() : "";
        const [{ mentor: m, batches: b }, { tests: st }] = await Promise.all([
          getPublicMentorFullProfile({ data: { token, mentorId } }),
          listPublicSoldTestsForMentor({ data: { token, mentorId } }),
        ]);
        if (!m) {
          setNotFound(true);
          return;
        }
        setMentor(m);
        setBatches(b);
        setSoldTests(st as SoldTestEntry[]);
        if (viewedMentor.current !== mentorId) {
          viewedMentor.current = mentorId;
          // Ids and counts only: nothing about the visitor, and nothing about the mentor beyond what the public page shows.
          track("mentor_profile_viewed", { mentor_id: mentorId, batch_count: b.length, signed_in: Boolean(user) });
        }
      } catch {
        // If listPublicSoldTestsForMentor still requires auth on the
        // backend, don't let that break the whole page for guests —
        // just show no individual tests rather than erroring out.
        setSoldTests([]);
      }
    })();
    // Deliberately re-runs once `user`/`loading` resolve too, so a visitor
    // who was mid-auth-check on first load still gets a fresh fetch with a
    // real token if one becomes available (no-op today since the response
    // doesn't vary by auth, but keeps this correct if that ever changes).
  }, [user, loading, mentorId]);

  const credentialItems = mentor
    ? [
        { icon: Trophy, label: "AIIMS / IIT Rank", value: mentor.aiimsIitRank },
        { icon: Building2, label: "College", value: mentor.enrolledCollege },
        { icon: BookMarked, label: "Course", value: mentor.pursuedCourse },
      ].filter((i) => i.value?.trim())
    : [];

  const expertiseScoreLabel = mentor ? formatScore(mentor.scoreType, mentor.scoreValue) : null;

  return (
    <div className="relative min-h-screen overflow-hidden">

      {/* AppHeader renders its own login/signup CTAs when user is null, and
          the normal account menu when signed in — pass the real value,
          don't assert it non-null. */}
      <AppHeader user={user} />

      <main className="er-study mx-auto max-w-3xl px-4 py-6 sm:px-6">
        <button
          onClick={() => navigate({ to: user ? "/dashboard" : "/" })}
          className="mb-4 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold text-foreground/60 transition-colors duration-200 hover:bg-foreground/5 hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        {notFound ? (
          <div className="clay p-10 text-center sm:p-14">
            <div className="clay-inset mx-auto grid h-16 w-16 place-items-center rounded-2xl">
              <UserX className="h-7 w-7 text-foreground/40" strokeWidth={1.5} />
            </div>
            <p className="font-display mt-5 text-lg font-bold text-foreground">Mentor not found</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-foreground/60">
              This mentor profile may have been removed or the link is incorrect.
            </p>
            <button
              onClick={() => navigate({ to: user ? "/dashboard" : "/" })}
              className="clay-btn mt-6 rounded-full px-6 py-2.5 text-sm font-semibold transition-transform duration-200"
            >
              {user ? "Go to dashboard" : "Back to home"}
            </button>
          </div>
        ) : !mentor ? (
          <div className="space-y-6">
            <div className="clay overflow-hidden p-0">
              <div className="h-20 animate-pulse bg-foreground/5 sm:h-24" />
              <div className="p-5 pt-0 sm:p-6 sm:pt-0">
                <div className="-mt-10 h-20 w-20 animate-pulse rounded-full bg-foreground/10 ring-4 ring-background sm:-mt-12 sm:h-24 sm:w-24" />
                <div className="mt-4 h-5 w-40 animate-pulse rounded-full bg-foreground/10" />
                <div className="mt-2 h-3 w-24 animate-pulse rounded-full bg-foreground/10" />
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="clay overflow-hidden p-0">
              {/* Banner strip */}
              <div className="h-20 ink-section sm:h-24" />

              <div className="px-5 pb-5 sm:px-6 sm:pb-6">
                <div className="flex items-end justify-between">
                  <div className="clay-inset -mt-10 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full ring-4 ring-background sm:-mt-12 sm:h-24 sm:w-24">
                    {mentor.profilePictureUrl ? (
                      <img src={mentor.profilePictureUrl} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="font-display text-2xl font-bold text-foreground/50 sm:text-3xl">
                        {mentor.name.charAt(0)}
                      </span>
                    )}
                  </div>
                  {mentor.avgRating !== null && (
                    <div className="clay-inset mb-1 flex items-center gap-2 rounded-full px-3 py-1.5">
                      <StarRating rating={mentor.avgRating} />
                      <span className="text-xs font-bold text-foreground">{mentor.avgRating.toFixed(1)}</span>
                      <span className="text-xs text-foreground/40">({mentor.reviewCount})</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center gap-1.5">
                  <h1 className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                    {mentor.name}
                  </h1>
                  <BadgeCheck className="h-5 w-5 shrink-0 fill-[var(--sky-deep)] text-white" />
                </div>
                {mentor.yearOfStudy && <p className="text-sm text-foreground/50">{mentor.yearOfStudy}</p>}

                {/* Expertise Showcase — subject badge, right under the name/year,
                    so it reads as an identity tag ("Expert in Organic Chemistry")
                    before the visitor scrolls into the longer About text. */}
                {mentor.expertAt.trim() && (
                  <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--sky-deep)] px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-white">
                    <Award className="h-3.5 w-3.5" />
                    Expert in {mentor.expertAt}
                  </div>
                )}

                {mentor.aboutText && (
                  <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-foreground/70">
                    {mentor.aboutText}
                  </p>
                )}

                {mentor.introVideoUrl && (
                  <div className="mt-5">
                    <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-foreground/40">
                      Intro video
                    </p>
                    <VideoPlayer src={mentor.introVideoUrl} />
                  </div>
                )}

                {credentialItems.length > 0 && (
                  <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {credentialItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <div key={item.label} className="clay-inset px-3.5 py-3">
                          <div className="mb-0.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-foreground/40">
                            <Icon className="h-3 w-3" />
                            {item.label}
                          </div>
                          <p className="truncate text-sm font-semibold text-foreground">{item.value}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Expertise Showcase — the full "why" + score, as its own
                    callout beneath the credentials grid. Only renders when
                    admin has actually filled in "why expert at" — a bare
                    subject badge above is fine standing alone, but this
                    fuller block needs the explanation to be worth a whole
                    section. */}
                {mentor.whyExpertAt.trim() && (
                  <div className="clay-inset mt-3 rounded-2xl px-4 py-4">
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-foreground/40">
                      <Target className="h-3 w-3" />
                      Why {mentor.name.split(" ")[0]} is the expert here
                    </div>
                    <p className="text-sm leading-relaxed text-foreground/70">{mentor.whyExpertAt}</p>
                    {expertiseScoreLabel && (
                      <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[var(--mint-soft)] px-3 py-1 text-xs font-bold text-foreground">
                        <Trophy className="h-3 w-3" />
                        {expertiseScoreLabel}
                      </span>
                    )}
                  </div>
                )}

                {!user && (
                  <p className="mt-5 text-xs text-foreground/50">
                    <Link to="/auth" className="font-semibold text-[var(--sky-deep)] hover:underline">
                      Log in or sign up
                    </Link>{" "}
                    to purchase a batch or test below.
                  </p>
                )}
              </div>
            </div>

            {sessions.length > 0 && (
              <div className="clay p-5 sm:p-6">
                <h2 className="mb-4 text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
                  Book a session with {mentor.name.split(" ")[0]}
                </h2>
                <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {sessions.map((s) => (
                    <li key={s.id}>
                      <SessionCard s={s} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="clay p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Layers3 className="h-4 w-4 text-foreground/60" />
                  <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
                    Batches taught by {mentor.name.split(" ")[0]}
                  </h2>
                </div>
                {batches.length > 0 && (
                  <span className="clay-chip rounded-full px-2.5 py-0.5 text-[10px] font-bold text-foreground/60">
                    {batches.length}
                  </span>
                )}
              </div>

              {batches.length === 0 ? (
                <p className="text-sm text-foreground/60">Not currently assigned to any batch.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {batches.map((b) => (
                    <Link
                      key={b.id}
                      to="/course/$kind/$id"
                      params={{ kind: "mentorship", id: b.id }}
                      className="clay-inset group flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors duration-200 hover:border-primary"
                    >
                      <div className="clay flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                        {b.thumbnailUrl ? (
                          <img src={b.thumbnailUrl} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <Layers3 className="h-4 w-4 text-foreground/40" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{b.name}</p>
                        {b.track && (
                          <span className="mt-0.5 inline-block rounded-full bg-[var(--sky-soft)] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-foreground/70">
                            {b.track}
                          </span>
                        )}
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-foreground/30 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </Link>
                  ))}
                </div>
              )}
            </div>

            {/* ── Individual Tests — standalone Sold Tests by this mentor. ── */}
            <div className="clay p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Tag className="h-4 w-4 text-foreground/60" />
                  <h2 className="text-sm font-semibold uppercase tracking-[0.15em] text-foreground/60">
                    Individual tests by {mentor.name.split(" ")[0]}
                  </h2>
                </div>
                {soldTests && soldTests.length > 0 && (
                  <span className="clay-chip rounded-full px-2.5 py-0.5 text-[10px] font-bold text-foreground/60">
                    {soldTests.length}
                  </span>
                )}
              </div>

              {soldTests === null ? (
                <div className="flex justify-center py-6">
                  <Loader2 className="h-5 w-5 animate-spin text-foreground/40" />
                </div>
              ) : soldTests.length === 0 ? (
                <p className="text-sm text-foreground/60">No individual tests published yet.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {soldTests.map((t) => (
                    <Link
                      key={t.id}
                      to="/sold-test/$id"
                      params={{ id: t.id }}
                      className="clay-inset group flex items-center gap-3 rounded-2xl px-4 py-3 transition-colors duration-200 hover:border-primary"
                    >
                      <div className="clay flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                        <ClipboardList className="h-4 w-4 text-foreground/40" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-foreground">{t.name}</p>
                        <p className="mt-0.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wide text-foreground/50">
                          <span className="flex items-center gap-1">
                            <ClipboardList className="h-2.5 w-2.5" /> {t.totalQuestions}Q
                          </span>
                          <span className="flex items-center gap-1">
                            <Timer className="h-2.5 w-2.5" /> {t.durationMinutes}m
                          </span>
                          <span>₹{t.price}</span>
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-foreground/30 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}