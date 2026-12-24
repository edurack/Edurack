import type { ReactNode } from "react";
import { IconSparkles } from "@tabler/icons-react";

export function PageIntro({
  label,
  title,
  accent,
  children,
  icon,
}: {
  label: string;
  title: string;
  accent: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <header className="er-intro">
      <div className="er-eyebrow">
        {icon ?? <IconSparkles size={16} aria-hidden />}
        {label}
      </div>
      <h1>
        {title} <em className="er-script">{accent}</em>
      </h1>
      <p>{children}</p>
    </header>
  );
}
