import { Check } from "lucide-react";

export default function Stepper({ steps, current, onStep }) {
  return (
    <ol
      className="grid gap-2"
      style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}
    >
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={step.title}>
            <button
              type="button"
              disabled={index > current}
              onClick={() => onStep(index)}
              aria-current={active ? "step" : undefined}
              className="group flex w-full flex-col gap-2 text-left disabled:cursor-default"
            >
              <span
                className={`h-1.5 rounded-full transition-colors ${done || active ? "bg-gold" : "bg-line"}`}
              />
              <span className="flex items-center gap-2 text-sm font-bold">
                <span
                  className={`flex h-6 w-6 flex-none items-center justify-center rounded-full text-xs ${
                    done
                      ? "bg-ok text-ok-ink"
                      : active
                        ? "bg-primary text-white"
                        : "bg-subtle text-muted"
                  }`}
                >
                  {done ? <Check size={14} aria-hidden="true" /> : index + 1}
                </span>
                <span className={`hidden sm:inline ${active ? "text-heading" : "text-muted"}`}>
                  {step.title}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
