import { useId } from "react";
// Original decorative icons for the four primary tasks.
export function ActionArt({ kind }: { kind: "ncert" | "questions" | "testCore" | "bundles" }) {
  const id = useId();
  const c = {
    ncert: ["#80aaff", "#3565f9", "#1c41cc"],
    questions: ["#c69bff", "#8950f9", "#5029ba"],
    testCore: ["#ffbd7c", "#ff8747", "#e95226"],
    bundles: ["#78dddf", "#28bfc6", "#0a808d"],
  }[kind];
  const paint = "url(#" + id + ")";
  return (
    <svg viewBox="0 0 112 90" aria-hidden className="admin-art" fill="none">
      <defs>
        <linearGradient id={id} x2=".9" y2="1">
          <stop stopColor={c[0]} />
          <stop offset=".65" stopColor={c[1]} />
          <stop offset="1" stopColor={c[2]} />
        </linearGradient>
      </defs>
      <g fill={c[1]} opacity=".67">
        <path d="M16 17q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6M91 48q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5" />
        <circle cx="86" cy="12" r="2" />
        <circle cx="22" cy="70" r="1.5" />
      </g>
      <g className="ed-object">
        {kind === "ncert" ? (
          <g transform="rotate(-14 55 45)">
            <rect x="32" y="15" width="48" height="63" rx="7" fill={c[2]} />
            <rect x="35" y="57" width="43" height="18" rx="4" fill="white" />
            <path d="M39 71H78" stroke="#acc0ff" strokeWidth="1.5" />
            <rect x="32" y="10" width="48" height="57" rx="6" fill={paint} />
            <path d="M40 11v55" stroke={c[2]} opacity=".45" strokeWidth="1.5" />
            <path d="M47 23h24m-24 6h15" stroke="white" strokeWidth="3" strokeLinecap="round" />
            <path d="M60 68h10v13l-5-3-5 3z" fill="#ffbd55" />
            <path d="M55 42l8-4 8 4-8 4zm3 3v4q5 4 10 0v-4" fill="white" />
          </g>
        ) : kind === "questions" ? (
          <g>
            <rect
              x="32"
              y="13"
              width="46"
              height="61"
              rx="6"
              transform="rotate(-10 55 44)"
              fill={paint}
            />
            <g transform="rotate(7 55 44)">
              <rect x="36" y="15" width="44" height="59" rx="5" fill="white" stroke={c[0]} />
              {[28, 41, 54].map((y) => (
                <g key={y} transform={"translate(44 " + y + ")"}>
                  <circle cx="2" cy="0" r="3" stroke={c[1]} strokeWidth="1.7" />
                  <path d="M11 0h16" stroke={c[0]} strokeWidth="3" strokeLinecap="round" />
                </g>
              ))}
            </g>
            <g transform="rotate(32 76 47)">
              <rect x="72" y="29" width="10" height="39" rx="1" fill={paint} />
              <rect x="72" y="24" width="10" height="8" rx="3" fill="#ffab70" />
              <path d="M72 67h10l-5 10z" fill="#ffbf90" />
              <path d="M75 73h4l-2 5z" fill="#3d2579" />
            </g>
          </g>
        ) : kind === "testCore" ? (
          <g transform="rotate(12 56 45)">
            <path
              d="M56 13v8m-5-9h10m16 15 4-5"
              stroke={c[2]}
              strokeWidth="6"
              strokeLinecap="round"
            />
            <circle cx="56" cy="49" r="30" fill={c[2]} />
            <circle cx="56" cy="46" r="30" fill={paint} />
            <circle cx="56" cy="46" r="23" fill="white" />
            <path d="M56 26a20 20 0 0 1 17 30L56 46Z" fill="#ffdbc9" />
            <path d="M56 30v16l12 6" stroke={c[2]} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="56" cy="46" r="3.5" fill={c[1]} />
          </g>
        ) : (
          <g>
            {[31, 18, 5].map((dy, i) => (
              <g key={dy} transform={"translate(0 " + dy + ")"}>
                <path d="M23 28v6l33 17 33-17v-6" fill={c[2]} />
                <path d="M23 28l33-17 33 17-33 17z" fill={i === 2 ? paint : "#94e7ee"} />
                <path d="M23 28v6l33 17v-6" fill={c[1]} />
              </g>
            ))}
            <path
              d="M43 33l13-7 13 7-13 7z"
              stroke="white"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
