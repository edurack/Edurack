// One curated list for the visible directory and the text overview.
// Each destination is a public entry point without an account, token or filter.
import { TOOLS } from "./tools-list";

export const DIRECTORY = [
  {
    title: "Practice",
    description: "Start a timed test, browse earlier exam questions or revise a chapter.",
    links: [
      ["NEET and JEE previous year questions", "/pyq"],
      ["Free computer-based mock test", "/simulator/live"],
      ["NCERT Line by Line", "/ncert-line-by-line"],
      ["Free notes, papers and planners", "/free-resources"],
      ["Live mentorship sessions", "/mentorship-sessions"],
      ["Edurack Pro plans and features", "/pro"],
    ],
  },
  {
    title: "NEET guides",
    description: "Compare past papers and choose the chapters to revise first.",
    links: [
      ["NEET question of the day", "/neet/question-of-the-day"],
      ["NEET chapter weightage", "/neet/chapter-wise-weightage"],
      ["Physics chapters", "/neet/chapter-wise-weightage/physics"],
      ["Chemistry chapters", "/neet/chapter-wise-weightage/chemistry"],
      ["Botany chapters", "/neet/chapter-wise-weightage/botany"],
      ["Zoology chapters", "/neet/chapter-wise-weightage/zoology"],
      ["Most repeated NEET topics", "/neet/most-repeated-topics"],
      ["NEET paper analysis", "/neet/paper-analysis"],
    ],
  },
  {
    title: "JEE Main guides",
    description: "Check the syllabus, paper analysis and chapter trends for JEE Main.",
    links: [
      ["JEE Main 2027 study hub", "/jee-main-2027"],
      ["JEE Main resources", "/jee-main-2027/resources"],
      ["JEE Main syllabus", "/jee/syllabus"],
      ["JEE chapter weightage", "/jee/chapter-wise-weightage"],
      ["Physics chapters", "/jee/chapter-wise-weightage/physics"],
      ["Chemistry chapters", "/jee/chapter-wise-weightage/chemistry"],
      ["Maths chapters", "/jee/chapter-wise-weightage/maths"],
      ["High-weightage chapters", "/jee/high-weightage-chapters"],
      ["Chapter trends", "/jee/chapter-trends"],
      ["Repeated concepts", "/jee/most-repeated-concepts"],
      ["Removed chapters", "/jee/removed-chapters"],
      ["JEE paper analysis", "/jee/paper-analysis"],
    ],
  },
  {
    title: "Free tools",
    description: "Estimate a rank, work out a target score or plan your remaining study days.",
    links: [
      ["All calculators and planners", "/tools"],
      ...TOOLS.map((t) => [t.name, t.to] as const),
    ],
  },
  {
    title: "Inside Edurack",
    description: "Read exam advice and learn how the platform works.",
    links: [
      ["Edurack blog", "/blog"],
      ["Product updates", "/whats-new"],
      ["About Edurack", "/about"],
      ["Frequently asked questions", "/faq"],
      ["Apply as a mentor", "/join-mentor"],
      ["Internships", "/join-intern"],
    ],
  },
  {
    title: "Student support",
    description: "Find your account, get in touch or review the platform policies.",
    links: [
      ["Student sign-in guide", "/login"],
      ["Request a call", "/contact"],
      ["Certificate verification", "/verify"],
      ["Privacy policy", "/legal/privacy"],
      ["Refund policy", "/legal/refund"],
      ["Terms of use", "/legal/terms"],
    ],
  },
] as const;
