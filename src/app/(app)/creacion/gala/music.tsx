"use client";

import { Music, Play, SlidersHorizontal, Trash2, Upload, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { setGalaSong } from "@/app/actions/admin";
import { deleteSong, finishSong, setSongOptions, setSoundMix } from "@/app/actions/music";
import { loadSong, songVolume } from "@/lib/music";
import { fanfare, setSfxVolume, unlockAudio } from "@/lib/sound";
import { ALBUM_BYTES, formatBytes, MAX_SONG_BYTES, MAX_SONGS, type SoundMix } from "@/lib/types";

export type EditorSong = {
  id: string;
  title: string;
  bytes: number;
  ready: boolean;
  parts: number;
  mime: string;
  volume: number;
  startAt: number;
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
  mix,
}: {
  songs: EditorSong[];
  usedBytes: number;
  songBytes: number;
  mix: SoundMix;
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
    <section className="mt-12 rounded-md bg-surface p-5 sm:p-8" aria-labelledby="music-title">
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
              {song.ready && <SongOptions song={song} />}
              {preview?.id === song.id && (
                // Suena como en la gala: con su volumen y desde su segundo.
                <audio
                  className="mt-3 w-full"
                  src={preview.url}
                  controls
                  autoPlay
                  onLoadedMetadata={(e) => {
                    const audio = e.currentTarget;
                    audio.volume = songVolume(song, mix);
                    if (song.startAt > 0 && song.startAt < audio.duration) audio.currentTime = song.startAt;
                  }}
                />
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

function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** Volumen propio de una canción y en qué segundo empieza (para saltarse la intro). */
function SongOptions({ song }: { song: EditorSong }) {
  const router = useRouter();
  const [volume, setVolume] = useState(song.volume);
  const [startAt, setStartAt] = useState(song.startAt);
  const [pending, startTransition] = useTransition();
  const changed = volume !== song.volume || startAt !== song.startAt;
  const id = useId();

  function save() {
    startTransition(async () => {
      const result = await setSongOptions(song.id, { volume, startAt });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success(`«${song.title}» ajustada`);
        router.refresh();
      }
    });
  }

  return (
    <div className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_150px_auto]">
      <div>
        <label htmlFor={`${id}-vol`} className="flex items-center justify-between text-[14px] font-bold text-fg">
          <span className="inline-flex items-center gap-1.5">
            <Volume2 size={15} aria-hidden className="text-primary" />
            Volumen de esta canción
          </span>
          <span className="tabular text-fg-mute">{volume} %</span>
        </label>
        <input
          id={`${id}-vol`}
          type="range"
          min={0}
          max={100}
          step={5}
          value={volume}
          onChange={(e) => setVolume(Number(e.target.value))}
          className="mt-1 w-full accent-(--color-primary)"
        />
      </div>
      <div>
        <label htmlFor={`${id}-start`} className="text-[14px] font-bold text-fg">
          Empieza en (segundos)
        </label>
        <input
          id={`${id}-start`}
          type="number"
          min={0}
          max={900}
          inputMode="numeric"
          className="field mt-1 h-10"
          value={startAt}
          onChange={(e) => setStartAt(Math.max(0, Math.min(900, Math.trunc(Number(e.target.value) || 0))))}
          aria-describedby={`${id}-start-hint`}
        />
        <span id={`${id}-start-hint`} className="sr-only">
          Empieza en el minuto {clock(startAt)}
        </span>
      </div>
      <button type="button" className="btn btn-outline btn-sm h-10" onClick={save} disabled={!changed || pending}>
        {pending ? "Guardando…" : "Guardar"}
      </button>
    </div>
  );
}

/** Volumen general de la música, de los efectos y el fundido entre canciones. */
export function SoundPanel({ mix, songs }: { mix: SoundMix; songs: EditorSong[] }) {
  const router = useRouter();
  const [music, setMusic] = useState(mix.music);
  const [sfx, setSfx] = useState(mix.sfx);
  const [fade, setFade] = useState(mix.fade);
  const [pending, startTransition] = useTransition();
  const changed = music !== mix.music || sfx !== mix.sfx || fade !== mix.fade;

  function save() {
    startTransition(async () => {
      const result = await setSoundMix({ music, sfx, fade });
      if (!result.ok) toast.error(result.error);
      else {
        toast.success("Volumen guardado");
        router.refresh();
      }
    });
  }

  function tryEffects() {
    unlockAudio();
    setSfxVolume(sfx / 100);
    fanfare();
  }

  const sliders = [
    {
      id: "mix-music",
      label: "Música",
      hint: songs.length ? "Todas las canciones de la gala. Cada una tiene además su propio volumen abajo." : "Para las canciones que subas abajo.",
      value: music,
      set: setMusic,
      max: 100,
      step: 5,
      show: `${music} %`,
    },
    {
      id: "mix-sfx",
      label: "Efectos",
      hint: "Redoble, fanfarria, tic-tac del quiz y latidos.",
      value: sfx,
      set: setSfx,
      max: 100,
      step: 5,
      show: `${sfx} %`,
    },
    {
      id: "mix-fade",
      label: "Fundido entre canciones",
      hint: "Lo que tarda una canción en entrar mientras la otra se apaga.",
      value: fade,
      set: setFade,
      max: 6000,
      step: 250,
      show: fade === 0 ? "Corte seco" : `${(fade / 1000).toLocaleString("es-ES")} s`,
    },
  ];

  return (
    <section className="mt-10 rounded-md border-2 border-primary bg-surface-deep p-5 sm:p-8" aria-labelledby="mix-title">
      <h2 id="mix-title" className="flex items-center gap-2 text-[24px] leading-none font-extrabold uppercase">
        <SlidersHorizontal size={22} aria-hidden className="text-primary" />
        Volumen
      </h2>
      <p className="mt-3 max-w-[62ch] text-[16px] text-fg-mute">
        Cómo suena la pantalla grande. Los cambios se aplican al abrir la presentación.
      </p>
      <div className="mt-6 max-w-[760px] space-y-6">
        {sliders.map((x) => (
          <div key={x.id}>
            <label htmlFor={x.id} className="flex items-center justify-between text-[16px] font-bold text-fg">
              {x.label}
              <span className="font-serif text-[22px] font-normal text-primary tabular">{x.show}</span>
            </label>
            <input
              id={x.id}
              type="range"
              min={0}
              max={x.max}
              step={x.step}
              value={x.value}
              onChange={(e) => x.set(Number(e.target.value))}
              className="mt-1 w-full accent-(--color-primary)"
              aria-describedby={`${x.id}-hint`}
            />
            <p id={`${x.id}-hint`} className="text-[14px] text-fg-mute">
              {x.hint}
            </p>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <button type="button" className="btn btn-primary" onClick={save} disabled={!changed || pending}>
          {pending ? "Guardando…" : "Guardar volumen"}
        </button>
        <button type="button" className="btn btn-outline" onClick={tryEffects}>
          <Play size={16} aria-hidden />
          Probar efectos
        </button>
      </div>
    </section>
  );
}
