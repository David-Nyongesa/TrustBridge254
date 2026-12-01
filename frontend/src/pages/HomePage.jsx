import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Car,
  FileSignature,
  History,
  MapPin,
  ReceiptText,
  Search,
  Smartphone,
} from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import ListingCard, { ListingCardSkeleton } from "../components/listings/ListingCard";
import { BridgeArcs } from "../components/ui";
import useListings from "../hooks/useListings";
import useResource from "../hooks/useResource";
import { useRecent } from "../lib/idStore";

const PROMISES = [
  [BadgeCheck, "Every owner ID-verified"],
  [Smartphone, "Pay rent and hire by M-Pesa"],
  [ReceiptText, "Full price shown before you commit"],
];

const AREAS = [
  ["Westlands", "Nairobi"],
  ["Kilimani", "Nairobi"],
  ["Kileleshwa", "Nairobi"],
  ["Ruaka", "Kiambu"],
  ["Syokimau", "Machakos"],
  ["Nyali", "Mombasa"],
  ["Milimani", "Kisumu"],
  ["Section 58", "Nakuru"],
];

const STEPS = [
  [
    Search,
    "Search and compare",
    "Filter by county, budget and bedrooms, then save favourites to compare side by side.",
  ],
  [
    FileSignature,
    "Check and sign",
    "Every owner's ID is checked. See the full price, then sign the agreement online.",
  ],
  [
    Smartphone,
    "Pay by M-Pesa",
    "Rent, deposits and hire go straight from your phone, with a receipt for every payment.",
  ],
];

const TABS = {
  property: {
    label: "Homes",
    icon: Building2,
    path: "/houses",
    placeholder: "Estate, street or feature",
  },
  vehicle: { label: "Vehicles", icon: Car, path: "/vehicles", placeholder: "Make, model or town" },
};

