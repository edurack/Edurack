import { useId } from "react";

// Art for the Christmas & New Year stage: the gold cap of the glowing bauble, thin outline icons (snowflake, gift, bell, stocking, spark)
// and a solid blue asterisk. Inline SVG only (no image requests); callers mark them aria-hidden and pointer-events:none.

type Art = { className?: string };

/** The gold cap + hanging ring that sits on top of the bauble. */
export function BaubleCap({ className = "" }: Art) {
  const uid = useId().replace(/:/g, "");
  const gold = `xm-gold-${uid}`;
  const hole = `xm-hole-${uid}`;
  return (
    <svg aria-hidden="true" viewBox="0 0 120 96" className={className} focusable="false">
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#7a5418" />
          <stop offset="0.28" stopColor="#f2cf86" />
          <stop offset="0.5" stopColor="#b98a3a" />
          <stop offset="0.74" stopColor="#f6dc9a" />
          <stop offset="1" stopColor="#6e4a14" />
        </linearGradient>
        <radialGradient id={hole} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#000" />
          <stop offset="1" stopColor="#1a1206" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="17" rx="15" ry="14" fill="none" stroke={`url(#${gold})`} strokeWidth="5.5" />
      <path d="M26 86 32 46c1-6 14-11 28-11s27 5 28 11l6 40c-10 7-26 9-34 9s-24-2-34-9z" fill={`url(#${gold})`} />
      <ellipse cx="60" cy="46" rx="27" ry="9" fill={`url(#${hole})`} />
      <ellipse cx="60" cy="43.5" rx="27" ry="8" fill="none" stroke="#f6dc9a" strokeOpacity=".55" strokeWidth="1.2" />
      {Array.from({ length: 7 }, (_, i) => (
        <circle key={i} cx={34 + i * 8.7} cy={77 - Math.abs(i - 3) * 1.4} r="2.6" fill="#120c04" opacity=".85" />
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <circle key={i} cx={39 + i * 10.5} cy={65 - Math.abs(i - 2) * 1.2} r="2.2" fill="#120c04" opacity=".7" />
      ))}
    </svg>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.15, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function IconFlake({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={className} focusable="false" {...line}>
      {[0, 60, 120].map((deg) => (
        <g key={deg} transform={`rotate(${deg} 24 24)`}>
          <path d="M24 3v42M19 9l5 5 5-5M19 39l5-5 5 5M20 17l4 4 4-4M20 31l4-4 4 4" />
        </g>
      ))}
    </svg>
  );
}

export function IconGift({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={className} focusable="false" {...line}>
      <path d="M6 19h36v8H6zM9 27v16h30V27M24 19v24M24 19C18 8 10 10 13 16c1.5 3 7 3 11 3zM24 19c6-11 14-9 11-3-1.5 3-7 3-11 3z" />
    </svg>
  );
}

export function IconBell({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={className} focusable="false" {...line}>
      <path d="M24 6a2 2 0 0 1 2 2v1.4c5.4 1 9.5 5.8 9.5 11.6v6l3.8 7.5H8.7l3.8-7.5v-6c0-5.8 4.1-10.6 9.5-11.6V8a2 2 0 0 1 2-2zM19.5 38a4.6 4.6 0 0 0 9 0" />
    </svg>
  );
}

export function IconStocking({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={className} focusable="false" {...line}>
      <path d="M16 6h16v18l9 7.5c3 2.6 1.4 7.6-2.6 7.6-2.4 0-4-.9-5.8-2.7L17.5 29c-1-1-1.5-2-1.5-3.4zM16 13h16" />
    </svg>
  );
}

export function IconSpark({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 48 48" className={className} focusable="false" {...line}>
      <path d="M24 4c1.6 12 8 18.4 20 20-12 1.6-18.4 8-20 20-1.6-12-8-18.4-20-20 12-1.6 18.4-8 20-20z" />
    </svg>
  );
}

/** The solid blue six-armed asterisk (the one filled accent, like a single drop of colour). */
export function Asterisk({ className = "" }: Art) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={className} focusable="false" fill="currentColor">
      {[0, 60, 120].map((deg) => (
        <rect key={deg} x="10" y="1.5" width="4" height="21" rx="2" transform={`rotate(${deg} 12 12)`} />
      ))}
    </svg>
  );
}

