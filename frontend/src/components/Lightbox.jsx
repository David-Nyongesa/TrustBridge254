import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { isolate } from "./ui";

export default function Lightbox({ images, index, onIndex, onClose }) {
  const [zoomed, setZoomed] = useState(false);
  const touchX = useRef(null);
  const root = useRef(null);
  const count = images.length;
  const go = (step) => {
    setZoomed(false);
    onIndex((index + step + count) % count);
  };

  useEffect(() => isolate(root.current), []);

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowRight") go(1);
      if (event.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  });

  const image = images[index];
  const control =
    "flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20 backdrop-blur hover:bg-white/20";
  return createPortal(
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${count}`}
      className="fixed inset-0 z-[70] flex animate-[fade-up_.2s_both] flex-col bg-night/95"
      onTouchStart={(event) => {
        touchX.current = event.touches[0].clientX;
      }}
      onTouchEnd={(event) => {
        const delta = event.changedTouches[0].clientX - (touchX.current ?? 0);
        if (Math.abs(delta) > 50) go(delta < 0 ? 1 : -1);
      }}
    >
      <div className="flex items-center justify-between p-4 text-white">
        <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-bold">
          {index + 1} / {count}
        </span>
        <div className="flex gap-2">
          <button
            type="button"
            className={control}
            aria-label={zoomed ? "Zoom out" : "Zoom in"}
            onClick={() => setZoomed((z) => !z)}
          >
            {zoomed ? (
              <ZoomOut size={20} aria-hidden="true" />
            ) : (
              <ZoomIn size={20} aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            className={control}
            aria-label="Close photos"
            onClick={onClose}
            autoFocus
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto px-4">
        <img
          key={image.url}
          src={image.url}
          alt={image.alt || `Photo ${index + 1} of ${count}`}
          onClick={() => setZoomed((z) => !z)}
          className={`animate-scale-in rounded-2xl object-contain transition-transform duration-300 ${
            zoomed
              ? "max-h-none max-w-none scale-150 cursor-zoom-out"
              : "max-h-full max-w-full cursor-zoom-in"
          }`}
        />
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              className={`${control} absolute left-4`}
              onClick={() => go(-1)}
            >
              <ChevronLeft size={24} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              className={`${control} absolute right-4`}
              onClick={() => go(1)}
            >
              <ChevronRight size={24} aria-hidden="true" />
            </button>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto p-4">
          {images.map((item, i) => (
            <button
              key={item.url + i}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
              onClick={() => onIndex(i)}
              className={`flex-none overflow-hidden rounded-lg ring-2 transition ${
                i === index ? "ring-gold" : "opacity-60 ring-transparent hover:opacity-100"
              }`}
            >
              <img src={item.url} alt="" className="h-14 w-20 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>,
    document.body,
  );
}
