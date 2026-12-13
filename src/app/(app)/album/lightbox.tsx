"use client";

import {
  ChevronLeft,
  ChevronRight,
  Download,
  Folder,
  FolderInput,
  Maximize,
  Minimize,
  Pause,
  Play,
  Trash2,
  X,
} from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  useTransition,
} from "react";
import { toast } from "sonner";
import { deletePhoto, reactToPhoto, setPhotoFolder, togglePhotoPerson } from "@/app/actions/album";
import {
  type AlbumFolder,
  type AlbumPerson,
  type AlbumPhoto,
  imageUrl,
  PHOTO_REACTIONS,
  type PhotoReaction,
} from "@/lib/types";
import { FolderPicker } from "./folder-picker";

type Change = { kind: "react"; emoji: PhotoReaction | null } | { kind: "tag"; userId: string };

/** Cómo queda la foto tras reaccionar o marcar a alguien (antes de que conteste el servidor). */
function applyChange(photo: AlbumPhoto | null, change: Change): AlbumPhoto | null {
  if (!photo) return photo;
  if (change.kind === "tag") {
    const has = photo.people.includes(change.userId);
    return {
      ...photo,
      people: has ? photo.people.filter((id) => id !== change.userId) : [...photo.people, change.userId],
    };
  }
  const reactions = { ...photo.reactions };
  if (photo.mine) reactions[photo.mine] = Math.max(0, (reactions[photo.mine] ?? 1) - 1);
  if (change.emoji) reactions[change.emoji] = (reactions[change.emoji] ?? 0) + 1;
  return {
    ...photo,
    reactions,
    loves: photo.loves - (photo.mine ? 1 : 0) + (change.emoji ? 1 : 0),
    mine: change.emoji,
  };
}

const SLIDE_MS = 4000;

const dayFormat = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/**
 * Visor a pantalla completa: flechas, deslizar, reaccionar, marcar quién
 * sale, pase automático, cambiar de carpeta y borrar.
 */
