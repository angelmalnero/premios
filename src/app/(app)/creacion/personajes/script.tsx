"use client";

import { ChevronDown, LoaderCircle, Plus, Square, Trash2, Volume2, WandSparkles } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { clearScript, fillScript, saveLines, setMascot } from "@/app/actions/characters";
import { CharacterView } from "@/components/character/character-view";
import { type CastLine, type Character, MAX_LINE_LENGTH, MAX_LINES, PLACEHOLDERS } from "@/lib/characters";
import { useSpeaker } from "./use-speaker";

export type ScriptSlide = {
  key: string;
  label: string;
  /** Tiene un segundo momento: el ganador o la respuesta. */
  reveal: boolean;
  quiz: boolean;
  /** Es un premio: puede tener su personaje. */
  award: boolean;
};

type LineDraft = Omit<CastLine, "galaKey"> & { uid: number };

/** Para escuchar una frase antes de la gala: los huecos, con algo de relleno. */
function sampleText(text: string) {
  const values: Record<string, string> = {
    "{premio}": "el premio",
    "{nominados}": "los nominados",
    "{ganador}": "quien gane",
    "{votos}": "unos cuantos",
    "{evento}": "la gala",
  };
  return text.replace(/\{[a-z]+\}/g, (key) => values[key] ?? key);
}

