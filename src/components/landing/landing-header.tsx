import { Link, useLocation } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { IconArrowUpRight, IconCrown, IconMenu2, IconSearch, IconX } from "@tabler/icons-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth-context";
import { TOOLS } from "@/lib/tools-list";

const links = [
  { href: "#simulator", label: "Practice" },
  { href: "#quick-mock", label: "Mock tests" },
  { href: "#mentors", label: "Mentors" },
  { href: "#resources", label: "Resources" },
];

const destinations = [
  { name: "Study directory and all exam guides", to: "/explore" },
  { name: "NCERT Line by Line", to: "/ncert-line-by-line" },
  { name: "NEET chapter-wise PYQs", to: "/pyq", exam: "neet" },
  { name: "JEE chapter-wise PYQs", to: "/pyq", exam: "jee" },
  { name: "CBT practice and mock test simulator", to: "/simulator/live" },
  { name: "Free notes, papers and PDFs", to: "/free-resources" },
  { name: "NEET chapter weightage", to: "/neet/chapter-wise-weightage" },
  { name: "JEE chapter weightage", to: "/jee/chapter-wise-weightage" },
  { name: "Mentorship sessions", to: "/mentorship-sessions" },
  { name: "JEE Main 2027 resources", to: "/jee-main-2027" },
  { name: "NEET paper analysis", to: "/neet/paper-analysis" },
  { name: "JEE paper analysis", to: "/jee/paper-analysis" },
  ...TOOLS,
  { name: "Blog", to: "/blog" },
  { name: "Edurack Pro plans", to: "/pro" },
  { name: "Contact and support", to: "/contact" },
] as const;

function ResourceSearch({ closeMenu }: { closeMenu: () => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const terms = query.trim().toLowerCase().replace("previous year questions", "pyq").split(/\s+/);
  const matches = destinations.filter(({ name }) =>
    terms.every((term) => name.toLowerCase().includes(term)),
  );
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        closeMenu();
        setQuery("");
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <button className="ed-icon-button" aria-label="Search Edurack" type="button">
          <IconSearch size={21} stroke={1.8} />
        </button>
      </DialogTrigger>
      <DialogContent className="w-[min(92vw,500px)] rounded-3xl bg-white p-6 sm:rounded-3xl">
        <DialogTitle className="text-xl font-bold">Search Edurack</DialogTitle>
        <DialogDescription className="sr-only">
          Find practice, guides and exam tools.
        </DialogDescription>
        <input
          autoFocus
          type="search"
          aria-label="Search resources"
          placeholder="Search practice, guides and tools…"
          className="min-h-12 w-full rounded-xl border border-slate-300 px-4 text-base focus-visible:outline-blue-600"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="max-h-[min(46dvh,380px)] overflow-y-auto">
          {matches.map((result) => (
            <Link
              key={result.name}
              to={result.to}
              search={"exam" in result ? { exam: result.exam } : undefined}
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-blue-50 focus-visible:bg-blue-50"
            >
              {result.name} <IconArrowUpRight size={16} aria-hidden />
            </Link>
          ))}
          {!matches.length && (
            <p role="status" className="p-3 text-sm">
              No matches. Try “NEET”, “JEE” or “notes”.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function LandingHeader({ authReturn }: { authReturn?: string }) {
  const home = useLocation({ select: (location) => location.pathname === "/" });
  const [open, setOpen] = useState(false);
  const { user } = useAuth();
  const menu = useRef<HTMLButtonElement>(null);
  const header = useRef<HTMLElement>(null);
  const close = () => setOpen(false);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!header.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        menu.current?.focus();
      }
    };
    document.addEventListener("keydown", escape);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("keydown", escape);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);
  return (
    <header ref={header} className="ed-header sticky">
      {home && (
        <a href="#ed-heading" className="sr-only focus:not-sr-only">
          Skip to content
        </a>
      )}
      <div className="ed-bar">
        <Link to="/" aria-label="Edurack home" className="ed-brand" onClick={close}>
          <img src="/edurack-logo.webp" width={36} height={41} alt="" />
          edurack
        </Link>
        <div className="ed-account">
          <ResourceSearch closeMenu={close} />
          {user ? (
            <Link to="/dashboard" className="ed-signup">
              Dashboard
            </Link>
          ) : (
            <>
              <Link
                to="/auth"
                search={{ tab: "signin", redirect: authReturn }}
                className="ed-login"
              >
                Log in
              </Link>
              <Link
                to="/auth"
                search={{ tab: "signup", redirect: authReturn }}
                className="ed-signup"
              >
                Sign up
              </Link>
            </>
          )}
          <button
            type="button"
            ref={menu}
            className="ed-icon-button ed-toggle"
            aria-expanded={open}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-controls="ed-nav"
            onClick={() => setOpen(!open)}
          >
            {open ? <IconX /> : <IconMenu2 />}
          </button>
        </div>
        <nav id="ed-nav" data-open={open} aria-label="Main navigation" data-home={home}>
          {home ? (
            links.map(({ href, label }) => (
              <a key={href} href={href} onClick={close}>
                {label}
              </a>
            ))
          ) : (
            <>
              <Link to="/pyq" onClick={close}>
                Practice
              </Link>
              <Link to="/simulator/live" onClick={close}>
                Mock tests
              </Link>
              <Link to="/mentorship-sessions" onClick={close}>
                Mentors
              </Link>
              <Link to="/free-resources" onClick={close}>
                Resources
              </Link>
              <Link to="/tools" onClick={close}>
                Free tools
              </Link>
            </>
          )}
          <Link to="/blog" onClick={close}>
            Blog
          </Link>
          <Link to="/pro" className="ed-pro" onClick={close}>
            <IconCrown size={16} stroke={2} aria-hidden /> Pro
          </Link>
          <Link to="/ncert-line-by-line" className="ed-mobile-link" onClick={close}>
            NCERT Line by Line
          </Link>
          {home && (
            <Link to="/tools" className="ed-mobile-link" onClick={close}>
              Free tools
            </Link>
          )}
          <Link to="/contact" className="ed-mobile-link" onClick={close}>
            Contact
          </Link>
          {!user && (
            <Link
              to="/auth"
              search={{ tab: "signin", redirect: authReturn }}
              onClick={close}
              className="ed-mobile-link ed-menu-login"
            >
              Log in
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
