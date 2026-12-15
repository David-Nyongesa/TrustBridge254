import { CircleAlert, CircleCheck, Eye, EyeOff, Info, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";

const BUTTON = {
  gold: "bg-gold text-royal shadow-sm shadow-gold/30 hover:brightness-105 active:brightness-95",
  royal: "bg-primary text-white shadow-sm hover:bg-primary-hover",
  outline: "bg-surface text-heading ring-1 ring-line hover:bg-subtle",
  light: "bg-white text-royal shadow-sm hover:bg-sky",
  ghost: "text-heading hover:bg-subtle",
  danger: "bg-surface text-danger ring-1 ring-danger/40 hover:bg-danger-tint",
  quiet: "text-link underline-offset-4 hover:underline",
};
const SIZE = {
  md: "min-h-12 px-5 text-[15px]",
  sm: "min-h-10 px-3.5 text-sm",
  lg: "min-h-14 px-7 text-lg",
};
const BUTTON_BASE =
  "inline-flex items-center justify-center gap-2 rounded-xl font-bold whitespace-nowrap transition duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:cursor-not-allowed disabled:opacity-60";

export function buttonClass({ variant = "royal", size = "md", className = "" } = {}) {
  const sizing = variant === "quiet" ? "min-h-0 px-0" : SIZE[size];
  return `${BUTTON_BASE} ${sizing} ${BUTTON[variant]} ${className}`;
}

export function Button({
  variant = "royal",
  size = "md",
  icon: Icon,
  className = "",
  busy = false,
  children,
  ...props
}) {
  return (
    <button
      type="button"
      className={buttonClass({ variant, size, className })}
      disabled={busy || props.disabled}
      aria-busy={busy || undefined}
      {...props}
    >
      {busy ? <Spinner /> : Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = "royal",
  size = "md",
  icon: Icon,
  className = "",
  children,
  ...props
}) {
  return (
    <Link className={buttonClass({ variant, size, className })} {...props}>
      {Icon && <Icon size={18} aria-hidden="true" />}
      {children}
    </Link>
  );
}

export function IconButton({ label, icon: Icon, className = "", ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition hover:bg-subtle focus-visible:outline-2 focus-visible:outline-gold ${className}`}
      {...props}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}

export function Spinner({ className = "h-4 w-4" }) {
  return (
    <span
      aria-hidden="true"
      className={`${className} inline-block animate-spin rounded-full border-2 border-current border-r-transparent`}
    />
  );
}

const INPUT =
  "min-h-12 w-full rounded-xl border bg-surface px-3.5 text-base text-ink transition placeholder:text-muted/70 focus:border-link focus:outline-none focus:ring-4 focus:ring-link/15 disabled:bg-subtle disabled:text-muted";

export function Field({
  label,
  error,
  hint,
  as = "input",
  icon: Icon,
  trailing,
  className = "",
  inputClassName = "",
  children,
  ...props
}) {
  const id = useId();
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  const Control = as;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-bold text-ink">
        {label}
      </label>
      <div className="relative">
        {Icon && (
          <Icon
            size={18}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted"
          />
        )}
        <Control
          id={id}
          className={`${INPUT} ${as === "textarea" ? "py-3" : ""} ${Icon ? "pl-10" : ""} ${
            trailing ? "pr-12" : ""
          } ${error ? "border-danger" : "border-line"} ${inputClassName}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          {...props}
        >
          {children}
        </Control>
        {trailing && <div className="absolute top-1/2 right-1 -translate-y-1/2">{trailing}</div>}
      </div>
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p
          id={`${id}-error`}
          className="flex items-start gap-1.5 text-sm font-semibold text-danger"
        >
          <CircleAlert size={16} className="mt-0.5 flex-none" aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}

export function passwordStrength(password) {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (password.length >= 12 || /[^A-Za-z0-9]/.test(password)) score += 1;
  return score;
}

const STRENGTH = ["Too short", "Weak", "Fair", "Good", "Strong"];
const STRENGTH_COLOUR = ["bg-line", "bg-danger", "bg-gold", "bg-ok-ink/70", "bg-ok-ink"];

export function PasswordField({ meter = false, ...props }) {
  const [visible, setVisible] = useState(false);
  const score = passwordStrength(props.value);
  return (
    <div className="flex flex-col gap-2">
      <Field
        type={visible ? "text" : "password"}
        trailing={
          <IconButton
            label={visible ? "Hide password" : "Show password"}
            icon={visible ? EyeOff : Eye}
            aria-pressed={visible}
            className="h-10 w-10 text-muted"
            onClick={() => setVisible((v) => !v)}
          />
        }
        {...props}
      />
      {meter && props.value && (
        <div className="flex items-center gap-3" aria-live="polite">
          <div className="flex flex-1 gap-1" aria-hidden="true">
            {[1, 2, 3, 4].map((bar) => (
              <span
                key={bar}
                className={`h-1.5 flex-1 rounded-full transition-colors ${
                  score >= bar ? STRENGTH_COLOUR[score] : "bg-line"
                }`}
              />
            ))}
          </div>
          <span className="w-20 text-right text-xs font-bold text-muted">{STRENGTH[score]}</span>
        </div>
      )}
    </div>
  );
}

export function CodeField({ label, error, value = "", onChange, ...props }) {
  const id = useId();
  const [focused, setFocused] = useState(false);
  const digits = value.padEnd(6, " ").slice(0, 6).split("");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold text-ink">
        {label}
      </label>
      <div className="relative">
        <div className="grid grid-cols-6 gap-2" aria-hidden="true">
          {digits.map((digit, index) => {
            const active = focused && index === Math.min(value.length, 5);
            return (
              <span
                key={index}
                className={`flex h-14 items-center justify-center rounded-xl border-2 bg-surface text-2xl font-extrabold text-heading transition ${
                  error
                    ? "border-danger"
                    : active
                      ? "border-link ring-4 ring-link/15"
                      : "border-line"
                }`}
              >
                {digit.trim()}
              </span>
            );
          })}
        </div>
        <input
          id={id}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={value}
          onChange={(event) => {
            event.target.value = event.target.value.replace(/\D/g, "").slice(0, 6);
            onChange(event);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-invalid={error ? true : undefined}
          className="absolute inset-0 h-full w-full cursor-text opacity-0"
          {...props}
        />
      </div>
      {error && <p className="text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

export function Checkbox({ label, error, ...props }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="flex cursor-pointer items-start gap-3 text-[15px] leading-snug">
        <input
          type="checkbox"
          className="mt-0.5 h-5 w-5 flex-none accent-royal dark:accent-gold"
          {...props}
        />
        <span>{label}</span>
      </label>
      {error && <p className="pl-8 text-sm font-semibold text-danger">{error}</p>}
    </div>
  );
}

const ALERT = {
  error: ["border-danger/30 bg-danger-tint text-danger", CircleAlert],
  success: ["border-ok-ink/20 bg-ok text-ok-ink", CircleCheck],
  info: ["border-gold/40 bg-gold-tint text-ink", Info],
};

export function Alert({ tone = "info", children }) {
  const [classes, Icon] = ALERT[tone];
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border px-4 py-3 text-[15px] font-semibold ${classes}`}
    >
      <Icon size={20} className="mt-px flex-none" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

export function Card({ className = "", flush = false, children, ...props }) {
  return (
    <section
      className={`rounded-3xl border border-line bg-surface shadow-card ${flush ? "" : "p-5 md:p-7"} ${className}`}
      {...props}
    >
      {children}
    </section>
  );
}

export function PageTitle({ eyebrow, title, children, actions }) {
  return (
    <div className="flex animate-fade-up flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        {eyebrow && (
          <p className="text-sm font-bold tracking-wide text-accent uppercase">{eyebrow}</p>
        )}
        <h1 className="text-3xl font-extrabold tracking-tight text-heading md:text-4xl">{title}</h1>
        {children && <p className="max-w-2xl text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

const BADGE = {
  royal: "bg-link/10 text-link",
  gold: "bg-gold-tint text-accent ring-1 ring-gold/30",
  ok: "bg-ok text-ok-ink",
  muted: "bg-subtle text-muted",
  danger: "bg-danger-tint text-danger",
};

export function Badge({ tone = "muted", icon: Icon, children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap ${BADGE[tone]}`}
    >
      {Icon && <Icon size={13} aria-hidden="true" />}
      {children}
    </span>
  );
}

export function Skeleton({ className = "" }) {
  return <span aria-hidden="true" className={`skeleton block rounded-lg ${className}`} />;
}

export function Loading({ label = "Loading…", rows = 3 }) {
  return (
    <div role="status" className="flex flex-col gap-3 py-4">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={`h-5 ${["w-2/3", "w-full", "w-5/6"][i % 3]}`} />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="flex animate-fade-up flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      {Icon && (
        <span className="mb-1 flex h-14 w-14 items-center justify-center rounded-2xl bg-gold-tint text-accent">
          <Icon size={26} aria-hidden="true" />
        </span>
      )}
      <h2 className="text-lg font-bold text-heading">{title}</h2>
      {children && <p className="max-w-md text-muted">{children}</p>}
      {action}
    </div>
  );
}

export function Avatar({ name, size = "h-10 w-10 text-sm" }) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center rounded-full bg-gradient-to-br from-gold to-[#e8c25a] font-extrabold text-royal ${size}`}
    >
      {initials}
    </span>
  );
}

export function Kbd({ children, className = "border-white/25 bg-white/10" }) {
  return (
    <kbd className={`rounded-md border px-1.5 py-0.5 font-sans text-[11px] font-bold ${className}`}>
      {children}
    </kbd>
  );
}

// Hides everything outside a dialog from pointer, keyboard and screen readers while it is open.
export function isolate(node) {
  let layer = node;
  while (layer?.parentElement && layer.parentElement !== document.body) layer = layer.parentElement;
  const hidden = [...document.body.children].filter(
    (el) => el !== layer && !el.hasAttribute("inert"),
  );
  for (const el of hidden) {
    el.setAttribute("inert", "");
    el.setAttribute("aria-hidden", "true");
  }
  return () => {
    for (const el of hidden) {
      el.removeAttribute("inert");
      el.removeAttribute("aria-hidden");
    }
  };
}

export function Modal({ open, onClose, label, className = "", children }) {
  const panel = useRef(null);
  // Callers often pass an inline function. Reading it through a ref keeps the effect below from
  // restarting on every render, which would pull focus out of the field being typed in.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.activeElement;
    const restore = isolate(panel.current);
    const onKey = (event) => {
      if (event.key === "Escape") close.current();
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    panel.current?.querySelector("input, button, [href], [tabindex]")?.focus();
    return () => {
      restore();
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
      previous?.focus?.();
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]">
      <button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        className="absolute inset-0 animate-[fade-up_.2s_both] bg-night/60 backdrop-blur-sm"
        onClick={onClose}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`relative w-full animate-scale-in rounded-3xl border border-line bg-surface shadow-lift ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function CloseButton({ onClick, label = "Close" }) {
  return <IconButton label={label} icon={X} onClick={onClick} className="text-muted" />;
}

export function BridgeArcs({ className = "" }) {
  return (
    <svg
      viewBox="0 0 1000 400"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
    >
      <path
        d="M-20 400 Q500 40 1020 400"
        fill="none"
        stroke="#d4a72c"
        strokeOpacity="0.28"
        strokeWidth="2"
      />
      <path
        d="M-20 400 Q500 130 1020 400"
        fill="none"
        stroke="#d4a72c"
        strokeOpacity="0.16"
        strokeWidth="2"
      />
      <path
        d="M-20 400 Q500 220 1020 400"
        fill="none"
        stroke="#d4a72c"
        strokeOpacity="0.08"
        strokeWidth="2"
      />
    </svg>
  );
}
