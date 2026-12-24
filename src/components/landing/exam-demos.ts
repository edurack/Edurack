// Sample (illustrative) data for the landing page's exam-aware demos: the exam picker,
// the embedded CBT simulator and the sample performance report all read from here,
// so switching exam changes every demo consistently. Not real student data.
export type DemoExam = "neet" | "jee" | "cuet" | "ipmat";
// Exams that are live today (practice picker and simulator tabs). CUET and IPMAT demo data is kept ready for launch:
// add the key here, and drop its "coming soon" markers on the homepage, when it goes live.
export const DEMO_EXAM_KEYS: DemoExam[] = ["neet", "jee"];

export type ExamDemo = {
  label: string;
  short: string;
  score: number;
  total: number;
  report: { s: string; v: number }[];
  focus: string[];
  sections: string[];
  activeSection: number;
  question: string;
  options: string[];
  answer: number;
  explanation: string;
};

export const EXAM_DEMOS: Record<DemoExam, ExamDemo> = {
  neet: {
    label: "NEET",
    short: "NEET (UG)",
    // Example Quick Mock: 12 correct, 6 incorrect and 2 skipped.
    score: 42,
    total: 80,
    report: [
      { s: "Physics", v: 60 },
      { s: "Chemistry", v: 75 },
      { s: "Biology", v: 67 },
    ],
    focus: ["Physics → Mechanics", "Biology → Plant Physiology"],
    sections: ["Physics", "Chemistry", "Botany", "Zoology"],
    activeSection: 2,
    question:
      "Which of the following plant tissues is responsible for secondary growth in dicot stems?",
    answer: 2,
    explanation:
      "Vascular cambium adds secondary xylem and phloem. Cork cambium forms the protective outer tissues. Both contribute to secondary growth.",
    options: ["Vascular cambium", "Cork cambium", "Both A and B", "Apical meristem"],
  },
  jee: {
    label: "JEE",
    short: "JEE Main",
    // Example Quick Mock: 14 correct, 5 incorrect and 1 skipped.
    score: 51,
    total: 80,
    report: [
      { s: "Physics", v: 50 },
      { s: "Chemistry", v: 86 },
      { s: "Maths", v: 83 },
    ],
    focus: ["Physics → Rotational Motion", "Maths → Coordinate Geometry"],
    sections: ["Physics", "Chemistry", "Maths"],
    activeSection: 2,
    question: "What is the value of the definite integral of sin x from 0 to π?",
    answer: 2,
    explanation:
      "An antiderivative of sin x is −cos x. At π and 0 its values are 1 and −1, so the difference is 2.",
    options: ["0", "1", "2", "π"],
  },
  cuet: {
    label: "CUET",
    short: "CUET (UG)",
    score: 160,
    total: 250,
    report: [
      { s: "English", v: 80 },
      { s: "General Test", v: 58 },
      { s: "Domain Subject", v: 45 },
    ],
    focus: ["Domain Subject → Unit 3", "General Test → Quantitative Reasoning"],
    sections: ["English", "Domain Subject", "General Test"],
    activeSection: 2,
    question: "Find the next number in the series: 2, 6, 12, 20, 30, ?",
    answer: 2,
    explanation: "The gaps are 4, 6, 8 and 10. Add 12 to 30 to get 42.",
    options: ["36", "40", "42", "48"],
  },
  ipmat: {
    label: "IPMAT",
    short: "IPMAT",
    score: 240,
    total: 400,
    report: [
      { s: "Quantitative Ability", v: 48 },
      { s: "Verbal Ability", v: 72 },
    ],
    focus: ["Quant → Number Systems", "Quant → Algebra"],
    sections: ["Quantitative Ability", "Verbal Ability"],
    activeSection: 0,
    question: "If x + 1/x = 3, what is the value of x² + 1/x²?",
    answer: 1,
    explanation: "Squaring both sides gives x² + 2 + 1/x² = 9. Subtract 2 to get 7.",
    options: ["5", "7", "9", "11"],
  },
};
