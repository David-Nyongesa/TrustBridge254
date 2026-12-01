import { Building2, Car, Grid2x2 } from "lucide-react";
import { useState } from "react";

import Lightbox from "../Lightbox";

export default function Gallery({ photos, title, vehicle = false }) {
  const [open, setOpen] = useState(null);
  const ordered = [...photos].sort(
    (a, b) => Number(b.is_cover) - Number(a.is_cover) || a.sort_order - b.sort_order,
  );
  const images = ordered.map((photo, i) => ({
    url: photo.url,
    alt: `${title}, photo ${i + 1} of ${ordered.length}`,
  }));

  if (!ordered.length) {
    const Icon = vehicle ? Car : Building2;
    return (
      <div className="flex h-64 items-center justify-center rounded-3xl bg-gradient-to-br from-royal to-night text-sky/50 md:h-96">
        <Icon size={64} aria-hidden="true" />
      </div>
    );
  }

  const tiles = ordered.slice(0, 5);
  const layout =
    tiles.length >= 5
      ? "md:grid-cols-4 md:grid-rows-2"
      : tiles.length >= 3
        ? "md:grid-cols-3 md:grid-rows-2"
        : tiles.length === 2
          ? "md:grid-cols-2"
          : "";

  return (
    <div className="relative">
      <div
        className={`flex snap-x snap-mandatory gap-2 overflow-x-auto rounded-3xl md:grid md:h-[30rem] md:overflow-hidden ${layout}`}
      >
        {tiles.map((photo, i) => (
          <button
            key={photo.id}
            type="button"
            aria-label={`Open photo ${i + 1} of ${ordered.length}`}
            onClick={() => setOpen(i)}
            className={`group relative w-full flex-none snap-center overflow-hidden bg-subtle md:w-auto ${
              i === 0 && tiles.length > 2 ? "md:col-span-2 md:row-span-2" : ""
            } ${i === 0 && tiles.length === 1 ? "md:h-full" : ""}`}
          >
            <img
              src={photo.url}
              alt={images[i].alt}
              className="aspect-[4/3] h-full w-full object-cover transition duration-700 group-hover:scale-105 md:aspect-auto"
            />
            <span className="absolute inset-0 bg-night/0 transition group-hover:bg-night/10" />
          </button>
        ))}
      </div>
      {ordered.length > 1 && (
        <button
          type="button"
          onClick={() => setOpen(0)}
          className="absolute right-4 bottom-4 flex min-h-11 items-center gap-2 rounded-xl bg-white/95 px-4 text-sm font-bold text-royal shadow-card backdrop-blur transition hover:bg-white"
        >
          <Grid2x2 size={16} aria-hidden="true" />
          Show all {ordered.length} photos
        </button>
      )}
      {open !== null && (
        <Lightbox images={images} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
      )}
    </div>
  );
}
