"use client";

import { ImagePlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { prepareAlbumPhoto } from "@/lib/image-client";
import type { AlbumPerson } from "@/lib/types";
import { Chip } from "./chip";

const MAX_BATCH = 40;
const PREVIEWS = 12;

/** Sube varias fotos a la vez, de tres en tres. */
export function UploadDialog({
  people,
  me,
  left,
  onClose,
}: {
  people: AlbumPerson[];
  me: string;
  /** Fotos que caben todavía en el álbum. */
  left: number;
  onClose: () => void;
}) {
  const limit = Math.min(MAX_BATCH, left);
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  const previews = useMemo(
    () => files.slice(0, PREVIEWS).map((file) => URL.createObjectURL(file)),
    [files],
  );
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Quien sube suele salir en la foto: se ofrece primero.
  const ordered = useMemo(
    () => [...people].sort((a, b) => (a.id === me ? -1 : b.id === me ? 1 : 0)),
    [people, me],
  );

  function add(list: FileList | null) {
    const picked = Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));
    if (!picked.length) return;
    setErrors([]);
    setFiles((current) => {
      const next = [...current, ...picked];
      if (next.length > limit) {
        toast(
          limit < MAX_BATCH
            ? `Solo caben ${limit} fotos más en el álbum.`
            : `Se suben ${MAX_BATCH} fotos como mucho de cada vez.`,
        );
      }
      return next.slice(0, limit);
    });
  }

  async function upload() {
    const queue = [...files];
    const total = queue.length;
    const failed: string[] = [];
    let done = 0;
    setErrors([]);
    setProgress({ done, total });

    async function worker() {
      while (queue.length) {
        const file = queue.shift()!;
        try {
          let photo;
          try {
            photo = await prepareAlbumPhoto(file);
          } catch {
            throw new Error("no se pudo leer. Prueba con JPG o PNG.");
          }
          const body = new FormData();
          body.append("full", photo.full, "foto");
          body.append("thumb", photo.thumb, "miniatura");
          body.append("width", String(photo.width));
          body.append("height", String(photo.height));
          body.append("takenAt", photo.takenAt.toISOString());
          body.append("people", tags.join(","));
          const response = await fetch("/api/album", { method: "POST", body });
          if (!response.ok) {
            // Álbum lleno: no tiene sentido seguir intentando el resto.
            if (response.status === 507) queue.length = 0;
            const json = (await response.json().catch(() => ({}))) as { error?: string };
            throw new Error(json.error ?? "no se pudo subir.");
          }
        } catch (error) {
          failed.push(`${file.name}: ${error instanceof Error ? error.message : "no se pudo subir."}`);
        } finally {
          done += 1;
          setProgress({ done, total });
        }
      }
    }

    await Promise.all([worker(), worker(), worker()]);

    const uploaded = total - failed.length;
    if (uploaded > 0) {
      toast.success(uploaded === 1 ? "Foto subida al álbum" : `${uploaded} fotos subidas al álbum`);
      router.refresh();
    }
    setProgress(null);
    setFiles([]);
    if (failed.length) setErrors(failed);
    else ref.current?.close();
  }

  const busy = progress !== null;
  const label =
    files.length === 0
      ? "Subir fotos"
      : files.length === 1
        ? "Subir 1 foto"
        : `Subir ${files.length} fotos`;

  return (
    <dialog
      ref={ref}
      className="sheet m-auto max-h-[calc(100dvh-24px)] w-[min(640px,calc(100vw-24px))] overflow-y-auto rounded-md bg-surface p-0 text-fg shadow-lift"
      aria-labelledby="upload-title"
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <h2 id="upload-title" className="text-[32px] leading-none font-extrabold uppercase">
            Subir fotos
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon -mt-2 -mr-2"
            onClick={() => ref.current?.close()}
            disabled={busy}
            aria-label="Cerrar"
          >
            <X size={22} aria-hidden />
          </button>
        </div>
        <p className="mt-3 text-fg-mute">
          Se ordenan solas por la fecha en que se hicieron. Hasta {limit} de
          cada vez.
        </p>

        <label
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!busy) add(e.dataTransfer.files);
          }}
          className={`mt-6 flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 text-center transition-colors duration-150 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus ${
            dragging ? "border-primary bg-slate" : "border-teal bg-bg hover:border-fg"
          }`}
        >
          <ImagePlus size={30} className="text-primary" aria-hidden />
          <span className="font-bold uppercase">Elige fotos o arrástralas aquí</span>
          <span className="text-[14px] text-fg-mute">JPG, PNG o WebP. Se reducen antes de subir.</span>
          <input
            type="file"
            multiple
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              add(e.target.files);
              e.target.value = "";
            }}
          />
        </label>

        {files.length > 0 && (
          <div className="mt-5">
            <div className="flex items-center justify-between gap-3">
              <p className="font-bold">
                {files.length === 1 ? "1 foto elegida" : `${files.length} fotos elegidas`}
              </p>
              {!busy && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setFiles([])}>
                  Vaciar
                </button>
              )}
            </div>
            <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">
              {previews.map((src) => (
                <li key={src}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="aspect-square w-full rounded-sm object-cover" />
                </li>
              ))}
              {files.length > PREVIEWS && (
                <li className="grid aspect-square place-items-center rounded-sm bg-slate text-[15px] font-bold">
                  +{files.length - PREVIEWS}
                </li>
              )}
            </ul>
          </div>
        )}

        {people.length > 0 && (
          <fieldset className="mt-6" disabled={busy}>
            <legend className="label">¿Quién sale? (opcional)</legend>
            <p className="mb-3 text-[14px] text-fg-mute">
              Se marca en todas las fotos de esta subida. Luego puedes cambiarlo
              en cada foto.
            </p>
            <div className="flex flex-wrap gap-2">
              {ordered.map((p) => (
                <Chip
                  key={p.id}
                  on={tags.includes(p.id)}
                  onClick={() =>
                    setTags((t) => (t.includes(p.id) ? t.filter((x) => x !== p.id) : [...t, p.id]))
                  }
                >
                  {p.id === me ? `${p.displayName} (tú)` : p.displayName}
                </Chip>
              ))}
            </div>
          </fieldset>
        )}

        {progress && (
          <div className="mt-6" aria-live="polite">
            <div className="flex justify-between text-[14px] font-bold uppercase">
              <span>Subiendo</span>
              <span className="tabular">
                {progress.done} de {progress.total}
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate">
              <div
                className="h-full origin-left bg-primary transition-transform duration-300 ease-(--ease-out)"
                style={{ transform: `scaleX(${progress.done / Math.max(1, progress.total)})` }}
              />
            </div>
          </div>
        )}

        {errors.length > 0 && (
          <div role="alert" className="mt-5 rounded-sm bg-bg p-4 text-[14px] text-error">
            <p className="font-bold">
              {errors.length === 1 ? "No se pudo subir 1 foto:" : `No se pudieron subir ${errors.length} fotos:`}
            </p>
            <ul className="mt-1 list-disc space-y-0.5 pl-5">
              {errors.slice(0, 8).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-7 flex justify-end gap-2">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => ref.current?.close()}
            disabled={busy}
          >
            {errors.length ? "Cerrar" : "Cancelar"}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={upload}
            disabled={busy || files.length === 0}
          >
            {busy ? "Subiendo…" : label}
          </button>
        </div>
      </div>
    </dialog>
  );
}
