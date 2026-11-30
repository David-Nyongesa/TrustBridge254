import { ChevronLeft, ChevronRight } from "lucide-react";

export default function Pagination({ page, pages, onPage }) {
  if (pages <= 1) return null;
  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 1,
  );
  const base =
    "flex h-11 min-w-11 items-center justify-center rounded-xl px-3 font-bold transition disabled:opacity-40";
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-center gap-2 py-6">
      <button
        type="button"
        aria-label="Previous page"
        className={`${base} bg-surface text-heading ring-1 ring-line hover:bg-subtle`}
        disabled={page === 1}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft size={18} aria-hidden="true" />
      </button>
      {numbers.map((n, i) => (
        <span key={n} className="flex items-center gap-2">
          {i > 0 && n - numbers[i - 1] > 1 && <span className="text-muted">…</span>}
          <button
            type="button"
            aria-current={n === page ? "page" : undefined}
            className={`${base} ${
              n === page
                ? "bg-primary text-white shadow-sm"
                : "bg-surface text-heading ring-1 ring-line hover:bg-subtle"
            }`}
            onClick={() => onPage(n)}
          >
            {n}
          </button>
        </span>
      ))}
      <button
        type="button"
        aria-label="Next page"
        className={`${base} bg-surface text-heading ring-1 ring-line hover:bg-subtle`}
        disabled={page === pages}
        onClick={() => onPage(page + 1)}
      >
        <ChevronRight size={18} aria-hidden="true" />
      </button>
    </nav>
  );
}
