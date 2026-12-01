import { Building2, Car, Heart, Home, Search, UserRound } from "lucide-react";
import { useSelector } from "react-redux";
import { Link, NavLink, Outlet } from "react-router-dom";

import { useShortlist } from "../lib/idStore";
import { INFO_LINKS, PUBLIC_LINKS } from "../lib/navigation";
import { selectAuthStatus } from "../store/authSlice";
import { openCommandPalette } from "./CommandPalette";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import SearchButton from "./SearchButton";
import ThemeToggle from "./ThemeToggle";
import { IconButton } from "./ui";
import UserMenu from "./UserMenu";

const TABS = [
  { to: "/", label: "Home", icon: Home, end: true },
  { to: "/houses", label: "Houses", icon: Building2 },
  { to: "/vehicles", label: "Vehicles", icon: Car },
  { to: "/saved", label: "Saved", icon: Heart },
];

export default function PublicLayout() {
  const signedIn = useSelector(selectAuthStatus) === "signedIn";
  const saved = useShortlist().ids.length;

  return (
    <div className="flex min-h-screen flex-col pb-16 md:pb-0">
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-gold px-4 py-2 font-bold text-royal focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-30 border-b border-white/10 bg-royal/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 md:px-8">
          <Link to="/" aria-label="TrustBridge254 home" className="rounded-lg">
            <Logo />
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {PUBLIC_LINKS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold transition ${
                    isActive
                      ? "bg-white/10 text-gold"
                      : "text-sky hover:bg-white/5 hover:text-white"
                  }`
                }
              >
                <Icon size={18} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1.5">
            <SearchButton />
            <IconButton
              label="Search"
              icon={Search}
              onClick={openCommandPalette}
              className="text-sky hover:bg-white/10 hover:text-white lg:hidden"
            />
            <NavLink
              to="/saved"
              aria-label={saved ? `Saved listings, ${saved}` : "Saved listings"}
              title="Saved listings"
              className={({ isActive }) =>
                `relative hidden h-11 w-11 items-center justify-center rounded-xl transition md:flex ${
                  isActive ? "bg-white/10 text-gold" : "text-sky hover:bg-white/10 hover:text-white"
                }`
              }
            >
              <Heart size={20} aria-hidden="true" />
              {saved > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1 right-1 flex h-4 min-w-4 animate-scale-in items-center justify-center rounded-full bg-gold px-1 text-[10px] font-extrabold text-royal"
                >
                  {saved}
                </span>
              )}
            </NavLink>
            <ThemeToggle className="text-sky hover:bg-white/10 hover:text-white" />
            {signedIn ? (
              <>
                <NotificationBell tone="dark" />
                <UserMenu />
              </>
            ) : (
              <>
                <Link
                  to="/sign-in"
                  className="hidden min-h-11 items-center rounded-xl px-3 font-semibold text-white hover:text-gold sm:flex"
                >
                  Sign in
                </Link>
                <Link
                  to="/register"
                  className="hidden min-h-11 items-center rounded-xl px-4 font-bold text-white ring-1 ring-white/40 transition hover:bg-white/10 sm:flex"
                >
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 md:px-8 md:py-12">
        <Outlet />
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-[2fr_1fr_1fr] md:px-8">
          <div className="flex flex-col gap-3">
            <span className="w-fit rounded-xl bg-royal p-2 pr-3">
              <Logo size={28} />
            </span>
            <p className="max-w-sm text-sm text-muted">
              Verified homes, cars and motorcycles across Kenya’s 47 counties, with every fee shown
              before you commit.
            </p>
          </div>
          <nav aria-label="Explore" className="flex flex-col gap-2 text-sm">
            <p className="font-bold text-heading">Explore</p>
            {PUBLIC_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="text-muted hover:text-heading">
                {link.label}
              </Link>
            ))}
          </nav>
          <nav aria-label="TrustBridge254" className="flex flex-col gap-2 text-sm">
            <p className="font-bold text-heading">TrustBridge254</p>
            {INFO_LINKS.map((link) => (
              <Link key={link.to} to={link.to} className="text-muted hover:text-heading">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="border-t border-line px-4 py-4 text-center text-xs text-muted">
          © 2026 TrustBridge254 · Prices in KES · Times in East Africa Time
        </p>
      </footer>

      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {[
          ...TABS,
          {
            to: signedIn ? "/account" : "/sign-in",
            label: signedIn ? "Account" : "Sign in",
            icon: UserRound,
          },
        ].map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={label}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold ${
                isActive ? "text-accent" : "text-muted"
              }`
            }
          >
            <Icon size={22} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
