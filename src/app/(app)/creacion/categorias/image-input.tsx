"use client";

import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { useId, useState } from "react";
import { imageUrl } from "@/lib/types";

const MAX_SIDE = 1400;

async function encode(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, type, 0.85),
  );
}

/** Reduce la foto en el navegador antes de subirla (WebP, máx. 1400 px). */
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const webp = await encode(canvas, "image/webp");
  if (webp?.type === "image/webp") return webp;
  const jpeg = await encode(canvas, "image/jpeg");
  if (!jpeg) throw new Error("encode");
  return jpeg;
}

export function ImageInput({
  value,
  onChange,
  label,
  shape = "portrait",
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  label: string;
  shape?: "portrait" | "square";
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Eso no es una imagen.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      let blob: Blob;
      try {
        blob = await compress(file);
      } catch {
        throw new Error(
          "No se pudo leer la foto. Prueba con un JPG o PNG.",
        );
      }
      const body = new FormData();
      body.append("file", blob, "foto");
      const response = await fetch("/api/images", { method: "POST", body });
      const json = (await response.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!response.ok || !json.id) {
        throw new Error(json.error ?? "No se pudo subir la foto.");
      }
      onChange(json.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la foto.");
    } finally {
      setBusy(false);
    }
  }

  const aspect = shape === "square" ? "aspect-square" : "aspect-[4/5]";

  return (
    <div>
      <div className="relative">
        <label
          htmlFor={id}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            upload(e.dataTransfer.files[0]);
          }}
          className={`group relative flex ${aspect} w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-md border-2 text-center transition-colors duration-150 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus-outer ${
            value
              ? "border-transparent bg-surface-card"
              : dragging
                ? "border-ink bg-secondary-bg"
                : "border-dashed border-stone bg-canvas hover:border-ash"
          }`}
        >
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl(value)}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : (
            <>
              <ImagePlus size={24} className="text-mute" aria-hidden />
              <span className="px-2 text-[13px] font-semibold text-ink">
                {label}
              </span>
            </>
          )}
          {value && !busy && (
            <span className="absolute inset-x-2 bottom-2 rounded-full bg-canvas/90 py-1.5 text-[12px] font-bold text-ink opacity-0 transition-opacity duration-150 group-hover:opacity-100">
              Cambiar foto
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 grid place-items-center bg-canvas/70">
              <LoaderCircle size={24} className="animate-spin text-ink" aria-label="Subiendo foto" />
            </span>
          )}
          <input
            id={id}
            type="file"
            accept="image/*"
            className="sr-only"
            aria-label={label}
            onChange={(e) => {
              upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {value && !busy && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-canvas/90 text-ink"
            aria-label="Quitar foto"
            title="Quitar foto"
          >
            <X size={16} aria-hidden />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[13px] font-semibold text-error">
          {error}
        </p>
      )}
    </div>
  );
}
