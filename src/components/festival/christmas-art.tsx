import { useId } from "react";

// The "UI-ready" assets of the Christmas & New Year look: gift, pine tree, pine branch, snowflake, sparkle, fairy lights and a snow drift.
// Pure inline SVG (no image requests), aria-hidden and pointer-events:none via the callers, so they can never block a click or be read out.
// Gradient ids are unique per instance (useId) because a gradient inside a hidden <svg> does not resolve for another <svg> sharing its id.

type Art = { className?: string };

/** A white gift box with a blue ribbon and bow, and a small gold-ribboned box beside it. */
export function GiftBox({ className = "" }: Art) {
  const uid = useId().replace(/:/g, "");
  const box = `xm-box-${uid}`;
  const rib = `xm-rib-${uid}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 170 150" className={className} focusable="false">
      <defs>
        <linearGradient id={box} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#d9e6fb" />
        </linearGradient>
        <linearGradient id={rib} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3b82f6" />
          <stop offset="1" stopColor="#1247c7" />
        </linearGradient>
      </defs>
      <ellipse cx="84" cy="144" rx="74" ry="6" fill="#1e3a8a" opacity=".12" />
      {/* small box */}
      <rect x="116" y="98" width="46" height="44" rx="5" fill={`url(#${box})`} />
      <rect x="112" y="90" width="54" height="14" rx="4" fill="#f4f8ff" stroke="#d3e0f7" />
      <rect x="135" y="90" width="8" height="52" fill="#f2c14e" />
      <path d="M139 90c-9-14-22-8-14 0 5 4 10 2 14 0zm0 0c9-14 22-8 14 0-5 4-10 2-14 0z" fill="#f2c14e" />
      {/* big box */}
      <rect x="18" y="62" width="100" height="80" rx="6" fill={`url(#${box})`} />
      <rect x="12" y="46" width="112" height="24" rx="5" fill="#f4f8ff" stroke="#d3e0f7" />
      <rect x="60" y="46" width="16" height="96" fill={`url(#${rib})`} />
      <path d="M68 46C40 6 8 26 38 46c12 7 24 2 30 0zM68 46C96 6 128 26 98 46c-12 7-24 2-30 0z" fill={`url(#${rib})`} />
      <path d="M68 46C52 22 30 28 42 42M68 46C84 22 106 28 94 42" fill="none" stroke="#1a56d6" strokeWidth="1.5" opacity=".5" />
      <circle cx="68" cy="46" r="8" fill="#1a56d6" />
      <rect x="18" y="62" width="100" height="6" rx="3" fill="#1e3a8a" opacity=".06" />
    </svg>
  );
}

/** A small snowy fir tree. */
export function PineTree({ className = "" }: Art) {
  const uid = useId().replace(/:/g, "");
  const g = `xm-fir-${uid}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 64 92" className={className} focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3f9a63" />
          <stop offset="1" stopColor="#1d5e3b" />
        </linearGradient>
      </defs>
      <rect x="28" y="76" width="8" height="12" rx="1.5" fill="#7a4a25" />
      <path d="M32 4 50 32H40l16 22H38l20 24H6l20-24H8l16-22H14z" fill={`url(#${g})`} />
      <path d="M32 4l8 12c-5 2-11 2-16 0zM21 34c6 3 16 3 22 0l5 7c-9 3-23 3-32 0zM13 58c11 4 27 4 38 0l5 7c-14 5-34 5-48 0z" fill="#fff" opacity=".92" />
    </svg>
  );
}

/** A pine branch with needles and a pinecone. Needles are generated, so the markup stays short. */
export function PineBranch({ className = "" }: Art) {
  const needles = Array.from({ length: 22 }, (_, i) => {
    const x = 14 + i * 8;
    const y = 54 - ((x - 8) * 22) / 184;
    const len = 15 + ((i * 7) % 9);
    return { x, y, len };
  });
  return (
    <svg aria-hidden="true" viewBox="0 0 200 84" className={className} focusable="false">
      <path d="M6 55C60 52 130 42 194 30" fill="none" stroke="#6b4a2b" strokeWidth="3" strokeLinecap="round" />
      <g stroke="#2f7d4f" strokeWidth="3.2" strokeLinecap="round">
        {needles.map(({ x, y, len }, i) => (
          <g key={i}>
            <line x1={x} y1={y} x2={x + len * 0.5} y2={y - len * 0.85} />
            <line x1={x} y1={y} x2={x + len * 0.55} y2={y + len * 0.8} />
            {i % 2 === 0 && <line x1={x} y1={y} x2={x + len * 0.95} y2={y - len * 0.2} stroke="#3c9462" />}
          </g>
        ))}
      </g>
      <ellipse cx="118" cy="47" rx="9" ry="13" fill="#8a5a33" transform="rotate(20 118 47)" />
      <path d="M111 42l14 8M110 48l15 8M113 54l12 6" stroke="#5e3c20" strokeWidth="1.4" opacity=".7" />
    </svg>
  );
}

/** A six-armed snowflake that takes its colour from `currentColor`. */
export function Snowflake({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="-12 -12 24 24" className={className} focusable="false" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round">
      {[0, 60, 120].map((deg) => (
        <g key={deg} transform={`rotate(${deg})`}>
          <line x1="0" y1="-10" x2="0" y2="10" />
          <path d="M-2.6 -7.4 0 -5l2.6-2.4M-2.6 7.4 0 5l2.6 2.4" />
        </g>
      ))}
    </svg>
  );
}

/** A four-point gold sparkle. */
export function Sparkle({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} focusable="false">
      <path d="M12 0c.9 6.8 5.2 11.1 12 12-6.8.9-11.1 5.2-12 12-.9-6.8-5.2-11.1-12-12C6.8 11.1 11.1 6.8 12 0z" fill="#f6c244" />
    </svg>
  );
}

/** A short string of warm fairy lights (decor for the launch banner and the hero visual). */
export function FairyLights({ className = "" }: Art) {
  const bulbs: [number, number, string][] = [
    [18, 19, "#ffd978"],
    [52, 27, "#ffe9a8"],
    [88, 21, "#ffd978"],
    [126, 26, "#ffe9a8"],
    [164, 18, "#ffd978"],
  ];
  return (
    <svg aria-hidden="true" viewBox="0 0 200 44" className={className} focusable="false">
      <path d="M0 8C20 22 36 22 56 12S92 4 112 16s40 10 56 0 24-6 32-2" fill="none" stroke="#6b7a99" strokeWidth="1.2" opacity=".55" />
      {bulbs.map(([x, y, c], i) => (
        <g key={i}>
          <circle cx={x} cy={y + 4} r="9" fill={c} opacity=".22" />
          <ellipse cx={x} cy={y + 4} rx="3.4" ry="4.6" fill={c} />
          <rect x={x - 1.4} y={y - 1} width="2.8" height="3" rx=".8" fill="#6b7a99" opacity=".7" />
        </g>
      ))}
    </svg>
  );
}

/** A soft snow drift for the bottom edge of a card. Stretches to its container. */
export function SnowDrift({ className = "" }: Art) {
  const uid = useId().replace(/:/g, "");
  const g = `xm-drift-${uid}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 400 90" preserveAspectRatio="none" className={className} focusable="false">
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#dfeaff" />
        </linearGradient>
      </defs>
      <path d="M0 90V52C40 30 92 38 142 48S240 22 300 40s80 6 100-6v56z" fill="#eaf1ff" />
      <path d="M0 90V66c50-20 110-14 170-4s150-18 230-2v30z" fill={`url(#${g})`} />
    </svg>
  );
}
