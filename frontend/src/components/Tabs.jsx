import { useId, useRef } from "react";

export default function Tabs({ tabs, active, onChange }) {
  const id = useId();
  const refs = useRef([]);

  function onKeyDown(event, index) {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = (index + step + tabs.length) % tabs.length;
    onChange(tabs[next].id);
    refs.current[next]?.focus();
  }

  const current = tabs.find((tab) => tab.id === active) || tabs[0];
  return (
    <div className="flex flex-col gap-5">
      <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl bg-subtle p-1">
        {tabs.map((tab, index) => {
          const selected = tab.id === current.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              ref={(node) => (refs.current[index] = node)}
              type="button"
              role="tab"
              id={`${id}-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${id}-${tab.id}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onChange(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 font-bold whitespace-nowrap transition ${
                selected ? "bg-surface text-heading shadow-card" : "text-muted hover:text-heading"
              }`}
            >
              {Icon && <Icon size={18} aria-hidden="true" />}
              {tab.label}
              {tab.count != null && (
                <span className="rounded-full bg-canvas px-2 text-xs text-muted">{tab.count}</span>
              )}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-${current.id}-panel`} aria-labelledby={`${id}-${current.id}`}>
        {current.render()}
      </div>
    </div>
  );
}
