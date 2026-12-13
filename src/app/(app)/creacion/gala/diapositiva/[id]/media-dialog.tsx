"use client";

// Vídeos y GIF para las diapositivas libres: subirlos (a trozos, como la
// música) y elegir uno de los que ya hay.
import { Film, ImagePlay, LoaderCircle, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { deleteSong, finishSong } from "@/app/actions/music";
import type { MediaRef } from "@/lib/design";
import { loadSong } from "@/lib/music";
import { CLIP_TYPES, formatBytes, MAX_CLIP_BYTES } from "@/lib/types";

export type Clip = { id: string; title: string; mime: string; parts: number; bytes: number };

/** Ancho entre alto de un vídeo o GIF. */
function measure(url: string, gif: boolean) {
  return new Promise<number>((resolve) => {
    if (gif) {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth / Math.max(1, img.naturalHeight));
      img.onerror = () => resolve(16 / 9);
      img.src = url;
      return;
    }
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve(video.videoWidth / Math.max(1, video.videoHeight) || 16 / 9);
    video.onerror = () => resolve(16 / 9);
    video.src = url;
  });
}

function mimeOf(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext === "gif" ? "image/gif" : ext === "webm" ? "video/webm" : ext === "mp4" ? "video/mp4" : "";
}

export function MediaDialog({
  clips: initialClips,
  onPick,
  onClose,
}: {
  clips: Clip[];
  onPick: (media: MediaRef, ratio: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [clips, setClips] = useState(initialClips);
  const [progress, setProgress] = useState<number | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  async function upload(file: File | undefined) {
    if (!file) return;
    setError(null);
    const mime = mimeOf(file);
    if (!(CLIP_TYPES as readonly string[]).includes(mime)) {
      setError("Formato no admitido. Usa MP4, WEBM o GIF.");
      return;
    }
    if (file.size > MAX_CLIP_BYTES) {
      setError(`Pesa ${formatBytes(file.size)} y el máximo es ${formatBytes(MAX_CLIP_BYTES)}. Usa uno más corto.`);
      return;
    }
    const title = file.name.replace(/\.[^.]+$/, "").slice(0, 80) || "Vídeo";
    setProgress(0);
    let clipId: string | null = null;
    try {
      const start = await fetch("/api/songs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, mime, bytes: file.size, kind: "clip" }),
      });
      const info = (await start.json().catch(() => ({}))) as {
        id?: string;
        parts?: number;
        partBytes?: number;
        error?: string;
      };
      if (!start.ok || !info.id || !info.parts || !info.partBytes) {
        throw new Error(info.error ?? "No se pudo empezar a subir.");
      }
      clipId = info.id;
      for (let i = 0; i < info.parts; i++) {
        const chunk = file.slice(i * info.partBytes, (i + 1) * info.partBytes);
        const response = await fetch(`/api/songs/${info.id}/${i}`, { method: "PUT", body: chunk });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? "Se cortó la subida. Vuelve a intentarlo.");
        }
        setProgress((i + 1) / info.parts);
      }
      const result = await finishSong(info.id);
      if (!result.ok) throw new Error(result.error);
      const clip = { id: info.id, title, mime, parts: info.parts, bytes: file.size };
      setClips((list) => [...list, clip]);
      const local = URL.createObjectURL(file);
      const ratio = await measure(local, mime === "image/gif");
      URL.revokeObjectURL(local);
      onPick({ id: clip.id, mime, parts: clip.parts }, ratio);
    } catch (e) {
      if (clipId) await deleteSong(clipId).catch(() => {});
      setError(e instanceof Error ? e.message : "No se pudo subir.");
      setProgress(null);
    }
  }

  async function pick(clip: Clip) {
    setOpening(clip.id);
    try {
      const url = await loadSong({ id: clip.id, title: clip.title, mime: clip.mime, parts: clip.parts });
      const ratio = await measure(url, clip.mime === "image/gif");
      onPick({ id: clip.id, mime: clip.mime, parts: clip.parts }, ratio);
    } catch {
      setError("No se pudo cargar. Vuelve a intentarlo.");
      setOpening(null);
    }
  }

  async function remove(clip: Clip) {
    if (!window.confirm(`¿Borrar «${clip.title}»? Deja libre su espacio.`)) return;
    const result = await deleteSong(clip.id);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setClips((list) => list.filter((c) => c.id !== clip.id));
    toast.success("Borrado");
  }

  const busy = progress !== null;

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      className="m-auto w-[min(520px,92vw)] rounded-md border border-slate bg-surface p-6 text-fg backdrop:bg-black/70"
    >
      <h2 className="text-[22px] leading-none font-extrabold uppercase">Vídeo o GIF</h2>
      <p className="mt-2 text-[14px] text-fg-mute">
        MP4, WEBM o GIF de hasta {formatBytes(MAX_CLIP_BYTES)}. Ocupan del mismo espacio que el álbum y la música.
      </p>

      <label className={`btn btn-secondary mt-4 w-full cursor-pointer ${busy ? "pointer-events-none opacity-70" : ""}`}>
        {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Upload size={18} aria-hidden />}
        {busy ? `Subiendo… ${Math.round((progress ?? 0) * 100)} %` : "Subir del ordenador"}
        <input
          type="file"
          accept="video/mp4,video/webm,image/gif"
          className="sr-only"
          disabled={busy}
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </label>

      {clips.length > 0 && (
        <>
          <p className="mt-5 text-[12px] font-extrabold tracking-[0.08em] text-fg-mute uppercase">Ya subidos</p>
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
            {clips.map((clip) => (
              <li key={clip.id} className="flex items-center gap-2">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-center gap-2 rounded-sm px-2 py-2 text-left text-[14px] hover:bg-slate disabled:opacity-60"
                  onClick={() => void pick(clip)}
                  disabled={busy || opening !== null}
                >
                  {opening === clip.id ? (
                    <LoaderCircle size={16} className="shrink-0 animate-spin" aria-hidden />
                  ) : clip.mime === "image/gif" ? (
                    <ImagePlay size={16} className="shrink-0" aria-hidden />
                  ) : (
                    <Film size={16} className="shrink-0" aria-hidden />
                  )}
                  <span className="truncate">{clip.title}</span>
                  <span className="ml-auto shrink-0 text-[12px] text-fg-mute">{formatBytes(clip.bytes)}</span>
                </button>
                <button
                  type="button"
                  className="grid size-8 shrink-0 place-items-center rounded-sm text-error hover:bg-slate"
                  aria-label={`Borrar ${clip.title}`}
                  title="Borrar"
                  onClick={() => void remove(clip)}
                  disabled={busy}
                >
                  <Trash2 size={15} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {error && (
        <p role="alert" className="mt-3 text-[14px] font-bold text-error">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
          Cancelar
        </button>
      </div>
    </dialog>
  );
}