export function Script({
  characters,
  lines,
  mascots,
  slides,
}: {
  characters: Character[];
  lines: CastLine[];
  mascots: Record<string, string>;
  slides: ScriptSlide[];
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const byKey = new Map<string, CastLine[]>();
  for (const l of lines) byKey.set(l.galaKey, [...(byKey.get(l.galaKey) ?? []), l]);

  function fill() {
    startTransition(async () => {
      const result = await fillScript(
        characters.map((c) => c.id),
        slides.map((s) => s.key),
      );
      if (!result.ok) toast.error(result.error);
      else toast.success(result.added ? `Frases puestas en ${result.added} diapositivas. Cámbialas a tu gusto.` : "Todas las diapositivas ya tenían frases.");
    });
  }

  const awards = Object.keys(mascots).length;
  function clear() {
    const what = [
      ...(lines.length ? [lines.length === 1 ? "1 frase" : `${lines.length} frases`] : []),
      ...(awards ? [awards === 1 ? "el personaje de 1 premio" : `los personajes de ${awards} premios`] : []),
    ].join(" y ");
    if (!window.confirm(`¿Quitar a los personajes de toda la gala? Se borran ${what}. Los personajes que has creado se quedan. No se puede deshacer.`)) return;
    startTransition(async () => {
      const result = await clearScript();
      if (result.ok) {
        setOpen(null);
        toast.success("Los personajes ya no salen en la gala");
      } else toast.error(result.error);
    });
  }

  return (
    <section aria-labelledby="guion-personajes" className="mt-20">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-[62ch]">
          <h2 id="guion-personajes" className="text-[24px] leading-none font-extrabold uppercase">
            Lo que dicen en la gala
          </h2>
          <p className="mt-3 text-[16px] text-fg-mute">
            Abre una diapositiva y escribe. En la pantalla grande lo dicen en voz alta y la música baja sola; en los móviles sale el bocadillo sin sonido. Con la tecla P lo repiten.
          </p>
        </div>
        {characters.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn btn-secondary" onClick={fill} disabled={pending}>
              {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <WandSparkles size={18} aria-hidden />}
              Rellenar con frases de ejemplo
            </button>
            <Link href="/presentacion?pantalla=1" className="btn btn-outline">
              Verlo en la gala
            </Link>
            {(lines.length > 0 || awards > 0) && (
              <button type="button" className="btn btn-danger" onClick={clear} disabled={pending}>
                <Trash2 size={18} aria-hidden />
                Borrar todas las participaciones
              </button>
            )}
          </div>
        )}
      </div>

      {characters.length === 0 ? (
        <p className="mt-6 rounded-md bg-surface px-5 py-6 text-[16px] text-fg-mute">
          Guarda primero un personaje y aquí podrás escribir lo que dice en cada diapositiva.
        </p>
      ) : (
        <ol className="mt-6 space-y-2">
          {slides.map((s) => {
            const saved = byKey.get(s.key) ?? [];
            return (
              <li key={s.key} className="overflow-hidden rounded-md bg-surface">
                <div className="flex flex-wrap items-center gap-x-4 pr-3">
                  <button
                    type="button"
                    aria-expanded={open === s.key}
                    onClick={() => setOpen(open === s.key ? null : s.key)}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left sm:px-5"
                  >
                    <ChevronDown size={18} className={`shrink-0 text-primary transition-transform duration-150 ${open === s.key ? "" : "-rotate-90"}`} aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-[16px] font-bold text-fg">{s.label}</span>
                      <span className="block truncate text-[14px] text-fg-mute">
                        {saved.length === 0
                          ? "Nadie dice nada"
                          : `${characters.find((c) => c.id === saved[0].characterId)?.name ?? ""}: ${saved[0].text}${saved.length > 1 ? ` (y ${saved.length - 1} más)` : ""}`}
                      </span>
                    </span>
                  </button>
                  {s.award && <MascotPicker slide={s} characters={characters} value={mascots[s.key] ?? null} />}
                </div>
                {open === s.key && (
                  <Lines
                    // Si cambia lo guardado (por ejemplo, al rellenar), se empieza de nuevo.
                    key={JSON.stringify(saved)}
                    slide={s}
                    characters={characters}
                    saved={saved}
                    preferred={mascots[s.key] ?? mascots[s.key.replace(/^(vote|nom|res):/, "cat:")] ?? characters[0].id}
                  />
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

function MascotPicker({ slide, characters, value }: { slide: ScriptSlide; characters: Character[]; value: string | null }) {
  const [pending, startTransition] = useTransition();
  const chosen = characters.find((c) => c.id === value);
  return (
    <label className="flex w-full items-center gap-2 px-4 pb-3 text-[14px] text-fg-mute sm:w-auto sm:p-0 sm:py-2">
      {chosen && <CharacterView look={chosen.look} className="puppet-still h-11 w-auto shrink-0" />}
      <span className="shrink-0">Su personaje</span>
      <select
        className="field w-auto min-w-0 flex-1 sm:w-48"
        value={value ?? ""}
        disabled={pending}
        aria-label={`Personaje de ${slide.label}`}
        onChange={(e) => {
          const next = e.target.value || null;
          startTransition(async () => {
            const result = await setMascot(slide.key, next);
            if (result.ok) toast.success(next ? "Personaje puesto. Saldrá también al compartir el premio." : "Personaje quitado");
            else toast.error(result.error);
          });
        }}
      >
        <option value="">Ninguno</option>
        {characters.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function Lines({
  slide,
  characters,
  saved,
  preferred,
}: {
  slide: ScriptSlide;
  characters: Character[];
  saved: CastLine[];
  preferred: string;
}) {
  const [lines, setLines] = useState<LineDraft[]>(() =>
    saved.map((l, uid) => ({ uid, characterId: l.characterId, moment: l.moment, text: l.text, size: l.size })),
  );
  const [next, setNext] = useState(saved.length);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  const speaker = useSpeaker();
  const winnerIsKnown = slide.key.startsWith("res:");

  function update(uid: number, patch: Partial<LineDraft>) {
    setDirty(true);
    setLines((list) => list.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  }
  function add(moment: 0 | 1) {
    setDirty(true);
    setLines((list) => [
      ...list,
      { uid: next, characterId: list.findLast((l) => l.moment === moment)?.characterId ?? preferred, moment, text: "", size: "corner" },
    ]);
    setNext(next + 1);
  }
  function save() {
    startTransition(async () => {
      const result = await saveLines(
        slide.key,
        [...lines].sort((a, b) => a.moment - b.moment).map(({ characterId, moment, text, size }) => ({ characterId, moment, text, size })),
      );
      if (result.ok) {
        setDirty(false);
        toast.success("Frases guardadas");
      } else toast.error(result.error);
    });
  }

  const moments: { moment: 0 | 1; title: string }[] = slide.reveal
    ? [
        { moment: 0, title: "Al empezar" },
        { moment: 1, title: slide.quiz ? "Al salir la respuesta" : "Cuando sale el ganador" },
      ]
    : [{ moment: 0, title: "" }];

  return (
    <div className="border-t border-slate px-4 py-5 sm:px-5">
      <div className="space-y-7">
        {moments.map(({ moment, title }) => {
          const here = lines.filter((l) => l.moment === moment);
          return (
            <div key={moment}>
              {title && <h3 className="mb-3 text-[16px] font-extrabold text-primary">{title}</h3>}
              <ul className="space-y-4">
                {here.map((l) => {
                  const who = characters.find((c) => c.id === l.characterId) ?? characters[0];
                  const id = `line-${slide.key}-${l.uid}`;
                  const speaking = speaker.saying === id;
                  return (
                    <li key={l.uid} className="flex gap-3">
                      <CharacterView look={who.look} mouth={speaking ? speaker.mouth : 0} talking={speaking} className="hidden h-28 w-auto shrink-0 sm:block" />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap gap-2">
                          <select
                            className="field w-auto min-w-0 flex-1 sm:max-w-56"
                            aria-label="Quién lo dice"
                            value={l.characterId}
                            onChange={(e) => update(l.uid, { characterId: e.target.value })}
                          >
                            {characters.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <select
                            className="field w-auto min-w-0 flex-1 sm:max-w-52"
                            aria-label="Cómo sale"
                            value={l.size}
                            onChange={(e) => update(l.uid, { size: e.target.value as LineDraft["size"] })}
                          >
                            <option value="corner">En una esquina</option>
                            <option value="big">A lo grande</option>
                          </select>
                          <button
                            type="button"
                            className="btn btn-outline btn-icon"
                            onClick={() => (speaking ? speaker.stop() : speaker.say(id, sampleText(l.text), who.voice))}
                            disabled={!l.text.trim()}
                            aria-label={speaking ? "Callar" : "Escuchar"}
                            title={speaking ? "Callar" : "Escuchar"}
                          >
                            {speaking ? <Square size={16} aria-hidden /> : <Volume2 size={18} aria-hidden />}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger btn-icon"
                            onClick={() => {
                              setDirty(true);
                              setLines((list) => list.filter((x) => x.uid !== l.uid));
                            }}
                            aria-label="Quitar esta frase"
                            title="Quitar esta frase"
                          >
                            <Trash2 size={17} aria-hidden />
                          </button>
                        </div>
                        <textarea
                          id={id}
                          className="field mt-2 min-h-20"
                          aria-label="Lo que dice"
                          placeholder="Escribe lo que tiene que decir"
                          maxLength={MAX_LINE_LENGTH}
                          value={l.text}
                          onChange={(e) => update(l.uid, { text: e.target.value })}
                        />
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          {Object.entries(PLACEHOLDERS)
                            .filter(([hole]) => moment === 1 || winnerIsKnown || (hole !== "{ganador}" && hole !== "{votos}"))
                            .map(([hole, label]) => (
                              <button
                                key={hole}
                                type="button"
                                className="chip cursor-pointer text-[13px] hover:text-primary"
                                disabled={l.text.length + hole.length > MAX_LINE_LENGTH}
                                onClick={() => update(l.uid, { text: `${l.text}${l.text && !/\s$/.test(l.text) ? " " : ""}${hole}` })}
                              >
                                <Plus size={13} aria-hidden />
                                {label}
                              </button>
                            ))}
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <button type="button" className={`btn btn-outline btn-sm ${here.length ? "mt-4" : ""}`} onClick={() => add(moment)} disabled={lines.length >= MAX_LINES}>
                <Plus size={16} aria-hidden />
                {here.length ? "Añadir otra frase" : "Añadir frase"}
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex items-center gap-4">
        <button type="button" className="btn btn-primary" onClick={save} disabled={pending || !dirty || lines.some((l) => !l.text.trim())}>
          {pending ? "Guardando…" : "Guardar frases"}
        </button>
        {dirty && <p className="text-[15px] text-fg-mute">Tienes cambios sin guardar.</p>}
      </div>
    </div>
  );
}
