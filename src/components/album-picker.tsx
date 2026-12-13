"use client";

import { Check, Heart, LoaderCircle, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { imageUrl } from "@/lib/types";

export type PickedPhoto = { id: string; thumbId: string };

type Listing = {
  photos: { id: string; thumbId: string; folderId: string | null; loves: number }[];
  folders: { id: string; name: string }[];
};

/**
 * Elegir fotos del álbum. Con `multiple`, varias de golpe (para nominar
 * fotos en «Foto del año»); si no, una sola.
 */
export function AlbumPicker({
  title,
  multiple = false,
  exclude = [],
  onPick,
  onClose,
}: {
  title: string;
  multiple?: boolean;
  /** Fotos que ya están elegidas y no se pueden repetir. */
  exclude?: string[];
  onPick: (photos: PickedPhoto[]) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [listing, setListing] = useState<Listing | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [folder, setFolder] = useState<string>("all");
  const [chosen, setChosen] = useState<PickedPhoto[]>([]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    let cancelled = false;
    fetch("/api/album", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const json = (await response.json()) as Listing;
        if (!cancelled) setListing(json);
      })
      .catch(() => {
        if (!cancelled) setError("No se pudo cargar el álbum. Cierra y vuelve a intentarlo.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const taken = new Set(exclude);
  const loved = (listing?.photos ?? [])
    .filter((p) => p.loves > 0 && !taken.has(p.id))
    .sort((a, b) => b.loves - a.loves);
  const visible =
    folder === "loved"
      ? loved
      : (listing?.photos ?? []).filter(
          (p) =>
            !taken.has(p.id) &&
            (folder === "all" || (folder === "none" ? p.folderId === null : p.folderId === folder)),
        );
  const topFive = loved.slice(0, 5);

  function toggle(photo: PickedPhoto) {
    if (!multiple) {
      onPick([photo]);
      ref.current?.close();
      return;
    }
    setChosen((list) =>
      list.some((p) => p.id === photo.id) ? list.filter((p) => p.id !== photo.id) : [...list, photo],
    );
  }

  return (
    <dialog
      ref={ref}
      className="sheet m-auto h-[min(760px,calc(100dvh-24px))] w-[min(900px,calc(100vw-24px))] overflow-hidden rounded-md bg-surface p-0 text-fg shadow-lift"
      aria-labelledby="album-picker-title"
      onClose={onClose}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-start justify-between gap-4 p-5 pb-3 sm:p-6 sm:pb-3">
          <h2 id="album-picker-title" className="text-[28px] leading-none font-extrabold uppercase">
            {title}
          </h2>
          <button
            type="button"
            className="btn btn-ghost btn-icon -mt-2 -mr-2"
            onClick={() => ref.current?.close()}
            aria-label="Cerrar"
          >
            <X size={22} aria-hidden />
          </button>
        </div>

        {listing && (listing.folders.length > 0 || loved.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 px-5 sm:px-6">
            <label htmlFor="album-picker-folder" className="sr-only">
              Carpeta
            </label>
            <select
              id="album-picker-folder"
              className="field max-w-[320px]"
              value={folder}
              onChange={(e) => setFolder(e.target.value)}
            >
              <option value="all">Todas las fotos</option>
              {loved.length > 0 && <option value="loved">Las más queridas</option>}
              {listing.folders.length > 0 && <option value="none">Sin carpeta</option>}
              {listing.folders.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            {multiple && topFive.length > 0 && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setFolder("loved");
                  setChosen(topFive.map((p) => ({ id: p.id, thumbId: p.thumbId })));
                }}
              >
                <Sparkles size={16} aria-hidden />
                Elegir las {topFive.length} más queridas
              </button>
            )}
          </div>
        )}

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {error ? (
            <p role="alert" className="font-bold text-error">
              {error}
            </p>
          ) : !listing ? (
            <p className="flex items-center gap-2 text-fg-mute">
              <LoaderCircle size={18} className="animate-spin" aria-hidden />
              Cargando el álbum…
            </p>
          ) : visible.length === 0 ? (
            <p className="text-fg-mute">
              {listing.photos.length === 0
                ? "El álbum está vacío. Sube fotos en la página Álbum."
                : "No hay fotos aquí."}
            </p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {visible.map((p) => {
                const isChosen = chosen.some((c) => c.id === p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      className={`relative block aspect-square w-full overflow-hidden rounded-sm bg-bg ${
                        isChosen ? "outline-3 outline-offset-2 outline-primary" : ""
                      }`}
                      onClick={() => toggle({ id: p.id, thumbId: p.thumbId })}
                      aria-pressed={multiple ? isChosen : undefined}
                      aria-label={multiple ? (isChosen ? "Quitar esta foto" : "Elegir esta foto") : "Elegir esta foto"}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={imageUrl(p.thumbId)}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="size-full object-cover"
                      />
                      {isChosen && (
                        <span className="absolute top-1.5 right-1.5 grid size-7 place-items-center rounded-full bg-primary text-on-primary">
                          <Check size={16} strokeWidth={3} aria-hidden />
                        </span>
                      )}
                      {p.loves > 0 && (
                        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-bg/80 px-1.5 py-0.5 text-[12px] font-extrabold text-fg tabular">
                          <Heart size={11} aria-hidden className="fill-primary text-primary" />
                          {p.loves}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {multiple && (
          <div className="flex items-center justify-between gap-3 border-t border-slate p-4 sm:px-6">
            <p className="text-[15px] text-fg-mute">
              {chosen.length === 0
                ? "Toca las fotos que quieras nominar."
                : chosen.length === 1
                  ? "1 foto elegida"
                  : `${chosen.length} fotos elegidas`}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              disabled={chosen.length === 0}
              onClick={() => {
                onPick(chosen);
                ref.current?.close();
              }}
            >
              Añadir
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
