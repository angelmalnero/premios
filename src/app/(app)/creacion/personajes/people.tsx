"use client";

import { LoaderCircle, Mic, Plus, Square, Trash2, Upload, Volume2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { MAX_CLONES, type VoiceClone } from "@/lib/characters";
import { joinSamples, MAX_SAMPLE_SECONDS, MIN_SAMPLE_SECONDS, readSample, sampleSeconds } from "@/lib/voice-clips";
import { useSpeaker } from "./use-speaker";

type Sample = { id: number; name: string; data: Float32Array };

const READ_ALOUD =
  "¡Buenas noches! Hoy es un día muy especial y no me lo quería perder por nada del mundo. ¿Os acordáis del verano pasado? Madre mía, qué risas. Yo llegué tarde, como siempre, pero traje la cena. Bueno, vamos a lo importante: aquí hay gente que se merece un premio, y otra que se merece un buen tirón de orejas. No voy a decir nombres… todavía. ¿Preparados? Pues respirad hondo, coged algo de beber y que empiece la fiesta.";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Voces de personas de verdad, creadas a partir de sus audios. */
export function People({ clones, ready }: { clones: VoiceClone[]; ready: boolean }) {
  const router = useRouter();
  const speaker = useSpeaker();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [samples, setSamples] = useState<Sample[]>([]);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const seq = useRef(0);
  const seconds = samples.reduce((n, s) => n + sampleSeconds(s.data), 0);

  // Al salir de la página, se suelta el micrófono.
  useEffect(
    () => () => {
      const r = recorder.current;
      if (!r) return;
      r.onstop = null;
      r.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => {
    if (recording === null) return;
    const timer = window.setTimeout(() => {
      if (recording + 1 >= MAX_SAMPLE_SECONDS) recorder.current?.stop();
      setRecording((s) => (s === null ? null : s + 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [recording]);

  async function add(files: { name: string; blob: Blob }[]) {
    setBusy("read");
    for (const file of files) {
      try {
        const data = await readSample(file.blob);
        seq.current += 1;
        const id = seq.current;
        setSamples((list) => [...list, { id, name: file.name, data }]);
      } catch (e) {
        toast.error(`${file.name}: ${e instanceof Error ? e.message : "no se pudo leer."}`);
      }
    }
    setBusy(null);
  }

  async function record() {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      toast.error("No se puede usar el micrófono. Dale permiso en el navegador.");
      return;
    }
    const chunks: Blob[] = [];
    const r = new MediaRecorder(stream);
    recorder.current = r;
    r.ondataavailable = (e) => chunks.push(e.data);
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      recorder.current = null;
      setRecording(null);
      void add([{ name: "Grabación", blob: new Blob(chunks, { type: r.mimeType }) }]);
    };
    r.start();
    setRecording(0);
  }

  async function create() {
    setBusy("create");
    try {
      const form = new FormData();
      form.append("name", name.trim());
      form.append("consent", consent ? "yes" : "no");
      form.append("sample", joinSamples(samples.map((s) => s.data)));
      const response = await fetch("/api/voices", { method: "POST", body: form });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "No se pudo crear la voz.");
      toast.success(`Voz de ${name.trim()} creada. Ya puedes ponérsela a un personaje.`);
      setName("");
      setSamples([]);
      setConsent(false);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear la voz.");
    } finally {
      setBusy(null);
    }
  }

  async function remove(clone: VoiceClone) {
    if (!window.confirm(`¿Borrar la voz de «${clone.name}»? Los personajes que la usen volverán a la voz del dispositivo.`)) return;
    setBusy(clone.id);
    try {
      const response = await fetch(`/api/voices/${clone.id}`, { method: "DELETE" });
      const body = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(body?.error ?? "No se pudo borrar.");
      toast.success("Voz borrada");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo borrar.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-16" aria-labelledby="people-title">
      <h2 id="people-title" className="text-[24px] font-extrabold text-fg">
        Voces de personas
      </h2>
      <p className="mt-1 max-w-[65ch] text-[16px] text-fg-mute">
        Con uno o dos minutos de audios de alguien se crea su voz, y el personaje dice con ella lo que tú escribas.
      </p>

      {!ready && (
        <p className="mt-5 max-w-[75ch] rounded-md bg-surface p-5 text-[15px] text-fg">
          Todavía no está activado. Hay que añadir en Vercel la variable ELEVENLABS_API_KEY con una clave de elevenlabs.io (plan Starter o superior) y volver a desplegar.
        </p>
      )}

      {clones.length > 0 && (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {clones.map((c) => {
            const saying = speaker.saying === c.id;
            return (
              <li key={c.id} className="flex items-center gap-2 rounded-md bg-surface p-4">
                <span className="min-w-0 flex-1 truncate text-[17px] font-extrabold text-fg">{c.name}</span>
                <button
                  type="button"
                  className="btn btn-outline btn-icon"
                  aria-label={saying ? "Callar" : `Escuchar la voz de ${c.name}`}
                  onClick={() =>
                    saying
                      ? speaker.stop()
                      : speaker.say(c.id, "¡Buenas noches! Bienvenidos a la gala.", { name: "", pitch: 1, rate: 1, sound: "words", clone: c.id })
                  }
                >
                  {saying ? <Square size={16} aria-hidden /> : <Volume2 size={18} aria-hidden />}
                </button>
                <button type="button" className="btn btn-danger btn-icon" aria-label={`Borrar la voz de ${c.name}`} disabled={busy !== null} onClick={() => remove(c)}>
                  {busy === c.id ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : <Trash2 size={17} aria-hidden />}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {ready && !open && clones.length < MAX_CLONES && (
        <button type="button" className="btn btn-secondary mt-5" onClick={() => setOpen(true)}>
          <Plus size={18} aria-hidden />
          Crear la voz de alguien
        </button>
      )}

      {ready && open && (
        <div className="mt-5 max-w-[820px] rounded-md bg-surface p-5">
          <label htmlFor="clone-name" className="label block">
            De quién es la voz
          </label>
          <input id="clone-name" className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />

          <p className="label mt-5">Sus audios</p>
          <p className="mt-1 text-[15px] text-fg-mute">
            Que se le oiga solo a esa persona, sin música ni ruido. Valen audios de WhatsApp, MP3, M4A o un vídeo suyo.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {recording === null ? (
              <button type="button" className="btn btn-outline" onClick={record} disabled={busy !== null}>
                <Mic size={18} aria-hidden />
                Grabar ahora
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => recorder.current?.stop()}>
                <Square size={16} aria-hidden />
                Parar ({clock(recording)})
              </button>
            )}
            <label className={`btn btn-outline has-[:focus-visible]:outline-3 ${busy || recording !== null ? "pointer-events-none opacity-50" : "cursor-pointer"}`}>
              {busy === "read" ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Upload size={18} aria-hidden />}
              {busy === "read" ? "Leyendo…" : "Subir audios"}
              <input
                type="file"
                multiple
                accept="audio/*,video/*,.ogg,.opus,.m4a"
                className="sr-only"
                disabled={busy !== null || recording !== null}
                onChange={(e) => {
                  void add([...(e.target.files ?? [])].map((f) => ({ name: f.name, blob: f })));
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          <details className="mt-3 text-[15px] text-fg" open={recording !== null}>
            <summary className="cursor-pointer font-bold">Un texto para leer al grabar</summary>
            <p className="mt-2 max-w-[65ch] leading-relaxed">{READ_ALOUD}</p>
          </details>

          {samples.length > 0 && (
            <>
              <ul className="mt-4 space-y-2">
                {samples.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-md bg-bg/60 py-1 pr-1 pl-4 text-[15px] text-fg">
                    <span className="min-w-0 flex-1 truncate">{s.name}</span>
                    <span className="tabular-nums text-fg-mute">{clock(sampleSeconds(s.data))}</span>
                    <button
                      type="button"
                      className="btn btn-danger btn-icon"
                      aria-label={`Quitar ${s.name}`}
                      onClick={() => setSamples((list) => list.filter((x) => x.id !== s.id))}
                    >
                      <Trash2 size={16} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[15px] text-fg-mute" aria-live="polite">
                Llevas {clock(seconds)}.{" "}
                {seconds < MIN_SAMPLE_SECONDS
                  ? `Hacen falta al menos ${MIN_SAMPLE_SECONDS} segundos.`
                  : seconds < 60
                    ? "Ya se puede, pero con un minuto o más se parecerá mejor."
                    : seconds > MAX_SAMPLE_SECONDS
                      ? "Se usarán los dos primeros minutos."
                      : "Perfecto."}
              </p>
            </>
          )}

          <label className="mt-5 flex min-h-11 cursor-pointer items-start gap-3 text-[15px] text-fg">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-(--color-primary)" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            Esta persona sabe que voy a crear su voz y a usarla en la gala, y me ha dado permiso.
          </label>
          <p className="mt-2 text-[14px] leading-snug text-fg-mute">
            Los audios se envían a ElevenLabs, que guarda la voz hasta que la borres aquí. Esta web no guarda los audios.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-primary"
              onClick={create}
              disabled={busy !== null || recording !== null || !name.trim() || !consent || seconds < MIN_SAMPLE_SECONDS}
            >
              {busy === "create" && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
              {busy === "create" ? "Creando la voz…" : "Crear voz"}
            </button>
            <button type="button" className="btn btn-outline" onClick={() => setOpen(false)} disabled={busy !== null || recording !== null}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
