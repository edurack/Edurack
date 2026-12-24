import { Link, useNavigate } from "@tanstack/react-router";
import {
  IconHelpCircle,
  IconShoppingBag,
  IconChevronDown,
  IconLogout,
  IconLifebuoy,
  IconUser,
  IconDashboard,
  IconNotebook,
  IconCalendarEvent,
  IconBook2,
  IconCalculator,
} from "@tabler/icons-react";
import type { User } from "firebase/auth";
import { signOutUser } from "@/lib/firebase";
import { LandingHeader } from "@/components/landing/landing-header";
import { BrandLink } from "@/components/shared/brand-link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const studyLinks = [
  { to: "/dashboard", label: "Dashboard", icon: IconDashboard },
  { to: "/pyq", label: "Practice", icon: IconBook2 },
  { to: "/notebook", label: "Notebook", icon: IconNotebook },
  { to: "/my-sessions", label: "My sessions", icon: IconCalendarEvent },
  { to: "/tools", label: "Free tools", icon: IconCalculator },
] as const;

const accountLinks = [
  { to: "/profile", label: "My profile", icon: IconUser },
  { to: "/purchases", label: "My purchases", icon: IconShoppingBag },
  { to: "/tickets", label: "Support tickets", icon: IconLifebuoy },
  { to: "/help", label: "Help", icon: IconHelpCircle },
] as const;

export function AppHeader({
  user,
  displayName,
  authReturn,
}: {
  user: User | null;
  displayName?: string;
  authReturn?: string;
}) {
  const navigate = useNavigate();
  if (!user) return <LandingHeader authReturn={authReturn} />;

  async function handleSignOut() {
    await signOutUser();
    navigate({ to: "/auth" });
  }

  return (
    <header className="er-student-bar sticky top-0 z-30">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <BrandLink dashboard />
        <nav className="hidden items-center lg:flex" aria-label="Study navigation">
          {studyLinks.map(({ to, label }) => (
            <Link key={to} to={to}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/purchases" aria-label="My purchases" className="ed-icon-button">
            <IconShoppingBag size={21} stroke={1.7} />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Account and navigation"
                className="flex h-11 items-center gap-2 rounded-full border bg-white pl-1 pr-2.5"
              >
                <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-secondary text-primary">
                  {user.photoURL ? (
                    <img src={user.photoURL} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <IconUser size={18} />
                  )}
                </span>
                <IconChevronDown size={16} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" sideOffset={10} className="er-user-menu">
              <div className="px-3 py-2">
                <p className="truncate text-sm font-bold">
                  {displayName || user.displayName || "Student"}
                </p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
              <DropdownMenuSeparator />
              <div className="lg:hidden">
                {studyLinks.map(({ to, label, icon: Icon }) => (
                  <DropdownMenuItem asChild key={to}>
                    <Link to={to}>
                      <Icon size={18} />
                      {label}
                    </Link>
                  </DropdownMenuItem>
                ))}
                <DropdownMenuSeparator />
              </div>
              {accountLinks.map(({ to, label, icon: Icon }) => (
                <DropdownMenuItem asChild key={to}>
                  <Link to={to}>
                    <Icon size={18} />
                    {label}
                  </Link>
                </DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={handleSignOut}>
                <IconLogout size={18} />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
