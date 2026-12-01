import {
  LayoutGrid,
  List,
  Map as MapIcon,
  Search,
  SearchX,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

import ListingCard, { ListingCardSkeleton } from "../../components/listings/ListingCard";
import Pagination from "../../components/Pagination";
import { Alert, Button, EmptyState, Field, Skeleton } from "../../components/ui";
import useDebounced from "../../hooks/useDebounced";
import useResource from "../../hooks/useResource";
import { formatKES } from "../../utils/format";

const ResultsMap = lazy(() => import("../../components/maps/ResultsMap"));

const COPY = {
  property: {
    title: "Houses and flats",
    lead: "Vacant homes from verified landlords, with rent, service charge and deposit shown.",
    price: "Monthly rent (KES)",
    noun: ["home", "homes"],
    placeholder: "Estate, street or feature",
  },
  vehicle: {
    title: "Cars and motorcycles",
    lead: "Insured vehicles you can hire by the day or week, self-drive or with a driver.",
    price: "Daily rate (KES)",
    noun: ["vehicle", "vehicles"],
    placeholder: "Search a make, model or town",
  },
};

const BEDROOMS = [
  ["", "Any"],
  ["0", "Studio"],
  ["1", "1"],
  ["2", "2"],
  ["3", "3"],
  ["4", "4+"],
];
const VEHICLE_TYPES = [
  ["", "All"],
  ["car", "Cars"],
  ["motorcycle", "Motorcycles"],
];
const SORTS = [
  ["newest", "Newest first"],
  ["price_asc", "Lowest price"],
  ["price_desc", "Highest price"],
];
const VIEWS = [
  ["grid", "Grid", LayoutGrid],
  ["list", "List", List],
  ["map", "Map", MapIcon],
];
const TEXT = ["q", "town", "min_price", "max_price"];
const VIEW_KEY = "tb254.view";

function textValues(params) {
  return Object.fromEntries(TEXT.map((key) => [key, params.get(key) || ""]));
}

function savedView() {
  try {
    return localStorage.getItem(VIEW_KEY) || "grid";
  } catch {
    return "grid";
  }
}

function Segmented({ label, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-bold text-ink">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([option, text]) => (
          <button
            key={text}
            type="button"
            aria-pressed={value === option}
            onClick={() => onChange(option)}
            className={`min-h-11 min-w-12 rounded-xl px-3.5 text-sm font-bold transition ${
              value === option
                ? "bg-primary text-white shadow-sm"
                : "bg-surface text-heading ring-1 ring-line hover:bg-subtle"
            }`}
          >
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function useCountyNames() {
  const counties = useResource("/api/counties");
  return Object.fromEntries((counties.data || []).map((c) => [String(c.id), c.name]));
}

export default function SearchPage({ category }) {
  const copy = COPY[category];
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState(() => textValues(params));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [view, setView] = useState(savedView);
  const [activeId, setActiveId] = useState(null);
  const pushed = useRef(JSON.stringify(textValues(params)));
  const debounced = useDebounced(draft, 350);
  const counties = useCountyNames();

  const query = new URLSearchParams(params);
  if (category === "property") query.set("category", "property");
  else if (!["car", "motorcycle"].includes(query.get("category"))) query.set("category", "vehicle");
  const results = useResource(`/api/listings?${query}`);

  function update(changes, { replace = false } = {}) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === "" || value == null) next.delete(key);
      else next.set(key, value);
    }
    if (!("page" in changes)) next.delete("page");
    setParams(next, { replace });
  }

  useEffect(() => {
    const fromUrl = JSON.stringify(textValues(params));
    if (fromUrl !== pushed.current) {
      pushed.current = fromUrl;
      setDraft(textValues(params));
    }
  }, [params]);

  useEffect(() => {
    const wanted = JSON.stringify(debounced);
    if (wanted !== JSON.stringify(textValues(params))) {
      pushed.current = wanted;
      update(debounced, { replace: true });
    }
    // Runs on typing only; changes to `params` are synced by the effect above.
  }, [debounced]);

  function chooseView(next) {
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // Private browsing; the choice lasts for this visit only.
    }
  }

  function clearAll() {
    const empty = textValues(new URLSearchParams());
    pushed.current = JSON.stringify(empty);
    setDraft(empty);
    setParams(new URLSearchParams());
  }

  const bind = (name) => ({
    name,
    value: draft[name],
    onChange: (event) => setDraft((d) => ({ ...d, [name]: event.target.value })),
  });

  const chips = [
    params.get("q") && ["q", `“${params.get("q")}”`],
    params.get("county_id") && ["county_id", counties[params.get("county_id")] || "County"],
    params.get("town") && ["town", params.get("town")],
    params.get("min_price") && [
      "min_price",
      `From ${formatKES(params.get("min_price"), { cents: false })}`,
    ],
    params.get("max_price") && [
      "max_price",
      `Up to ${formatKES(params.get("max_price"), { cents: false })}`,
    ],
    params.get("bedrooms") && [
      "bedrooms",
      params.get("bedrooms") === "0"
        ? "Studio"
        : `${BEDROOMS.find(([v]) => v === params.get("bedrooms"))?.[1]} bedrooms`,
    ],
    category === "vehicle" &&
      params.get("category") && [
        "category",
        VEHICLE_TYPES.find(([v]) => v === params.get("category"))?.[1],
      ],
  ].filter(Boolean);
  const moreFilters = ["town", "min_price", "max_price", "bedrooms", "category"].filter((key) =>
    params.get(key),
  ).length;

  const data = results.data;
  const items = data?.items || [];
  const refreshing = results.loading && Boolean(data);
  const unpinned = items.filter((item) => item.latitude == null).length;

  function selectOnMap(id) {
    setActiveId(id);
    document
      .getElementById(`card-${id}`)
      ?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-extrabold tracking-tight text-heading md:text-4xl">
          {copy.title}
        </h1>
        <p className="max-w-2xl text-muted">{copy.lead}</p>
      </header>

      <section
        aria-label="Search and filters"
        className="sticky top-16 z-20 -mx-4 flex flex-col gap-4 border-y border-line bg-canvas/90 px-4 py-4 backdrop-blur-md md:mx-0 md:rounded-3xl md:border md:bg-surface/90 md:p-4 md:shadow-card"
      >
        <div className="flex flex-col gap-3 md:flex-row md:items-end">
          <div className="relative flex-1">
            <label htmlFor="search-q" className="sr-only">
              Search
            </label>
            <Search
              size={20}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted"
            />
            <input
              id="search-q"
              type="search"
              placeholder={copy.placeholder}
              autoComplete="off"
              {...bind("q")}
              className="h-12 w-full rounded-2xl border border-line bg-surface pr-4 pl-12 text-[15px] text-ink shadow-sm transition outline-none placeholder:text-muted focus:border-primary focus:ring-4 focus:ring-primary/15"
            />
          </div>
          <div className="flex gap-3">
            <CountyFilter
              value={params.get("county_id") || ""}
              counties={counties}
              onChange={(value) => update({ county_id: value })}
            />
            <button
              type="button"
              aria-expanded={filtersOpen}
              aria-controls="more-filters"
              aria-label={moreFilters ? `Filters, ${moreFilters} active` : "Filters"}
              onClick={() => setFiltersOpen((open) => !open)}
              className={`flex h-12 flex-none items-center gap-2 rounded-2xl px-4 font-bold ring-1 transition ${
                filtersOpen || moreFilters
                  ? "bg-primary text-white ring-primary"
                  : "bg-surface text-heading ring-line hover:bg-subtle"
              }`}
            >
              <SlidersHorizontal size={18} aria-hidden="true" />
              Filters
              {moreFilters > 0 && (
                <span className="rounded-full bg-gold px-1.5 text-xs font-extrabold text-royal">
                  {moreFilters}
                </span>
              )}
            </button>
          </div>
        </div>

        {filtersOpen && (
          <div
            id="more-filters"
            className="grid animate-fade-up gap-5 border-t border-line pt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]"
          >
            <Field label="Town" placeholder="Nairobi" {...bind("town")} />
            <fieldset>
              <legend className="mb-1.5 text-sm font-bold text-ink">{copy.price}</legend>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Minimum" inputMode="numeric" placeholder="0" {...bind("min_price")} />
                <Field
                  label="Maximum"
                  inputMode="numeric"
                  placeholder="Any"
                  {...bind("max_price")}
                />
              </div>
            </fieldset>
            {category === "property" ? (
              <Segmented
                label="Bedrooms"
                options={BEDROOMS}
                value={params.get("bedrooms") || ""}
                onChange={(value) => update({ bedrooms: value })}
              />
            ) : (
              <Segmented
                label="Type"
                options={VEHICLE_TYPES}
                value={params.get("category") || ""}
                onChange={(value) => update({ category: value })}
              />
            )}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <p aria-live="polite" className="mr-2 font-bold text-heading">
            {data ? `${data.total} ${copy.noun[data.total === 1 ? 0 : 1]} available` : "Searching…"}
          </p>
          {chips.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                if (TEXT.includes(key)) setDraft((d) => ({ ...d, [key]: "" }));
                update({ [key]: "" });
              }}
              className="flex min-h-9 animate-scale-in items-center gap-1.5 rounded-full bg-gold-tint py-1 pr-2 pl-3 text-sm font-bold text-accent ring-1 ring-gold/30 transition hover:ring-gold"
            >
              {label}
              <X size={14} aria-hidden="true" />
              <span className="sr-only">, remove filter</span>
            </button>
          ))}
          {chips.length > 1 && (
            <Button variant="quiet" size="sm" onClick={clearAll}>
              Clear all
            </Button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="sr-only">
            Sort
          </label>
          <select
            id="sort"
            value={params.get("sort") || "newest"}
            onChange={(event) => update({ sort: event.target.value })}
            className="h-11 rounded-xl border border-line bg-surface px-3 text-sm font-bold text-heading outline-none focus:border-primary"
          >
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <div role="group" aria-label="View" className="flex rounded-xl bg-subtle p-1">
            {VIEWS.map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                aria-label={`${label} view`}
                title={`${label} view`}
                onClick={() => chooseView(value)}
                className={`flex h-9 w-10 items-center justify-center rounded-lg transition ${
                  view === value
                    ? "bg-surface text-heading shadow-sm"
                    : "text-muted hover:text-heading"
                }`}
              >
                <Icon size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {results.error && <Alert tone="error">{results.error.message}</Alert>}

      {!data && results.loading && (
        <div role="status" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          <span className="sr-only">Finding listings…</span>
          {Array.from({ length: 6 }, (_, i) => (
            <ListingCardSkeleton key={i} />
          ))}
        </div>
      )}

      {data && items.length === 0 && (
        <EmptyState
          icon={SearchX}
          title={`No ${copy.noun[1]} match`}
          action={
            <Button variant="outline" onClick={clearAll}>
              Clear filters
            </Button>
          }
        >
          Try another county, a wider price range or fewer filters.
        </EmptyState>
      )}

      {items.length > 0 && (
        <div
          aria-busy={refreshing}
          className={`relative transition-opacity duration-200 ${refreshing ? "opacity-60" : ""}`}
        >
          {refreshing && (
            <span className="absolute -top-3 left-0 h-0.5 w-full overflow-hidden rounded-full bg-subtle">
              <span className="block h-full w-1/3 animate-[shimmer_1s_linear_infinite] bg-gold" />
            </span>
          )}
          {view === "map" ? (
            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
              <div className="flex flex-col gap-4">
                {items.map((listing) => (
                  <ListingCard
                    key={listing.id}
                    listing={listing}
                    layout="compact"
                    active={listing.id === activeId}
                    onHover={setActiveId}
                  />
                ))}
              </div>
              <div className="order-first h-[60vh] overflow-hidden rounded-3xl border border-line shadow-card lg:sticky lg:top-44 lg:order-none lg:h-[calc(100vh-12rem)]">
                <Suspense fallback={<Skeleton className="h-full rounded-none" />}>
                  <ResultsMap listings={items} activeId={activeId} onSelect={selectOnMap} />
                </Suspense>
              </div>
              {unpinned > 0 && (
                <p className="text-sm text-muted lg:col-span-2">
                  {unpinned} {unpinned === 1 ? "listing has" : "listings have"} no map pin and
                  {unpinned === 1 ? " is" : " are"} shown in the list only.
                </p>
              )}
            </div>
          ) : (
            <div
              className={
                view === "list" ? "flex flex-col gap-4" : "grid gap-5 sm:grid-cols-2 xl:grid-cols-3"
              }
            >
              {items.map((listing) => (
                <ListingCard key={listing.id} listing={listing} layout={view} />
              ))}
            </div>
          )}
        </div>
      )}

      {data && (
        <Pagination
          page={data.page}
          pages={data.pages}
          onPage={(page) => {
            update({ page });
            window.scrollTo?.({ top: 0, behavior: "smooth" });
          }}
        />
      )}
    </div>
  );
}

function CountyFilter({ value, counties, onChange }) {
  const entries = Object.entries(counties).sort((a, b) => a[1].localeCompare(b[1]));
  return (
    <div className="flex-1 md:w-56 md:flex-none">
      <label htmlFor="county-filter" className="sr-only">
        County
      </label>
      <select
        id="county-filter"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-12 w-full rounded-2xl border border-line bg-surface px-4 text-[15px] font-semibold text-heading shadow-sm outline-none focus:border-primary focus:ring-4 focus:ring-primary/15"
      >
        <option value="">All 47 counties</option>
        {entries.map(([id, name]) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}
