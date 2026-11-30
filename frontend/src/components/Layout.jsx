import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";

import Logo from "./Logo";

const links = [
  { to: "/", label: "Home", end: true },
  { to: "/houses", label: "Houses" },
  { to: "/vehicles", label: "Cars and motorcycles" },
  { to: "/status", label: "System status" },
];

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen md:flex">
      <aside className="border-b border-gold/30 bg-royal md:min-h-screen md:w-64 md:border-r md:border-b-0">
        <div className="flex items-center justify-between p-4 md:px-5 md:py-6">
          <Link to="/" aria-label="TrustBridge254 home" className="rounded-lg">
            <Logo />
          </Link>
          <button
            type="button"
            className="min-h-11 rounded-lg px-4 text-sm font-bold text-white ring-1 ring-white/30 md:hidden"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? "Close" : "Menu"}
          </button>
        </div>
        <nav
          id="main-nav"
          aria-label="Main"
          className={`${menuOpen ? "flex" : "hidden"} flex-col gap-1 px-4 pb-4 md:flex`}
        >
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `flex min-h-11 items-center rounded-lg px-3 text-[15px] font-semibold ${
                  isActive ? "bg-gold text-royal" : "text-sky hover:bg-white/10 hover:text-white"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-10">
        <Outlet />
      </main>
    </div>
  );
}
