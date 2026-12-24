import { createFileRoute } from "@tanstack/react-router";
import { IconArrowUpRight } from "@tabler/icons-react";
import { SiteHeader, SiteFooter } from "@/components/landing/site-chrome";
import { PageIntro } from "@/components/shared/page-intro";
import { DIRECTORY } from "@/lib/public-directory";
import { breadcrumbJsonLd, pageHead, SITE_URL } from "@/lib/seo";

const destinations = DIRECTORY.flatMap((section) =>
  section.links.map(([name, path]) => ({ name, path })),
);
export const Route = createFileRoute("/explore")({
  head: () =>
    pageHead({
      title: "NEET and JEE study directory",
      path: "/explore",
      description:
        "Find Edurack’s NEET and JEE mock tests, chapter guides, study planners, NCERT practice, mentor sessions and free resources.",
      jsonLd: [
        breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Study directory", path: "/explore" },
        ]),
        {
          "@context": "https://schema.org",
          "@type": "ItemList",
          name: "Edurack study directory",
          itemListElement: destinations.map(({ name, path }, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name,
            url: SITE_URL + path,
          })),
        },
      ],
    }),
  component: Explore,
});

function Explore() {
  return (
    <>
      <SiteHeader />
      <main className="er-library mx-auto max-w-6xl px-5 pb-20">
        <PageIntro title="Explore" accent="Edurack." label="Study directory">
          Find a chapter, practise a paper or plan your next week of study.
        </PageIntro>
        <div className="grid items-start gap-5 md:grid-cols-2">
          {DIRECTORY.map(({ title, description, links }) => (
            <section key={title} className="clay px-5 py-6 sm:p-7">
              <h2 className="text-2xl font-bold tracking-tight">{title}</h2>
              <p className="mb-4 mt-2 text-sm leading-relaxed text-muted-foreground">
                {description}
              </p>
              <ul className="divide-y">
                {links.map(([name, path]) => (
                  <li key={path}>
                    <a
                      href={path}
                      className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm font-semibold text-primary hover:underline"
                    >
                      {name}
                      <IconArrowUpRight className="shrink-0" size={17} aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
