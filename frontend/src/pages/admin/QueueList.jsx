import { formatRelative } from "../../utils/format";

export default function QueueList({ label, items, selectedId, onSelect, title, subtitle }) {
  return (
    <nav aria-label={label} className="flex flex-col gap-2">
      <p className="flex items-center justify-between px-1 text-sm text-muted">
        <span>
          <b className="text-heading">{items.length}</b> waiting
        </span>
        <span className="hidden lg:inline">
          <kbd className="rounded border border-line px-1 font-sans text-xs">J</kbd>{" "}
          <kbd className="rounded border border-line px-1 font-sans text-xs">K</kbd> to move
        </span>
      </p>
      {items.map((item) => {
        const active = item.id === selectedId;
        return (
          <button
            key={item.id}
            type="button"
            aria-current={active ? "true" : undefined}
            onClick={() => onSelect(item.id)}
            className={`flex flex-col gap-1 rounded-2xl border p-4 text-left transition ${
              active
                ? "border-link bg-surface shadow-card ring-2 ring-link/30"
                : "border-line bg-surface hover:border-sky"
            }`}
          >
            <span className="font-bold text-ink">{title(item)}</span>
            <span className="text-sm text-muted">
              {subtitle(item)} · {formatRelative(item.updated_at || item.created_at)}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
