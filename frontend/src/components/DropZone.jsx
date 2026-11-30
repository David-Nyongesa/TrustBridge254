import { ImageUp } from "lucide-react";
import { useEffect, useState } from "react";

export function usePreview(file) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return undefined;
    }
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);
  return url;
}

export default function DropZone({
  label,
  hint = "JPEG, PNG or WebP, up to 5 MB",
  accept = "image/jpeg,image/png,image/webp",
  multiple = false,
  name,
  preview,
  disabled = false,
  onFiles,
  className = "",
}) {
  const [over, setOver] = useState(false);

  function take(list) {
    const files = [...list].filter((file) => accept.split(",").includes(file.type));
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  }

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (!disabled) take(event.dataTransfer.files);
      }}
      className={`group relative flex cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-2xl border-2 border-dashed p-5 text-center transition has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-link/20 ${
        over ? "border-link bg-link/5" : "border-line bg-subtle hover:border-sky"
      } ${disabled ? "pointer-events-none opacity-60" : ""} ${className}`}
    >
      {preview ? (
        <img src={preview} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <>
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface text-accent shadow-card transition group-hover:-translate-y-0.5">
            <ImageUp size={22} aria-hidden="true" />
          </span>
          <span className="font-bold text-ink">{label}</span>
          <span className="text-sm text-muted">
            Drop here or <span className="font-bold text-link">browse</span> · {hint}
          </span>
        </>
      )}
      {preview && (
        <span className="absolute inset-x-2 bottom-2 rounded-xl bg-night/75 px-3 py-1.5 text-sm font-bold text-white backdrop-blur">
          {label} · change
        </span>
      )}
      <input
        type="file"
        name={name}
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-label={label}
        className="sr-only"
        onChange={(event) => {
          take(event.target.files);
          event.target.value = "";
        }}
      />
    </label>
  );
}
