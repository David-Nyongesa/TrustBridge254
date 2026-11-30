import { useSelector } from "react-redux";
import { ShieldX } from "lucide-react";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";

import { selectAuthStatus, selectUser } from "../store/authSlice";
import { Loading } from "./ui";

export default function RequireAuth() {
  const status = useSelector(selectAuthStatus);
  const location = useLocation();

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-3xl p-10">
        <Loading label="Checking your session…" />
      </div>
    );
  }
  if (status !== "signedIn") {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/sign-in?next=${next}`} replace />;
  }
  return <Outlet />;
}

export function Forbidden() {
  return (
    <section className="flex max-w-xl animate-fade-up flex-col gap-3">
      <span className="mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-danger-tint text-danger">
        <ShieldX size={28} aria-hidden="true" />
      </span>
      <p className="text-sm font-bold text-accent">403</p>
      <h1 className="text-3xl font-extrabold tracking-tight text-heading">
        This page is not available to your account
      </h1>
      <p className="text-muted">
        Your role does not include this. If you think it should, contact support.
      </p>
      <Link to="/account" className="font-bold text-link underline">
        Go to your account
      </Link>
    </section>
  );
}

export function RequirePermission({ anyOf }) {
  const user = useSelector(selectUser);
  const allowed = anyOf.some((permission) => user?.permissions.includes(permission));
  return allowed ? <Outlet /> : <Forbidden />;
}
