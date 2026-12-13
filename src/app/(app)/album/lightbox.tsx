"use client";

import { ChevronLeft, ChevronRight, Download, Folder, FolderInput, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { deletePhoto, setPhotoFolder } from "@/app/actions/album";
import { type AlbumFolder, type AlbumPhoto, imageUrl } from "@/lib/types";
import { FolderPicker } from "./folder-picker";

const dayFormat = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** Visor a pantalla completa: flechas, deslizar, cambiar de carpeta y borrar. */
export function Lightbox({
  photos,
  openId,
  onOpen,
  names,
  folders,
  me,
  isAdmin,
}: {
  photos: AlbumPhoto[];
  openId: string;
  onOpen: (id: string | null) => void;
  names: Map<string, string>;
  folders: AlbumFolder[];
  me: string;
  isAdmin: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const touchX = useRef<number | null>(null);
  const [editing, setEditing] = useState<{ id: string; folderId: string | null } | null>(
    null,
  );
  const [pending, startTransition] = useTransition();

  const index = photos.findIndex((p) => p.id === openId);
  const photo = index >= 0 ? photos[index] : null;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    // La foto ya no está (se borró o cambió el filtro): se cierra el visor.
    if (!photo) onOpen(null);
  }, [photo, onOpen]);

  if (!photo) return null;

  const count = photos.length;
  const isEditing = editing?.id === photo.id;
  const canDelete = isAdmin || photo.uploaderId === me;
  const uploader = photo.uploaderId ? names.get(photo.uploaderId) : undefined;
  const folderName = photo.folderId
    ? folders.find((f) => f.id === photo.folderId)?.name
    : undefined;

  function go(delta: 1 | -1) {
    if (count < 2) return;
    onOpen(photos[(index + delta + count) % count].id);
  }

  function remove() {
    if (!photo || !window.confirm("¿Borrar esta foto del álbum? No se puede deshacer.")) return;
    const neighbour = photos[index + 1]?.id ?? photos[index - 1]?.id ?? null;
    startTransition(async () => {
      const result = await deletePhoto(photo.id);
      if (result.ok) {
        toast.success("Foto borrada");
        onOpen(neighbour);
      } else {
        toast.error(result.error);
      }
    });
  }

  function saveFolder() {
    if (!photo || !editing) return;
    const folderId = editing.folderId;
    startTransition(async () => {
      const result = await setPhotoFolder(photo.id, folderId);
      if (result.ok) {
        const name = folders.find((f) => f.id === folderId)?.name;
        toast.success(
          name
            ? `Foto movida a «${name}»`
            : folderId
              ? "Foto cambiada de carpeta"
              : "Foto sacada de la carpeta",
        );
        setEditing(null);
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <dialog
      ref={ref}
      className="lightbox m-0 h-dvh max-h-none w-screen max-w-none bg-bg/95 p-0 text-fg"
      aria-label="Foto del álbum"
      onClose={() => onOpen(null)}
      onKeyDown={(e) => {
        if (isEditing) return;
        if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 p-3 sm:p-4">
          <p className="tabular text-[14px] font-bold tracking-[0.06em] text-fg-mute uppercase">
            {index + 1} / {count}
          </p>
          <div className="flex gap-2">
            <a
              href={photo.full}
              download={`foto-${photo.takenAt.slice(0, 10)}`}
              className="btn btn-outline btn-icon"
              aria-label="Descargar foto"
              title="Descargar"
            >
              <Download size={19} aria-hidden />
            </a>
            {canDelete && (
              <button
                type="button"
                className="btn btn-outline btn-icon text-error"
                onClick={remove}
                disabled={pending}
                aria-label="Borrar foto"
                title="Borrar"
              >
                <Trash2 size={19} aria-hidden />
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline btn-icon"
              onClick={() => ref.current?.close()}
              aria-label="Cerrar"
              title="Cerrar"
            >
              <X size={21} aria-hidden />
            </button>
          </div>
        </div>

        <div
          className="relative flex min-h-0 flex-1 items-center justify-center px-2 sm:px-20"
          onTouchStart={(e) => {
            touchX.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const start = touchX.current;
            const end = e.changedTouches[0]?.clientX;
            touchX.current = null;
            if (start === null || end === undefined || Math.abs(end - start) < 50) return;
            go(end < start ? 1 : -1);
          }}
        >
          {/* La miniatura hace de fondo mientras carga la grande. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={photo.id}
            src={photo.full}
            alt=""
            className="max-h-full max-w-full rounded-md bg-surface bg-cover object-contain"
            style={{
              aspectRatio: `${photo.width} / ${photo.height}`,
              backgroundImage: `url(${imageUrl(photo.thumbId)})`,
            }}
          />
          {count > 1 && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-icon absolute left-3 hidden bg-surface/80 sm:inline-flex"
                onClick={() => go(-1)}
                aria-label="Foto anterior"
              >
                <ChevronLeft size={22} aria-hidden />
              </button>
              <button
                type="button"
                className="btn btn-outline btn-icon absolute right-3 hidden bg-surface/80 sm:inline-flex"
                onClick={() => go(1)}
                aria-label="Foto siguiente"
              >
                <ChevronRight size={22} aria-hidden />
              </button>
            </>
          )}
        </div>

        <div className="border-t-2 border-primary bg-surface px-4 py-4 sm:px-6">
          <p className="text-[15px] text-fg-mute">
            {uploader ? (
              <>
                Subida por <b className="text-fg">{uploader}</b>.{" "}
              </>
            ) : null}
            Hecha el {dayFormat.format(new Date(photo.takenAt))}.
          </p>

          {isEditing ? (
            <div className="mt-3">
              <p className="label mb-2">¿En qué carpeta va?</p>
              <div className="max-h-[34vh] overflow-y-auto">
                <FolderPicker
                  folders={folders}
                  value={editing.folderId}
                  onChange={(folderId) => setEditing({ id: photo.id, folderId })}
                />
              </div>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={saveFolder}
                  disabled={pending}
                >
                  {pending ? "Guardando…" : "Guardar"}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEditing(null)}
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="chip">
                <Folder size={15} aria-hidden />
                {folderName ?? "Sin carpeta"}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setEditing({ id: photo.id, folderId: photo.folderId })}
              >
                <FolderInput size={16} aria-hidden />
                Cambiar de carpeta
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
