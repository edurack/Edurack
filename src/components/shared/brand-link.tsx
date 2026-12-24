import { Link } from "@tanstack/react-router";

export function BrandLink({
  className = "",
  dashboard = false,
}: {
  className?: string;
  dashboard?: boolean;
}) {
  return (
    <Link
      to={dashboard ? "/dashboard" : "/"}
      className={`ed-brand ${className}`}
      aria-label={dashboard ? "Edurack dashboard" : "Edurack home"}
    >
      <img src="/edurack-logo.webp" alt="" width={36} height={41} />
      edurack
    </Link>
  );
}
