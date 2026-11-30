import {
  ArrowRight,
  CircleCheck,
  CircleDashed,
  ClipboardCheck,
  Clock3,
  Eye,
  ScanFace,
  Search,
  UserRound,
} from "lucide-react";
import { useSelector } from "react-redux";
import { Link } from "react-router-dom";

import ProgressRing from "../../components/ProgressRing";
import { BridgeArcs, Card, Skeleton } from "../../components/ui";
import useResource from "../../hooks/useResource";
import { selectUser } from "../../store/authSlice";
import { formatPhone } from "../../utils/format";
import { KYC_LABELS, ROLE_LABELS } from "../../utils/labels";

function greeting(date = new Date()) {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", timeZone: "Africa/Nairobi" }).format(date),
  );
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function accountChecks(user) {
  return [
    { title: "Email", done: user.email_verified, detail: user.email },
    {
      title: "Phone",
      done: user.phone_verified,
      detail: user.phone_verified ? formatPhone(user.phone) : "Enter the SMS code we sent",
      to: "/account/profile",
      action: "Confirm",
    },
    ...(user.permissions.includes("can_manage_users")
      ? []
      : [
          {
            title: "M-Pesa payout number",
            done: Boolean(user.payout_phone),
            detail: user.payout_phone ? formatPhone(user.payout_phone) : "Where your payouts go",
            to: "/account/profile",
            action: "Add",
          },
        ]),
    ...(user.permissions.includes("can_submit_identity")
      ? [
          {
            title: "Identity",
            done: user.kyc_status === "verified",
            detail: KYC_LABELS[user.kyc_status],
            to: "/account/identity",
            action: user.kyc_status === "pending" ? "View" : "Verify",
          },
        ]
      : []),
  ];
}

function OwnerSummary({ user }) {
  const isVehicleOwner = user.permissions.includes("can_list_vehicles");
  const listings = useResource(isVehicleOwner ? "/api/vehicles" : "/api/properties");
  const items = listings.data || [];
  const count = (status) => items.filter((item) => item.status === status).length;
  const tiles = [
    ["Live listings", count("active"), Eye],
    ["In review", count("pending_review"), Clock3],
    ["Drafts", count("draft") + count("rejected"), CircleDashed],
  ];
  return (
    <Link
      to="/account/listings"
      className="group grid gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card transition hover:shadow-lift sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]"
    >
      {tiles.map(([label, value, Icon]) => (
        <span key={label} className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gold-tint text-accent">
            <Icon size={22} aria-hidden="true" />
          </span>
          <span>
            <span className="block text-2xl font-extrabold text-heading">
              {listings.data ? value : <Skeleton className="h-7 w-8" />}
            </span>
            <span className="text-sm font-semibold text-muted">{label}</span>
          </span>
        </span>
      ))}
      <span className="flex items-center gap-1 self-center font-bold text-link">
        {isVehicleOwner ? "My vehicles" : "My listings"}
        <ArrowRight size={16} aria-hidden="true" className="transition group-hover:translate-x-1" />
      </span>
    </Link>
  );
}

function AdminSummary() {
  const listings = useResource("/api/admin/listings");
  const identities = useResource("/api/admin/identity-checks");
  const tiles = [
    ["Listings to review", listings.data?.length, "/admin/listings", ClipboardCheck],
    ["Identity checks", identities.data?.length, "/admin/identity", ScanFace],
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {tiles.map(([label, count, to, Icon]) => (
        <Link
          key={label}
          to={to}
          className="group flex items-center gap-4 rounded-3xl border border-line bg-surface p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-tint text-accent">
            <Icon size={24} aria-hidden="true" />
          </span>
          <span className="flex-1">
            <span className="block text-3xl font-extrabold text-heading">
              {count ?? <Skeleton className="h-8 w-10" />}
            </span>
            <span className="text-sm font-semibold text-muted">{label}</span>
          </span>
          <ArrowRight
            size={18}
            aria-hidden="true"
            className="text-muted transition group-hover:translate-x-1"
          />
        </Link>
      ))}
    </div>
  );
}

const OWNER_PERMISSIONS = ["can_list_properties", "can_manage_for_landlords", "can_list_vehicles"];

const QUICK_LINKS = [
  { to: "/houses", label: "Browse rentals", icon: Search },
  { to: "/account/profile", label: "Edit your profile", icon: UserRound },
];

export default function OverviewPage() {
  const user = useSelector(selectUser);
  const checks = accountChecks(user);
  const done = checks.filter((check) => check.done).length;
  const percent = Math.round((done / checks.length) * 100);

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-royal to-night p-7 text-white shadow-lift md:p-10">
        <BridgeArcs />
        <div className="relative flex flex-wrap items-center justify-between gap-6">
          <div className="flex flex-col gap-2">
            <p className="text-sm font-bold tracking-wide text-gold uppercase">
              {ROLE_LABELS[user.role]}
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight md:text-4xl">
              {greeting()}, {user.full_name.split(" ")[0]}
            </h1>
            <p className="text-sky">
              {done === checks.length
                ? "Your account is complete."
                : `${checks.length - done} thing${checks.length - done === 1 ? "" : "s"} left to set up.`}
            </p>
          </div>
          <ProgressRing value={percent} label="Account set-up" />
        </div>
      </section>

      {user.permissions.includes("can_review_listings") && <AdminSummary />}
      {OWNER_PERMISSIONS.some((p) => user.permissions.includes(p)) && <OwnerSummary user={user} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="text-lg font-bold text-heading">Account checks</h2>
          <ul className="mt-4 flex flex-col divide-y divide-line">
            {checks.map((check) => (
              <li key={check.title} className="flex items-center gap-4 py-3.5">
                {check.done ? (
                  <CircleCheck size={24} className="flex-none text-ok-ink" aria-label="Done" />
                ) : (
                  <CircleDashed size={24} className="flex-none text-accent" aria-label="To do" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-ink">{check.title}</p>
                  <p className="truncate text-sm text-muted">{check.detail}</p>
                </div>
                {!check.done && check.to && (
                  <Link
                    to={check.to}
                    className="flex items-center gap-1 font-bold whitespace-nowrap text-link"
                  >
                    {check.action} <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <Card className="flex flex-col gap-2">
          <h2 className="mb-2 text-lg font-bold text-heading">Shortcuts</h2>
          {QUICK_LINKS.map(({ to, label, icon: Icon }) => (
            <Link
              key={label}
              to={to}
              className="group flex min-h-12 items-center gap-3 rounded-xl px-3 font-semibold text-ink hover:bg-subtle"
            >
              <Icon size={18} className="text-muted" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="text-muted transition group-hover:translate-x-0.5"
              />
            </Link>
          ))}
        </Card>
      </div>
    </div>
  );
}
