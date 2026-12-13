"use client";

import { ImagePlus, LoaderCircle, X } from "lucide-react";
import { useId, useState } from "react";
import { compressImage } from "@/lib/image-client";
import { imageUrl } from "@/lib/types";

export function ImageInput({
  value,
  onChange,
  label,
  shape = "square",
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
        blob = await compressImage(file);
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
          className={`group relative flex ${aspect} w-full cursor-pointer flex-col items-center justify-center gap-2 overflow-hidden rounded-md border-2 text-center transition-colors duration-150 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
            value
              ? "border-transparent bg-surface"
              : dragging
                ? "border-primary bg-slate"
                : "border-dashed border-teal bg-bg hover:border-fg"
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
              <ImagePlus size={26} className="text-primary" aria-hidden />
              <span className="px-2 text-[13px] font-bold text-fg uppercase">
                {label}
              </span>
            </>
          )}
          {value && !busy && (
            <span className="absolute inset-x-2 bottom-2 rounded-sm bg-primary py-1.5 text-[12px] font-bold text-on-primary uppercase opacity-0 transition-opacity duration-150 group-hover:opacity-100">
              Cambiar foto
            </span>
          )}
          {busy && (
            <span className="absolute inset-0 grid place-items-center bg-bg/70">
              <LoaderCircle size={24} className="animate-spin text-primary" aria-label="Subiendo foto" />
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
            className="absolute top-2 right-2 grid size-8 place-items-center rounded-sm bg-bg/90 text-fg"
            aria-label="Quitar foto"
            title="Quitar foto"
          >
            <X size={16} aria-hidden />
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-[14px] font-bold text-error">
          {error}
        </p>
      )}
    </div>
  );
}
