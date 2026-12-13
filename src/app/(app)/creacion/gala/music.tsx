"use client";

import { Music, Play, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { setGalaSong } from "@/app/actions/admin";
import { deleteSong, finishSong } from "@/app/actions/music";
import { loadSong } from "@/lib/music";
import { ALBUM_BYTES, formatBytes, MAX_SONG_BYTES, MAX_SONGS } from "@/lib/types";

export type EditorSong = {
  id: string;
  title: string;
  bytes: number;
  ready: boolean;
  parts: number;
  mime: string;
};

export type SongTarget = { type: "lobby" | "credits" } | { type: "category" | "slide"; id: string };

const BY_EXTENSION: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  webm: "audio/webm",
  wav: "audio/wav",
};

/** Tipo del archivo; si el navegador no lo sabe, por la extensión. */
function mimeOf(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION[ext] ?? "";
}

function titleOf(file: File) {
  const base = file.name.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
  return base.slice(0, 80) || "Canción";
}

/** Lista de canciones: subir, escuchar y borrar. */
export function MusicLibrary({
  songs,
  usedBytes,
  songBytes,
}: {
  songs: EditorSong[];
  usedBytes: number;
  songBytes: number;
}) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ title: string; done: number } | null>(null);
  const [preview, setPreview] = useState<{ id: string; url: string } | null>(null);
  const [pending, startTransition] = useTransition();

  async function upload(file: File) {
    if (file.size > MAX_SONG_BYTES) {
      toast.error(
        `«${file.name}» pesa ${formatBytes(file.size)} y el máximo es ${formatBytes(MAX_SONG_BYTES)}. Usa un MP3 más corto.`,
      );
      return;
    }
    const title = titleOf(file);
    setProgress({ title, done: 0 });
    let songId: string | null = null;
    try {
      const start = await fetch("/api/songs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, mime: mimeOf(file), bytes: file.size }),
      });
      const info = (await start.json().catch(() => ({}))) as {
        id?: string;
        parts?: number;
        partBytes?: number;
        error?: string;
      };
      if (!start.ok || !info.id || !info.parts || !info.partBytes) {
        throw new Error(info.error ?? "No se pudo empezar a subir la canción.");
      }
      songId = info.id;
      for (let i = 0; i < info.parts; i++) {
        const chunk = file.slice(i * info.partBytes, (i + 1) * info.partBytes);
        const response = await fetch(`/api/songs/${info.id}/${i}`, { method: "PUT", body: chunk });
        if (!response.ok) {
          const body = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(body.error ?? "Se cortó la subida. Vuelve a intentarlo.");
        }
        setProgress({ title, done: (i + 1) / info.parts });
      }
      const result = await finishSong(info.id);
      if (!result.ok) throw new Error(result.error);
      toast.success(`«${title}» subida`);
    } catch (error) {
      if (songId) await deleteSong(songId).catch(() => {});
      toast.error(error instanceof Error ? error.message : "No se pudo subir la canción.");
    } finally {
      setProgress(null);
      router.refresh();
    }
  }

  async function onFiles(files: FileList | null) {
    for (const file of Array.from(files ?? [])) await upload(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  function listen(song: EditorSong) {
    if (preview?.id === song.id) {
      setPreview(null);
      return;
    }
    loadSong({ id: song.id, title: song.title, parts: song.parts, mime: song.mime })
      .then((url) => setPreview({ id: song.id, url }))
      .catch(() => toast.error("No se pudo cargar la canción."));
  }

  function remove(song: EditorSong) {
    if (!window.confirm(`¿Borrar «${song.title}»? Dejará de sonar donde estuviera puesta.`)) return;
    startTransition(async () => {
      const result = await deleteSong(song.id);
      if (result.ok) {
        toast.success("Canción borrada");
        if (preview?.id === song.id) setPreview(null);
        router.refresh();
      } else toast.error(result.error);
    });
  }

  const full = songs.length >= MAX_SONGS;

  return (
    <section className="mt-10 rounded-md bg-surface p-5 sm:p-6" aria-labelledby="music-title">
      <h2 id="music-title" className="flex items-center gap-2 text-[24px] leading-none font-extrabold uppercase">
        <Music size={22} aria-hidden className="text-primary" />
        Música
      </h2>
      <p className="mt-3 max-w-[62ch] text-[16px] leading-snug text-fg-mute">
        Sube canciones y elige abajo cuál suena en la sala de espera, al destapar cada ganador y
        en los créditos. Solo suenan en la pantalla grande. Ocupan del mismo espacio que las
        fotos del álbum: ahora la música ocupa {formatBytes(songBytes)} y en total van{" "}
        {formatBytes(usedBytes)} de {formatBytes(ALBUM_BYTES)}.
      </p>

      {songs.length > 0 && (
        <ul className="mt-5 divide-y divide-slate">
          {songs.map((song) => (
            <li key={song.id} className="py-3">
              <div className="flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[17px] font-bold text-fg">{song.title}</p>
                  <p className="text-[14px] text-fg-mute">
                    {song.ready ? formatBytes(song.bytes) : "Subida a medias: bórrala y vuelve a subirla"}
                  </p>
                </div>
                {song.ready && (
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => listen(song)}
                    aria-pressed={preview?.id === song.id}
                  >
                    <Play size={16} aria-hidden />
                    {preview?.id === song.id ? "Cerrar" : "Escuchar"}
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-outline btn-icon text-error"
                  onClick={() => remove(song)}
                  disabled={pending || progress !== null}
                  aria-label={`Borrar «${song.title}»`}
                  title="Borrar"
                >
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>
              {preview?.id === song.id && (
                <audio className="mt-3 w-full" src={preview.url} controls autoPlay />
              )}
            </li>
          ))}
        </ul>
      )}

      {progress ? (
        <div className="mt-5" role="status">
          <p className="text-[15px] text-fg">
            Subiendo «{progress.title}»… {Math.round(progress.done * 100)} %
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate">
            <div
              className="h-full origin-left rounded-full bg-primary transition-transform duration-300"
              style={{ transform: `scaleX(${progress.done})` }}
            />
          </div>
        </div>
      ) : (
        <div className="mt-5">
          <label
            htmlFor={inputId}
            className={`btn btn-secondary ${full ? "pointer-events-none opacity-50" : "cursor-pointer"}`}
          >
            <Upload size={18} aria-hidden />
            Subir canciones
          </label>
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/aac,audio/ogg,audio/webm,audio/wav,.mp3,.m4a,.aac,.ogg,.wav"
            multiple
            className="sr-only"
            disabled={full}
            onChange={(e) => void onFiles(e.target.files)}
          />
          <p className="mt-2 text-[14px] text-fg-mute">
            {full
              ? `Ya hay ${MAX_SONGS} canciones, el máximo.`
              : `MP3, M4A, OGG o WAV de hasta ${formatBytes(MAX_SONG_BYTES)} cada una (un MP3 de 4 minutos pesa unos 4 MB).`}
          </p>
        </div>
      )}
    </section>
  );
}

/** Selector de qué canción suena en un momento de la gala. */
export function SongSelect({
  target,
  value,
  songs,
  label,
}: {
  target: SongTarget;
  value: string | null;
  songs: EditorSong[];
  label: string;
}) {
  const id = useId();
  const [current, setCurrent] = useState(value ?? "");
  const [pending, startTransition] = useTransition();
  const ready = songs.filter((s) => s.ready);
  if (ready.length === 0) return null;

  function change(next: string) {
    const before = current;
    setCurrent(next);
    startTransition(async () => {
      const result = await setGalaSong(target, next || null);
      if (!result.ok) {
        setCurrent(before);
        toast.error(result.error);
      }
    });
  }

  return (
    <div className="mt-2 flex items-center gap-2">
      <Music size={15} aria-hidden className="shrink-0 text-primary" />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        className="field h-9 min-w-0 flex-1 py-0 text-[14px]"
        value={ready.some((s) => s.id === current) ? current : ""}
        onChange={(e) => change(e.target.value)}
        disabled={pending}
        title={label}
      >
        <option value="">{label}: sin música</option>
        {ready.map((s) => (
          <option key={s.id} value={s.id}>
            {label}: {s.title}
          </option>
        ))}
      </select>
    </div>
  );
}
