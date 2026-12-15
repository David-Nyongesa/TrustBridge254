export function Detail({ icon: Icon, label, children }) {
  return (
    <div className="flex items-start gap-3">
      {Icon && (
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-gold-tint text-accent">
          <Icon size={20} aria-hidden="true" />
        </span>
      )}
      <div className="min-w-0">
        <dt className="text-sm font-semibold text-muted">{label}</dt>
        <dd className="font-bold break-words text-ink">{children}</dd>
      </div>
    </div>
  );
}

export function ListingStrip({ listing, children }) {
  return (
    <div className="flex items-center gap-4">
      <span className="h-16 w-20 flex-none overflow-hidden rounded-2xl bg-gradient-to-br from-royal to-night">
        {listing.cover_url && (
          <img src={listing.cover_url} alt="" className="h-full w-full object-cover" />
        )}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm text-muted">{listing.town}</p>
        <p className="line-clamp-2 font-extrabold text-heading">{listing.title}</p>
        {children}
      </div>
    </div>
  );
}
