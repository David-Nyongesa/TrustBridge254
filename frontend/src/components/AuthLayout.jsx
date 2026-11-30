import { BadgeCheck, ReceiptText, ShieldCheck } from "lucide-react";
import { Link, Outlet } from "react-router-dom";

import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { BridgeArcs } from "./ui";

const PROMISES = [
  [BadgeCheck, "Verified people", "Every owner and renter confirms their ID before they deal."],
  [ReceiptText, "Every fee up front", "Rent, deposit and service charge before you commit."],
  [ShieldCheck, "Sign-in you control", "A one-time code on top of your password, every time."],
];

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-royal via-royal to-night p-12 text-white lg:flex lg:flex-col">
        <BridgeArcs />
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-royal-light/70 blur-3xl" />
        <Link to="/" aria-label="TrustBridge254 home" className="relative w-fit rounded-lg">
          <Logo />
        </Link>
        <div className="relative mt-auto flex max-w-md flex-col gap-8">
          <h2 className="text-4xl leading-tight font-extrabold tracking-tight">
            Rent with trust, <span className="text-gold">anywhere in Kenya.</span>
          </h2>
          <ul className="flex flex-col gap-5">
            {PROMISES.map(([Icon, title, text]) => (
              <li key={title} className="flex gap-4">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-white/10 text-gold ring-1 ring-white/15">
                  <Icon size={22} aria-hidden="true" />
                </span>
                <span>
                  <span className="block font-bold">{title}</span>
                  <span className="text-sm text-sky">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </aside>

      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-4 bg-royal px-5 py-4 lg:bg-transparent lg:px-10 lg:py-6">
          <Link to="/" aria-label="TrustBridge254 home" className="rounded-lg lg:hidden">
            <Logo />
          </Link>
          <Link
            to="/"
            className="hidden text-sm font-semibold text-muted hover:text-heading lg:block"
          >
            ← Back to home
          </Link>
          <ThemeToggle className="text-sky hover:bg-white/10 lg:text-muted lg:hover:bg-subtle" />
        </div>
        <main className="flex flex-1 items-start justify-center px-5 py-8 sm:items-center lg:px-10">
          <div className="w-full max-w-md animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
