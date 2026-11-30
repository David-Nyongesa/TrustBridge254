import { GripVertical, Star, Trash2 } from "lucide-react";
import { useState } from "react";

import { api } from "../../api/client";
import { toast } from "../../lib/toast";
import DropZone from "../DropZone";
import { Alert, Badge, Card } from "../ui";

const MAX_PHOTOS = 12;

function UploadRow({ item }) {
  return (
    <li className="flex items-center gap-3 rounded-xl bg-subtle px-3 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate font-semibold">{item.name}</span>
      {item.error ? (
        <span className="text-danger">{item.error}</span>
      ) : (
        <span className="flex w-40 items-center gap-2">
          <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
            <span
              className="block h-full rounded-full bg-gold transition-[width]"
              style={{ width: `${item.progress}%` }}
            />
          </span>
          <span className="w-9 text-right text-muted">{item.progress}%</span>
        </span>
      )}
    </li>
  );
}

export default function PhotoManager({ listingId, photos, onChange, disabled = false }) {
  const [uploads, setUploads] = useState([]);
  const [dragging, setDragging] = useState(null);
  const [error, setError] = useState("");
  const room = MAX_PHOTOS - photos.length;

  async function upload(files) {
    setError("");
    const batch = files.slice(0, room).map((file, i) => ({
      key: `${Date.now()}-${i}`,
      name: file.name,
      file,
      progress: 0,
    }));
    if (files.length > room) toast.info(`Only ${room} more photo${room === 1 ? "" : "s"} fit.`);
    setUploads((current) => [...current, ...batch]);
    let current = photos;
    for (const item of batch) {
      const body = new FormData();
      body.append("photo", item.file);
      const update = (changes) =>
        setUploads((rows) =>
          rows.map((row) => (row.key === item.key ? { ...row, ...changes } : row)),
        );
      try {
        const photo = await api(`/api/listings/${listingId}/photos`, {
          method: "POST",
          body,
          onProgress: (progress) => update({ progress }),
        });
        current = [...current, photo];
        onChange(current);
        setUploads((rows) => rows.filter((row) => row.key !== item.key));
      } catch (failure) {
        update({ error: failure.message });
      }
    }
  }

  async function attempt(action) {
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(failure.message);
    }
  }

  const makeCover = (photo) =>
    attempt(async () => {
      await api(`/api/listings/${listingId}/photos/${photo.id}`, {
        method: "PATCH",
        body: { is_cover: true },
      });
      onChange(photos.map((p) => ({ ...p, is_cover: p.id === photo.id })));
      toast.success("Cover photo changed.");
    });

  const remove = (photo) =>
    attempt(async () => {
      await api(`/api/listings/${listingId}/photos/${photo.id}`, { method: "DELETE" });
      const rest = photos.filter((p) => p.id !== photo.id);
      if (photo.is_cover && rest.length) rest[0] = { ...rest[0], is_cover: true };
      onChange(rest);
    });

  const move = (fromId, toId) =>
    attempt(async () => {
      const order = [...photos];
      const from = order.findIndex((p) => p.id === fromId);
      const to = order.findIndex((p) => p.id === toId);
      if (from < 0 || to < 0 || from === to) return;
      order.splice(to, 0, order.splice(from, 1)[0]);
      const sorted = order.map((photo, index) => ({ ...photo, sort_order: index }));
      onChange(sorted);
      const changed = sorted.filter(
        (photo) => photos.find((p) => p.id === photo.id).sort_order !== photo.sort_order,
      );
      await Promise.all(
        changed.map((photo) =>
          api(`/api/listings/${listingId}/photos/${photo.id}`, {
            method: "PATCH",
            body: { sort_order: photo.sort_order },
          }),
        ),
      );
    });

  return (
    <Card aria-labelledby="photos-title" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="photos-title" className="text-lg font-bold text-heading">
            Photos
          </h2>
          <p className="text-sm text-muted">
            {photos.length} of {MAX_PHOTOS}. Drag to reorder; the cover shows in search.
          </p>
        </div>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {photos.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {photos.map((photo, index) => (
            <li
              key={photo.id}
              draggable={!disabled}
              onDragStart={() => setDragging(photo.id)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                move(dragging, photo.id);
                setDragging(null);
              }}
              className={`group relative overflow-hidden rounded-2xl ring-1 ring-line transition ${
                dragging === photo.id ? "opacity-40" : ""
              }`}
            >
              <img
                src={photo.url}
                alt={`Photo ${index + 1}`}
                className="aspect-[4/3] w-full bg-subtle object-cover"
              />
              {photo.is_cover && (
                <span className="absolute top-2 left-2">
                  <Badge tone="gold" icon={Star}>
                    Cover
                  </Badge>
                </span>
              )}
              {!disabled && (
                <>
                  <span className="absolute top-2 right-2 rounded-lg bg-night/60 p-1 text-white opacity-0 transition group-hover:opacity-100">
                    <GripVertical size={16} aria-hidden="true" />
                  </span>
                  <div className="absolute inset-x-2 bottom-2 flex gap-1.5 opacity-100 transition md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                    {!photo.is_cover && (
                      <button
                        type="button"
                        onClick={() => makeCover(photo)}
                        className="flex-1 rounded-lg bg-white/95 px-2 py-1.5 text-xs font-bold text-royal"
                      >
                        Make cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(photo)}
                      aria-label={`Delete photo ${index + 1}`}
                      className="rounded-lg bg-white/95 px-2 py-1.5 text-danger"
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {uploads.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Uploads">
          {uploads.map((item) => (
            <UploadRow key={item.key} item={item} />
          ))}
        </ul>
      )}
      {!disabled && room > 0 && (
        <DropZone label="Add photos" multiple onFiles={upload} className="min-h-40" />
      )}
      {photos.length === 0 && uploads.length === 0 && (
        <p className="text-sm text-muted">
          Add at least one photo before sending the listing for review.
        </p>
      )}
    </Card>
  );
}
