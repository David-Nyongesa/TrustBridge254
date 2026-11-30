import { ArrowLeft, LogOut, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";

import { accountLinks, BROWSE_LINK } from "../lib/navigation";
import { selectUser, signOut } from "../store/authSlice";
import { ROLE_LABELS } from "../utils/labels";
import Logo from "./Logo";
import NotificationBell from "./NotificationBell";
import SearchButton from "./SearchButton";
import ThemeToggle from "./ThemeToggle";
import { Avatar, IconButton } from "./ui";

function SidebarLink({ link, onNavigate }) {
  const Icon = link.icon;
  return (
    <NavLink
      to={link.to}
      end={link.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `group flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-semibold transition ${
          isActive ? "bg-gold text-royal shadow-sm" : "text-sky hover:bg-white/10 hover:text-white"
        }`
      }
    >
      <Icon size={19} aria-hidden="true" />
      {link.label}
    </NavLink>
  );
}

export default function DashboardLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const user = useSelector(selectUser);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setMenuOpen(false), [location.pathname]);

  async function handleSignOut() {
    await dispatch(signOut());
    navigate("/sign-in");
  }

  const sidebar = (
    <>
      <nav aria-label="Account" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3">
        {accountLinks(user).map((link) => (
          <SidebarLink key={link.label} link={link} onNavigate={() => setMenuOpen(false)} />
        ))}
        <div className="my-3 h-px bg-white/10" />
        <SidebarLink link={BROWSE_LINK} onNavigate={() => setMenuOpen(false)} />
      </nav>
      <div className="m-3 flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
        <Avatar name={user.full_name} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-white">{user.full_name}</p>
          <p className="text-sm text-sky">{ROLE_LABELS[user.role]}</p>
        </div>
        <IconButton
          label="Sign out"
          icon={LogOut}
          onClick={handleSignOut}
          className="text-sky hover:bg-white/10 hover:text-white"
        />
      </div>
    </>
  );

  return (
    <div className="min-h-screen md:flex">
      <aside className="hidden bg-royal md:sticky md:top-0 md:flex md:h-screen md:w-72 md:flex-none md:flex-col">
        <Link to="/" aria-label="TrustBridge254 home" className="mx-5 my-6 w-fit rounded-lg">
          <Logo />
        </Link>
        {sidebar}
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-night/60 backdrop-blur-sm"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="relative flex h-full w-80 max-w-[85vw] animate-[fade-up_.2s_both] flex-col bg-royal">
            <div className="flex items-center justify-between p-4">
              <Logo />
              <IconButton
                label="Close"
                icon={X}
                onClick={() => setMenuOpen(false)}
                className="text-sky hover:bg-white/10"
              />
            </div>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b border-line bg-canvas/85 px-4 backdrop-blur-md md:px-8">
          <button
            type="button"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 font-bold text-heading hover:bg-subtle md:hidden"
          >
            <Menu size={20} aria-hidden="true" /> Menu
          </button>
          <Link
            to="/"
            className="hidden items-center gap-2 text-sm font-semibold text-muted hover:text-heading md:flex"
          >
            <ArrowLeft size={16} aria-hidden="true" /> TrustBridge254
          </Link>
          <div className="ml-auto flex items-center gap-1.5">
            <SearchButton tone="light" />
            <ThemeToggle className="text-muted" />
            <NotificationBell />
          </div>
        </header>
        <main id="main" className="w-full max-w-6xl flex-1 p-4 md:p-10">
          <div key={location.pathname} className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
