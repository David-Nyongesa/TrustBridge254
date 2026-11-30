import { ChevronDown, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useNavigate } from "react-router-dom";

import { selectUser, signOut } from "../store/authSlice";
import { ROLE_LABELS } from "../utils/labels";
import { Avatar } from "./ui";

export default function UserMenu({ tone = "dark" }) {
  const user = useSelector(selectUser);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const root = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function handleSignOut() {
    setOpen(false);
    await dispatch(signOut());
    navigate("/sign-in");
  }

  const item =
    "flex min-h-11 items-center gap-3 rounded-xl px-3 font-semibold text-ink hover:bg-subtle";
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-11 items-center gap-2 rounded-full p-1 pr-2 ${
          tone === "dark" ? "text-white hover:bg-white/10" : "text-heading hover:bg-subtle"
        }`}
      >
        <Avatar name={user.full_name} size="h-9 w-9 text-xs" />
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-40 mt-2 w-64 animate-scale-in rounded-2xl border border-line bg-surface p-2 shadow-lift"
        >
          <div className="px-3 py-2">
            <p className="truncate font-bold text-heading">{user.full_name}</p>
            <p className="text-sm text-muted">{ROLE_LABELS[user.role]}</p>
          </div>
          <div className="my-1 h-px bg-line" />
          <Link role="menuitem" to="/account" className={item} onClick={() => setOpen(false)}>
            <LayoutDashboard size={18} aria-hidden="true" className="text-muted" /> My account
          </Link>
          <Link
            role="menuitem"
            to="/account/profile"
            className={item}
            onClick={() => setOpen(false)}
          >
            <UserRound size={18} aria-hidden="true" className="text-muted" /> Profile
          </Link>
          <button
            role="menuitem"
            type="button"
            className={`${item} w-full`}
            onClick={handleSignOut}
          >
            <LogOut size={18} aria-hidden="true" className="text-muted" /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