export function Lightbox({
  photos,
  openId,
  onOpen,
  names,
  people,
  folders,
  me,
  isAdmin,
}: {
  photos: AlbumPhoto[];
  openId: string;
  onOpen: (id: string | null) => void;
  names: Map<string, string>;
  people: AlbumPerson[];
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
  const [, startReacting] = useTransition();
  const [playing, setPlaying] = useState(false);
  const [isFull, setIsFull] = useState(false);
  // En el iPhone no hay pantalla completa para fotos: el botón no sale.
  const [canFull] = useState(() => typeof document !== "undefined" && document.fullscreenEnabled);

  const index = photos.findIndex((p) => p.id === openId);
  const photo = index >= 0 ? photos[index] : null;
  const [view, apply] = useOptimistic(photo, applyChange);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  useEffect(() => {
    // La foto ya no está (se borró o cambió el filtro): se cierra el visor.
    if (!photo) onOpen(null);
  }, [photo, onOpen]);

  useEffect(() => {
    const onChange = () => setIsFull(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    };
  }, []);

  const count = photos.length;
  function go(delta: 1 | -1) {
    if (count < 2) return;
    onOpen(photos[(index + delta + count) % count].id);
  }

  // Pase automático: una foto cada 4 segundos, con la siguiente ya cargada.
  const advance = useEffectEvent(() => go(1));
  const nextFull = count > 1 && index >= 0 ? photos[(index + 1) % count].full : null;
  useEffect(() => {
    if (!playing || !nextFull) return;
    const img = new Image();
    img.src = nextFull;
    const id = window.setTimeout(() => advance(), SLIDE_MS);
    return () => window.clearTimeout(id);
  }, [playing, openId, nextFull]);

  if (!photo || !view) return null;

  const isEditing = editing?.id === photo.id;
  const canDelete = isAdmin || photo.uploaderId === me;
  const uploader = photo.uploaderId ? names.get(photo.uploaderId) : undefined;
  const folderName = photo.folderId
    ? folders.find((f) => f.id === photo.folderId)?.name
    : undefined;

  function react(emoji: PhotoReaction) {
    if (!view) return;
    const next = view.mine === emoji ? null : emoji;
    const id = view.id;
    startReacting(async () => {
      apply({ kind: "react", emoji: next });
      const result = await reactToPhoto(id, next);
      if (!result.ok) toast.error(result.error);
    });
  }

  function tag(userId: string) {
    if (!view) return;
    const id = view.id;
    startReacting(async () => {
      apply({ kind: "tag", userId });
      const result = await togglePhotoPerson(id, userId);
      if (!result.ok) toast.error(result.error);
    });
  }

  function toggleFull() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    else void ref.current?.requestFullscreen().catch(() => toast.error("Este navegador no deja ponerla a pantalla completa."));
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
        if (isEditing || e.target instanceof HTMLSelectElement) return;
        if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
        else if (e.key === " " && count > 1 && e.target === e.currentTarget) {
          e.preventDefault();
          setPlaying((on) => !on);
        }
      }}
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 p-3 sm:p-4">
          <p className="tabular text-[14px] font-bold tracking-[0.06em] text-fg-mute uppercase">
            {index + 1} / {count}
          </p>
          <div className="flex gap-2">
            {count > 1 && (
              <button
                type="button"
                className={`btn btn-sm ${playing ? "btn-primary" : "btn-outline"}`}
                onClick={() => setPlaying((on) => !on)}
                aria-pressed={playing}
              >
                {playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
                {playing ? "Parar" : "Pase"}
              </button>
            )}
            {canFull && (
              <button
                type="button"
                className="btn btn-outline btn-icon"
                onClick={toggleFull}
                aria-label={isFull ? "Salir de pantalla completa" : "Pantalla completa"}
                title={isFull ? "Salir de pantalla completa" : "Pantalla completa"}
              >
                {isFull ? <Minimize size={19} aria-hidden /> : <Maximize size={19} aria-hidden />}
              </button>
            )}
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
            setPlaying(false);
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
                onClick={() => {
                  setPlaying(false);
                  go(-1);
                }}
                aria-label="Foto anterior"
              >
                <ChevronLeft size={22} aria-hidden />
              </button>
              <button
                type="button"
                className="btn btn-outline btn-icon absolute right-3 hidden bg-surface/80 sm:inline-flex"
                onClick={() => {
                  setPlaying(false);
                  go(1);
                }}
                aria-label="Foto siguiente"
              >
                <ChevronRight size={22} aria-hidden />
              </button>
            </>
          )}
        </div>

        <div
          className={`max-h-[45dvh] overflow-y-auto border-t-2 border-primary bg-surface px-4 py-4 sm:px-6 ${
            isFull || playing ? "hidden" : ""
          }`}
        >
          <div className="flex flex-wrap gap-2" role="group" aria-label="Reaccionar a la foto">
            {PHOTO_REACTIONS.map((emoji) => {
              const n = view.reactions[emoji] ?? 0;
              const on = view.mine === emoji;
              return (
                <button
                  key={emoji}
                  type="button"
                  aria-pressed={on}
                  aria-label={`${emoji}${n ? `, ${n}` : ""}`}
                  onClick={() => react(emoji)}
                  className={`chip min-h-10 gap-1.5 px-3.5 text-[18px] transition-colors duration-150 ${
                    on ? "bg-primary text-on-primary" : "hover:bg-teal/40"
                  }`}
                >
                  <span aria-hidden>{emoji}</span>
                  {n > 0 && <span className="tabular text-[14px] font-extrabold">{n}</span>}
                </button>
              );
            })}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              Salen
            </span>
            {view.people.map((id) => (
              <button
                key={id}
                type="button"
                className="chip min-h-9 gap-1.5 px-3 text-[14px] hover:bg-teal/40"
                onClick={() => tag(id)}
                aria-label={`Quitar a ${names.get(id) ?? "esta persona"} de la foto`}
                title="Quitar"
              >
                {names.get(id) ?? "Alguien"}
                <X size={13} aria-hidden />
              </button>
            ))}
            {people.length > view.people.length && (
              <select
                className="field h-9 w-auto min-w-0 py-0 text-[14px]"
                value=""
                aria-label="Marcar quién sale en la foto"
                onChange={(e) => {
                  if (e.target.value) tag(e.target.value);
                }}
              >
                <option value="">{view.people.length ? "Añadir a alguien" : "Marcar quién sale"}</option>
                {people
                  .filter((p) => !view.people.includes(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.displayName}
                    </option>
                  ))}
              </select>
            )}
          </div>

          <p className="mt-3 text-[15px] text-fg-mute">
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
