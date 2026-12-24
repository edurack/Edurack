import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { LandingHeader } from "./landing-header";
import { motion } from "motion/react";
import {
  IconBrandInstagram as Instagram,
  IconBrandLinkedin as Linkedin,
  IconBrandX as Twitter,
  IconBrandYoutube as Youtube,
  IconAt as AtSign,
  IconMessageCircle as MessageSquare,
} from "@tabler/icons-react";
import { PREMIUM_BTN, GHOST_BTN } from "@/components/landing/HeroMotion";

export const EASE = [0.22, 1, 0.36, 1] as const;
export const INK = "bg-[#0d1830] text-white";
export const WRAP = "mx-auto max-w-6xl px-4 sm:px-6";

const LAUNCH_DATE_LABEL = "Launched 10 September 2026";

export function Rise({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={false}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-70px" }}
      transition={{ duration: 0.7, delay, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}

export function Title({
  light,
  bold,
  dark = false,
}: {
  light: string;
  bold: string;
  dark?: boolean;
}) {
  return (
    <h2
      className={`font-display text-4xl leading-[1.05] tracking-tight sm:text-5xl ${
        dark ? "text-white" : "text-foreground"
      }`}
    >
      <span className="block font-bold">{light}</span>
      <em className={dark ? "er-script text-white" : "er-script text-primary"}>{bold}</em>
    </h2>
  );
}

// Retain the original props for existing guide and article routes.
export function SiteHeader(_props: { backLabel?: string }) {
  return <LandingHeader />;
}

type FooterLink = { label: string; to: string };
const footerColumns: { title: string; links: FooterLink[] }[] = [
  {
    title: "Product",
    links: [
      { label: "Study directory", to: "/explore" },
      { label: "About us", to: "/about" },
      { label: "CBT Simulator", to: "/simulator/live" },
      { label: "Dashboard", to: "/dashboard" },
      { label: "Mentorship sessions", to: "/mentorship-sessions" },
      { label: "Edurack Pro", to: "/pro" },
      { label: "Become a mentor", to: "/join-mentor" },
      { label: "Internships", to: "/join-intern" },
      { label: "Blog", to: "/blog" },
      { label: "Free resources", to: "/free-resources" },
    ],
  },
  {
    title: "NEET guides",
    links: [
      { label: "Chapter-wise weightage", to: "/neet/chapter-wise-weightage" },
      { label: "Physics weightage", to: "/neet/chapter-wise-weightage/physics" },
      { label: "Chemistry weightage", to: "/neet/chapter-wise-weightage/chemistry" },
      { label: "Botany weightage", to: "/neet/chapter-wise-weightage/botany" },
      { label: "Zoology weightage", to: "/neet/chapter-wise-weightage/zoology" },
      { label: "PYQ practice", to: "/pyq" },
      { label: "NCERT Line by Line", to: "/ncert-line-by-line" },
      { label: "Paper analysis", to: "/neet/paper-analysis" },
      { label: "Most repeated topics", to: "/neet/most-repeated-topics" },
      { label: "Question of the day", to: "/neet/question-of-the-day" },
      { label: "NEET 2027 countdown", to: "/tools/neet-countdown" },
      { label: "Free NEET & JEE tools", to: "/tools" },
    ],
  },
  {
    title: "JEE guides",
    links: [
      { label: "JEE Main 2027 hub", to: "/jee-main-2027" },
      { label: "JEE Main 2027 countdown", to: "/tools/jee-main-countdown" },
      { label: "JEE rank calculator", to: "/tools/jee-main-percentile-calculator" },
      { label: "Chapter-wise weightage", to: "/jee/chapter-wise-weightage" },
      { label: "Physics weightage", to: "/jee/chapter-wise-weightage/physics" },
      { label: "Chemistry weightage", to: "/jee/chapter-wise-weightage/chemistry" },
      { label: "Maths weightage", to: "/jee/chapter-wise-weightage/maths" },
      { label: "JEE syllabus 2026", to: "/jee/syllabus" },
      { label: "Paper analysis", to: "/jee/paper-analysis" },
      { label: "High-weightage chapters", to: "/jee/high-weightage-chapters" },
      { label: "Most repeated concepts", to: "/jee/most-repeated-concepts" },
      { label: "PYQ practice", to: "/pyq" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Free tools", to: "/tools" },
      { label: "FAQ", to: "/faq" },
      { label: "What's new", to: "/whats-new" },
      { label: "Help centre", to: "/help" },
      { label: "Contact us", to: "/contact" },
      { label: "Verify certificate", to: "/verify" },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Terms", to: "/legal/terms" },
      { label: "Privacy", to: "/legal/privacy" },
      { label: "Refund", to: "/legal/refund" },
    ],
  },
];

const socialLinks = [
  { name: "LinkedIn", href: "https://www.linkedin.com/company/edurack", icon: Linkedin },
  { name: "Threads", href: "https://threads.net/@edurack.in", icon: AtSign },
  { name: "YouTube", href: "https://youtube.com/@edurack", icon: Youtube },
  { name: "Instagram", href: "https://instagram.com/edurack.in", icon: Instagram },
  { name: "X (Twitter)", href: "https://x.com/edurack_", icon: Twitter },
  { name: "Reddit", href: "https://www.reddit.com/user/Edurack/", icon: MessageSquare },
];

export function SiteFooter() {
  return (
    <footer id="connect" className={`ed-footer ${INK} pb-10 pt-16`}>
      <div className={WRAP}>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:grid-cols-[1.4fr_1fr_1fr_1fr_.9fr_.75fr]">
          <div className="col-span-2 sm:col-span-3 lg:col-span-1">
            <Link to="/" className="ed-brand">
              <img src="/edurack-logo.webp" alt="" width={38} height={43} />
              edurack
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-white/60">
              <strong className="text-white">edurack.in</strong> is an independent platform for
              exam-format CBT practice and mentorship for NEET and JEE aspirants.
            </p>
            <p className="mt-2 max-w-xs text-sm text-white/65">
              Founded by Vishal Sharma, Tarun Yadav and Archita Priyadarshinee. {LAUNCH_DATE_LABEL}.
            </p>
            <div className="mt-5 flex flex-wrap gap-1">
              {socialLinks.map((s) => (
                <a
                  key={s.name}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.name}
                  className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-white/70 transition-colors hover:border-white/40 hover:text-white"
                >
                  <s.icon className="h-[18px] w-[18px]" />
                </a>
              ))}
            </div>
          </div>
          {footerColumns.map((c) => (
            <div key={c.title} id={c.title === "Product" ? "marketplace" : undefined}>
              <p className="font-display text-sm font-bold">{c.title}</p>
              <ul className="mt-3 space-y-1">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      to={l.to}
                      search={
                        l.to === "/pyq"
                          ? { exam: c.title.startsWith("JEE") ? "jee" : "neet" }
                          : undefined
                      }
                      className="inline-flex min-h-9 items-center text-sm text-white/60 transition-colors hover:text-white"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-12 border-t border-white/10 pt-6 text-xs text-white/65">
          © {new Date().getFullYear()} EDURACK (edurack.in). All rights reserved.
        </p>
        <p className="mt-2 text-xs text-white/65">
          Edurack is the platform at edurack.in only. We are not affiliated with any other company
          or website named &quot;EduRack&quot; or &quot;Edurack Technologies&quot;.
        </p>
      </div>
    </footer>
  );
}

export { PREMIUM_BTN, GHOST_BTN };
