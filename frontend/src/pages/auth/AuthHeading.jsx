export default function AuthHeading({ eyebrow, title, children }) {
  return (
    <div className="flex flex-col gap-2">
      {eyebrow && (
        <p className="text-sm font-bold tracking-wide text-accent uppercase">{eyebrow}</p>
      )}
      <h1 className="text-3xl font-extrabold tracking-tight text-heading md:text-4xl">{title}</h1>
      {children && <div className="leading-relaxed text-muted">{children}</div>}
    </div>
  );
}