function HeroSearch() {
  const navigate = useNavigate();
  const counties = useResource("/api/counties");
  const [tab, setTab] = useState("property");
  const [q, setQ] = useState("");
  const [county, setCounty] = useState("");

  function submit(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (county) params.set("county_id", county);
    navigate(`${TABS[tab].path}${params.size ? `?${params}` : ""}`);
  }

  return (
    <form
      onSubmit={submit}
      role="search"
      aria-label="Find a rental"
      className="relative flex flex-col gap-3 rounded-3xl bg-white p-3 text-ink shadow-lift ring-1 ring-black/5 dark:bg-surface"
    >
      <div role="tablist" aria-label="What are you looking for" className="flex gap-1 px-1 pt-1">
        {Object.entries(TABS).map(([key, { label, icon: Icon }]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex min-h-10 items-center gap-2 rounded-xl px-4 text-sm font-bold transition ${
              tab === key
                ? "bg-primary text-white"
                : "text-muted hover:bg-subtle hover:text-heading"
            }`}
          >
            <Icon size={16} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2 md:flex-row">
        <label className="flex flex-1 items-center gap-3 rounded-2xl bg-subtle px-4">
          <Search size={20} className="text-muted" aria-hidden="true" />
          <span className="sr-only">Keywords</span>
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder={TABS[tab].placeholder}
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
        </label>
        <label className="flex items-center gap-3 rounded-2xl bg-subtle px-4 md:w-60">
          <MapPin size={20} className="text-muted" aria-hidden="true" />
          <span className="sr-only">County</span>
          <select
            value={county}
            onChange={(event) => setCounty(event.target.value)}
            className="h-14 flex-1 bg-transparent text-[15px] font-semibold outline-none"
          >
            <option value="">Anywhere in Kenya</option>
            {(counties.data || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-gold px-7 font-extrabold text-royal shadow-sm shadow-gold/30 transition hover:brightness-105"
        >
          <Search size={20} aria-hidden="true" />
          Search
        </button>
      </div>
    </form>
  );
}

function useNewest(category) {
  const results = useResource(`/api/listings?category=${category}&sort=newest`);
  return {
    ...results,
    items: Array.isArray(results.data?.items) ? results.data.items.slice(0, 4) : [],
    total: results.data?.total,
  };
}

function Shelf({ title, link, results }) {
  if (results.error || (results.data && results.items.length === 0)) return null;
  return (
    <section aria-labelledby={`shelf-${link}`} className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-3">
        <h2 id={`shelf-${link}`} className="text-2xl font-extrabold tracking-tight text-heading">
          {title}
        </h2>
        <Link to={link} className="flex items-center gap-1 font-bold text-link hover:underline">
          See all <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {results.data
          ? results.items.map((listing) => <ListingCard key={listing.id} listing={listing} />)
          : [0, 1, 2, 3].map((i) => <ListingCardSkeleton key={i} />)}
      </div>
    </section>
  );
}

function CategoryTile({ to, icon: Icon, title, count, noun, tone }) {
  return (
    <Link
      to={to}
      aria-label={title}
      className={`group relative flex items-center gap-5 overflow-hidden rounded-3xl p-6 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift ${tone}`}
    >
      <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl bg-white/15">
        <Icon size={28} aria-hidden="true" />
      </span>
      <span className="flex-1">
        <span className="block text-lg font-extrabold">{title}</span>
        <span className="block text-sm opacity-80">
          {count == null ? "Browse listings" : `${count} ${noun} live now`}
        </span>
      </span>
      <ArrowRight size={22} aria-hidden="true" className="transition group-hover:translate-x-1" />
    </Link>
  );
}

function RecentlyViewed() {
  const recent = useRecent();
  const listings = useListings(recent.ids.slice(0, 4));
  if (!recent.ids.length || !listings?.length) return null;
  return (
    <section aria-labelledby="recent" className="flex flex-col gap-5">
      <h2
        id="recent"
        className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-heading"
      >
        <History size={22} className="text-accent" aria-hidden="true" />
        Recently viewed
      </h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {listings.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const homes = useNewest("property");
  const vehicles = useNewest("vehicle");

  return (
    <div className="flex flex-col gap-16">
      <section className="relative animate-fade-up rounded-[2rem] bg-gradient-to-br from-royal via-royal to-night px-6 pt-14 pb-8 text-white shadow-lift md:px-14 md:pt-20 md:pb-12">
        <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[2rem]">
          <BridgeArcs />
          <div className="absolute -top-32 -right-20 h-80 w-80 rounded-full bg-royal-light/70 blur-3xl" />
          <div className="absolute -bottom-40 -left-20 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />
        </div>
        <div className="relative flex max-w-3xl flex-col gap-6">
          <p className="w-fit rounded-full bg-white/10 px-3 py-1 text-sm font-bold text-gold ring-1 ring-white/15">
            Houses, cars and motorcycles · one trusted place
          </p>
          <h1 className="text-4xl leading-[1.05] font-extrabold tracking-tight md:text-6xl">
            Rent a home or a ride <span className="text-gold">anywhere in Kenya</span>
          </h1>
          <p className="max-w-xl text-lg leading-relaxed text-sky">
            Verified landlords and vehicle owners, every fee shown upfront, and payment straight
            from your phone by M-Pesa.
          </p>
        </div>
        <div className="relative mt-10 max-w-4xl">
          <HeroSearch />
        </div>
        <ul className="relative mt-8 flex flex-wrap gap-x-8 gap-y-3 text-[15px]">
          {PROMISES.map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-2">
              <Icon size={18} className="text-gold" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-5 md:grid-cols-2">
        <CategoryTile
          to="/houses"
          icon={Building2}
          title="Find a house"
          count={homes.total}
          noun={homes.total === 1 ? "home" : "homes"}
          tone="bg-gradient-to-br from-royal-light to-royal text-white"
        />
        <CategoryTile
          to="/vehicles"
          icon={Car}
          title="Hire a car or motorcycle"
          count={vehicles.total}
          noun={vehicles.total === 1 ? "vehicle" : "vehicles"}
          tone="bg-gradient-to-br from-gold to-[#e8c25a] text-royal"
        />
      </div>

      <RecentlyViewed />
      <Shelf title="Newest homes" link="/houses" results={homes} />
      <Shelf title="Ready to hire" link="/vehicles" results={vehicles} />

      <section aria-labelledby="areas" className="flex flex-col gap-5">
        <h2 id="areas" className="text-2xl font-extrabold tracking-tight text-heading">
          Popular areas
        </h2>
        <ul className="flex flex-wrap gap-3">
          {AREAS.map(([area, town]) => (
            <li key={area}>
              <Link
                to={`/houses?q=${encodeURIComponent(area)}`}
                className="flex min-h-12 items-center gap-2 rounded-2xl border border-line bg-surface px-4 font-bold text-heading shadow-sm transition hover:-translate-y-0.5 hover:border-gold hover:shadow-card"
              >
                <MapPin size={16} className="text-accent" aria-hidden="true" />
                {area}
                <span className="font-semibold text-muted">· {town}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="flex flex-col gap-6">
        <h2 id="how" className="text-2xl font-extrabold tracking-tight text-heading">
          How TrustBridge254 works
        </h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {STEPS.map(([Icon, title, text], i) => (
            <li
              key={title}
              className="relative flex flex-col gap-3 rounded-3xl border border-line bg-surface p-6 shadow-card"
            >
              <span
                className="absolute top-5 right-6 text-5xl font-extrabold text-subtle"
                aria-hidden="true"
              >
                {i + 1}
              </span>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gold-tint text-accent">
                <Icon size={24} aria-hidden="true" />
              </span>
              <h3 className="text-lg font-bold text-heading">{title}</h3>
              <p className="text-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
