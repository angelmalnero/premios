"use client";

import { Copy, Dices, LoaderCircle, Square, Trash2, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { deleteCharacter, saveCharacter } from "@/app/actions/characters";
import { CharacterView } from "@/components/character/character-view";
import {
  type Character,
  CLONE_SPEED,
  type VoiceClone,
  type CharacterLook,
  type CharacterVoice,
  EXTRAS,
  type Extra,
  LOOK_COLORS,
  LOOK_OPTIONS,
  LOOK_SIZES,
  type LookColor,
  type LookOption,
  type LookSize,
  MAX_CHARACTERS,
  MAX_EXTRAS,
  MAX_PIECES,
  MAX_PRINT,
  type Piece,
  PIECE_BOX,
  PRESETS,
  randomLook,
  VOICE_SOUNDS,
  VOICE_STYLES,
  type VoiceSound,
} from "@/lib/characters";
import { isSpanish, retroVoice, useVoices } from "@/lib/speech";
import { ImageInput } from "../categorias/image-input";
import { Pieces } from "./pieces";
import { Range } from "./range";
import { useSpeaker } from "./use-speaker";

type Draft = { name: string; look: CharacterLook; voice: CharacterVoice };

type Part =
  | { type: "option"; key: LookOption; label: string }
  | { type: "sizes"; keys: LookSize[] }
  | { type: "colors"; keys: LookColor[] }
  | { type: "extras" }
  | { type: "print" }
  | { type: "pieces" };

const TABS: { id: string; label: string; parts: Part[] }[] = [
  {
    id: "cabeza",
    label: "Cabeza",
    parts: [
      { type: "option", key: "species", label: "Qué es" },
      { type: "option", key: "jaw", label: "Forma de la cara" },
      { type: "sizes", keys: ["headSize", "headWidth"] },
      { type: "colors", keys: ["skin"] },
    ],
  },
  {
    id: "cuerpo",
    label: "Cuerpo",
    parts: [
      { type: "option", key: "build", label: "Forma del cuerpo" },
      { type: "sizes", keys: ["stature", "bodyWidth", "neck"] },
    ],
  },
  {
    id: "cara",
    label: "Cara",
    parts: [
      { type: "option", key: "eyes", label: "Ojos" },
      { type: "sizes", keys: ["eyeSize", "eyeGap", "mouthSize"] },
      { type: "colors", keys: ["eyeColor"] },
      { type: "option", key: "brows", label: "Cejas" },
      { type: "option", key: "nose", label: "Nariz" },
      { type: "sizes", keys: ["noseSize"] },
    ],
  },
  {
    id: "pelo",
    label: "Pelo",
    parts: [
      { type: "colors", keys: ["hairColor"] },
      { type: "option", key: "hair", label: "Peinado" },
      { type: "option", key: "beard", label: "Barba" },
    ],
  },
  {
    id: "ropa",
    label: "Ropa",
    parts: [
      { type: "option", key: "outfit", label: "Prenda" },
      { type: "colors", keys: ["outfitColor", "patternColor", "accentColor"] },
      { type: "option", key: "pattern", label: "Estampado" },
      { type: "print" },
    ],
  },
  {
    id: "accesorios",
    label: "Accesorios",
    parts: [
      { type: "extras" },
      { type: "colors", keys: ["accentColor"] },
      { type: "option", key: "glasses", label: "Gafas" },
      { type: "option", key: "hand", label: "En la mano" },
    ],
  },
  {
    id: "sombrero",
    label: "Sombrero",
    parts: [
      { type: "colors", keys: ["hatColor"] },
      { type: "option", key: "hat", label: "En la cabeza" },
    ],
  },
  { id: "propio", label: "Hecho por ti", parts: [{ type: "pieces" }] },
];

export function Workshop({ characters, ai, clones }: { characters: Character[]; ai: boolean; clones: VoiceClone[] }) {
  // null: ninguno abierto. "new": uno sin guardar.
  const [open, setOpen] = useState<string | null>(characters[0]?.id ?? null);
  const [fresh, setFresh] = useState<{ n: number; draft: Draft }>({ n: 0, draft: PRESETS[0] });
  const [dirty, setDirty] = useState(false);
  const current = characters.find((c) => c.id === open);

  // Al cerrar la pestaña con cambios sin guardar, avisar.
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function change(next: () => void) {
    if (dirty && !window.confirm("Hay cambios sin guardar en este personaje. ¿Dejarlo sin guardar?")) return;
    setDirty(false);
    next();
  }

  function start(draft: Draft) {
    change(() => {
      setFresh((f) => ({ n: f.n + 1, draft }));
      setOpen("new");
    });
  }

  const full = characters.length >= MAX_CHARACTERS;

  return (
    <section aria-labelledby="reparto">
      <h2 id="reparto" className="text-[24px] leading-none font-extrabold uppercase">
        El reparto
      </h2>

      {characters.length > 0 && (
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          {characters.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={open === c.id}
                onClick={() => open !== c.id && change(() => setOpen(c.id))}
                className={`flex w-full flex-col items-center overflow-hidden rounded-md px-3 pt-4 transition-colors duration-150 ${
                  open === c.id ? "bg-surface-deep outline-3 outline-primary" : "bg-surface hover:bg-slate"
                }`}
              >
                <CharacterView look={c.look} className="h-32 w-auto" />
                <span className="-mx-3 w-[calc(100%+24px)] truncate bg-bg/70 px-3 py-2 text-center text-[15px] font-bold text-fg">
                  {c.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6">
        <p className="text-[16px] text-fg-mute">
          {full
            ? `Ya tienes ${MAX_CHARACTERS} personajes, el máximo.`
            : characters.length === 0
              ? "Todavía no hay ninguno. Elige uno para empezar y cámbiale lo que quieras."
              : "Añade otro a partir de uno de estos y cámbiale lo que quieras."}
        </p>
        {!full && (
          <ul className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
            {PRESETS.map((p) => (
              <li key={p.name} className="shrink-0">
                <button
                  type="button"
                  onClick={() => start(p)}
                  className="flex min-h-14 items-center gap-2 rounded-md bg-surface py-1 pr-4 pl-2 text-[15px] font-bold text-fg transition-colors duration-150 hover:bg-slate"
                >
                  <CharacterView look={p.look} className="puppet-still h-12 w-auto" />
                  {p.name}
                </button>
              </li>
            ))}
            <li className="shrink-0">
              <button
                type="button"
                className="btn btn-secondary min-h-14"
                onClick={() => start({ name: "Nuevo personaje", look: randomLook(), voice: { name: "", pitch: 1, rate: 1, sound: "words" } })}
              >
                <Dices size={18} aria-hidden />
                Al azar
              </button>
            </li>
          </ul>
        )}
      </div>

      {(open === "new" || current) && (
        <Editor
          key={open === "new" ? `new-${fresh.n}` : open}
          id={open === "new" ? null : open}
          initial={open === "new" ? fresh.draft : current!}
          dirty={dirty || open === "new"}
          ai={ai}
          clones={clones}
          onCopy={open === "new" || full ? null : (draft) => start({ ...draft, name: `${draft.name} 2`.slice(0, 30) })}
          onDirty={setDirty}
          onSaved={(id) => {
            setDirty(false);
            setOpen(id);
          }}
          onDeleted={() => {
            setDirty(false);
            setOpen(null);
          }}
        />
      )}
    </section>
  );
}

function Editor({
  id,
  initial,
  dirty,
  ai,
  clones,
  onCopy,
  onDirty,
  onSaved,
  onDeleted,
}: {
  id: string | null;
  initial: Draft;
  dirty: boolean;
  ai: boolean;
  clones: VoiceClone[];
  /** null: aún no se puede copiar. */
  onCopy: ((draft: Draft) => void) | null;
  onDirty: (dirty: boolean) => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const [draft, setDraft] = useState<Draft>({ name: initial.name, look: initial.look, voice: initial.voice });
  const [tab, setTab] = useState(TABS[0].id);
  const [phrase, setPhrase] = useState("¡Buenas noches! Bienvenidos a la gala. ¿Estáis preparados?");
  const [pending, startTransition] = useTransition();
  const [piece, setPiece] = useState<string | null>(null);
  const drag = useRef<{ id: number; x: number; y: number } | null>(null);
  const voices = useVoices();
  const spanish = voices.filter(isSpanish);
  const foreign = voices.filter((v) => !isSpanish(v));
  const speaker = useSpeaker();
  const { look, voice } = draft;
  const cloned = clones.some((c) => c.id === voice.clone);

  function setLook(patch: Partial<CharacterLook>) {
    onDirty(true);
    setDraft((d) => ({ ...d, look: { ...d.look, ...patch } }));
  }
  function setVoice(patch: Partial<CharacterVoice>) {
    onDirty(true);
    setDraft((d) => ({ ...d, voice: { ...d.voice, ...patch } }));
  }

  function changePiece(id: string, patch: Partial<Piece>) {
    onDirty(true);
    setDraft((d) => ({
      ...d,
      look: { ...d.look, pieces: d.look.pieces.map((p) => (p.id === id ? ({ ...p, ...patch } as Piece) : p)) },
    }));
  }
  const held = tab === "propio" ? look.pieces.find((p) => p.id === piece) : undefined;

  /** Arrastra la pieza elegida sobre el dibujo (440 × 560 unidades). */
  function moveHeld(e: React.PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    if (!from || !held || from.id !== e.pointerId) return;
    const svg = e.currentTarget.querySelector("svg.puppet");
    const scale = 560 / (svg?.getBoundingClientRect().height || 340);
    const fit = (v: number, [min, max]: readonly [number, number]) => Math.min(max, Math.max(min, v));
    changePiece(held.id, {
      x: fit(held.x + (e.clientX - from.x) * scale, PIECE_BOX.x),
      y: fit(held.y + (e.clientY - from.y) * scale, PIECE_BOX.y),
    });
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  function save() {
    startTransition(async () => {
      const result = await saveCharacter(id, draft);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${draft.name.trim()} guardado`);
      onSaved(result.id);
    });
  }

  function remove() {
    if (!id || !window.confirm(`¿Borrar a «${initial.name}»? Se borran también todas sus frases y deja los premios que tenga.`)) return;
    startTransition(async () => {
      const result = await deleteCharacter(id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Personaje borrado");
      onDeleted();
    });
  }

  function toggleExtra(extra: Extra) {
    const has = look.extras.includes(extra);
    if (!has && look.extras.length >= MAX_EXTRAS) {
      toast.error(`Puede llevar hasta ${MAX_EXTRAS} complementos.`);
      return;
    }
    setLook({ extras: has ? look.extras.filter((e) => e !== extra) : [...look.extras, extra] });
  }

  const parts = TABS.find((t) => t.id === tab)?.parts ?? [];

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[380px_minmax(0,1fr)] lg:gap-10">
      <div className="lg:sticky lg:top-[172px] lg:self-start">
        <div
          className={`stage-warm flex justify-center overflow-hidden rounded-md pt-6 ${held ? "puppet-still cursor-move touch-none select-none" : ""}`}
          onPointerDown={(e) => {
            if (!held) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          }}
          onPointerMove={moveHeld}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <CharacterView
            look={look}
            mouth={speaker.mouth}
            talking={speaker.saying !== null}
            label={draft.name}
            className="h-[min(340px,42vh)] w-auto"
          />
        </div>
        <label htmlFor="character-name" className="label mt-4 block">
          Nombre
        </label>
        <input
          id="character-name"
          className="field"
          maxLength={30}
          value={draft.name}
          onChange={(e) => {
            onDirty(true);
            setDraft((d) => ({ ...d, name: e.target.value }));
          }}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className="btn btn-primary flex-1" onClick={save} disabled={pending || !dirty || !draft.name.trim()}>
            {pending && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
            {dirty ? "Guardar personaje" : "Guardado"}
          </button>
          <button type="button" className="btn btn-outline btn-icon" onClick={() => setLook({ ...randomLook(), pieces: look.pieces })} aria-label="Aspecto al azar" title="Aspecto al azar">
            <Dices size={20} aria-hidden />
          </button>
          {onCopy && (
            <button type="button" className="btn btn-outline btn-icon" onClick={() => onCopy(draft)} aria-label="Hacer una copia" title="Hacer una copia">
              <Copy size={18} aria-hidden />
            </button>
          )}
          {id && (
            <button type="button" className="btn btn-danger btn-icon" onClick={remove} disabled={pending} aria-label="Borrar personaje" title="Borrar personaje">
              <Trash2 size={18} aria-hidden />
            </button>
          )}
        </div>

        <fieldset className="mt-6 rounded-md bg-surface p-5">
          <legend className="sr-only">Voz</legend>
          <p aria-hidden className="text-[18px] font-extrabold text-fg">
            Voz
          </p>
          {clones.length > 0 && (
            <>
              <label htmlFor="voice-clone" className="label mt-3 block">
                Voz de una persona
              </label>
              <select id="voice-clone" className="field" value={cloned ? (voice.clone ?? "") : ""} onChange={(e) => setVoice({ clone: e.target.value || null })}>
                <option value="">Ninguna</option>
                {clones.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </>
          )}
          {!cloned && (<>
          <p className="label mt-3">Manera de hablar</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {VOICE_STYLES.map(({ name, pitch, rate, retro }) => {
              const on = voice.pitch === pitch && voice.rate === rate;
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  className={`btn btn-sm ${on ? "btn-primary" : "btn-outline"}`}
                  onClick={() => {
                    const patch = retro ? { pitch, rate, name: retroVoice(voices), sound: "words" as const } : { pitch, rate };
                    setVoice(patch);
                    speaker.say("test", phrase, { ...voice, ...patch });
                  }}
                >
                  {name}
                </button>
              );
            })}
          </div>
          <label htmlFor="voice-sound" className="label mt-4 block">
            Cómo suena
          </label>
          <select id="voice-sound" className="field" value={voice.sound} onChange={(e) => setVoice({ sound: e.target.value as VoiceSound })}>
            {Object.entries(VOICE_SOUNDS).map(([value, label]) => (
              <option key={value} value={value}>
                {value === "words" ? "Habla con palabras" : `Ruiditos: ${label.toLowerCase()}`}
              </option>
            ))}
          </select>
          {voice.sound === "words" && (<>
          <label htmlFor="voice-name" className="label mt-4 block">
            Quién habla
          </label>
          <select id="voice-name" className="field" value={voice.name} onChange={(e) => setVoice({ name: e.target.value })}>
            <option value="">La del dispositivo</option>
            {voice.name && !voices.some((v) => v.name === voice.name) && (
              <option value={voice.name}>{voice.name} (no está en este dispositivo)</option>
            )}
            <optgroup label="En español">
              {spanish.map((v) => (
                <option key={v.voiceURI} value={v.name}>
                  {v.name}
                </option>
              ))}
            </optgroup>
            {foreign.length > 0 && (
              <optgroup label="Con acento extranjero">
                {foreign.map((v) => (
                  <option key={v.voiceURI} value={v.name}>
                    {v.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          </>)}
          <Range label="Tono" hint={voice.pitch < 0.85 ? "grave" : voice.pitch > 1.15 ? "agudo" : "normal"} min={0.5} max={2} value={voice.pitch} onChange={(pitch) => setVoice({ pitch })} />
          </>)}
          <Range label="Velocidad" hint={voice.rate < 0.9 ? "lenta" : voice.rate > 1.1 ? "rápida" : "normal"} min={cloned ? CLONE_SPEED[0] : 0.5} max={cloned ? CLONE_SPEED[1] : 2} value={voice.rate} onChange={(rate) => setVoice({ rate })} />
          <label htmlFor="voice-phrase" className="label mt-4 block">
            Frase de prueba
          </label>
          <textarea id="voice-phrase" className="field min-h-20" maxLength={200} value={phrase} onChange={(e) => setPhrase(e.target.value)} />
          <button
            type="button"
            className="btn btn-secondary mt-3 w-full"
            onClick={() => (speaker.saying ? speaker.stop() : speaker.say("test", phrase, voice))}
          >
            {speaker.saying ? <Square size={16} aria-hidden /> : <Volume2 size={18} aria-hidden />}
            {speaker.saying ? "Callar" : "Que hable"}
          </button>
          <p className="mt-3 text-[14px] leading-snug text-fg-mute">
            {cloned ? "La primera vez que dice una frase tarda unos segundos y gasta saldo de ElevenLabs. Después queda guardada." : "Las voces son las del ordenador o móvil que presenta, y cada navegador trae las suyas (Edge suele tener más). Elígela en el mismo que uses en la gala; si allí no está, hablará con otra en español."}
          </p>
        </fieldset>
      </div>

      <div className="min-w-0">
        <div role="group" aria-label="Qué cambiar" className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tab === t.id}
              onClick={() => setTab(t.id)}
              className={`btn btn-sm shrink-0 ${tab === t.id ? "btn-primary" : "btn-outline"}`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="mt-6 space-y-8">
          {parts.map((part) => {
            if (part.type === "option") {
              const values = LOOK_OPTIONS[part.key] as Record<string, string>;
              if (part.key === "jaw" && look.species !== "human") return null;
              return (
                <div key={part.key}>
                  <h3 className="text-[18px] font-extrabold text-fg">{part.label}</h3>
                  <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-7">
                    {Object.entries(values).map(([value, label]) => (
                      <li key={value}>
                        <Tile
                          label={label}
                          look={{ ...look, [part.key]: value }}
                          on={look[part.key] === value}
                          onClick={() => setLook({ [part.key]: value } as Partial<CharacterLook>)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            }
            if (part.type === "extras") {
              return (
                <div key="extras">
                  <h3 className="text-[18px] font-extrabold text-fg">Complementos</h3>
                  <p className="mt-1 text-[15px] text-fg-mute">
                    Pon los que quieras a la vez, hasta {MAX_EXTRAS}. Lleva {look.extras.length}.
                  </p>
                  <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5 xl:grid-cols-7">
                    {(Object.entries(EXTRAS) as [Extra, string][]).map(([extra, label]) => (
                      <li key={extra}>
                        <Tile
                          label={label}
                          look={{ ...look, extras: look.extras.includes(extra) ? look.extras : [...look.extras, extra] }}
                          on={look.extras.includes(extra)}
                          onClick={() => toggleExtra(extra)}
                        />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            }
            if (part.type === "sizes") {
              return (
                <div key={part.keys.join()} className="grid gap-x-6 sm:grid-cols-2">
                  {part.keys.map((key) => {
                    const { label, min, max } = LOOK_SIZES[key];
                    return (
                      <Range key={key} label={label} min={min} max={max} step={max > 5 ? 1 : 0.01} value={look[key]} onChange={(v) => setLook({ [key]: v })} />
                    );
                  })}
                </div>
              );
            }
            if (part.type === "colors") {
              return (
                <div key={part.keys.join()} className="flex flex-wrap gap-3">
                  {part.keys.map((key) => (
                    <label key={key} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md bg-surface py-1.5 pr-4 pl-2 text-[15px] font-bold text-fg">
                      <input
                        type="color"
                        className="size-9 cursor-pointer rounded-sm border-0 bg-transparent p-0"
                        value={look[key]}
                        onChange={(e) => setLook({ [key]: e.target.value })}
                      />
                      Color: {LOOK_COLORS[key].toLowerCase()}
                    </label>
                  ))}
                </div>
              );
            }
            if (part.type === "pieces") {
              return (
                <Pieces
                  key="pieces"
                  look={look}
                  selected={piece}
                  ai={ai}
                  onSelect={setPiece}
                  onAdd={(p) => {
                    onDirty(true);
                    setDraft((d) => ({ ...d, look: { ...d.look, pieces: [...d.look.pieces, p].slice(0, MAX_PIECES) } }));
                    setPiece(p.id);
                  }}
                  onChange={changePiece}
                  onRemove={(id) => {
                    setLook({ pieces: look.pieces.filter((p) => p.id !== id) });
                    setPiece(null);
                  }}
                />
              );
            }
            return (
              <div key="print">
                <h3 className="text-[18px] font-extrabold text-fg">Tu propio estampado</h3>
                <p className="mt-1 text-[15px] text-fg-mute">Una palabra, un emoji o una foto o logo en el pecho. La foto manda sobre el texto.</p>
                <div className="mt-3 grid grid-cols-[1fr_120px] items-start gap-4 sm:max-w-[460px]">
                  <div>
                    <label htmlFor="print-text" className="label">
                      Texto o emoji
                    </label>
                    <input
                      id="print-text"
                      className="field"
                      value={look.printText}
                      placeholder="Ej.: 🔥 o JEFE"
                      onChange={(e) => setLook({ printText: [...e.target.value].slice(0, MAX_PRINT).join("") })}
                    />
                  </div>
                  <ImageInput label="Foto o logo" value={look.printImage} onChange={(printImage) => setLook({ printImage })} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Una opción, enseñada puesta en el propio personaje. */
function Tile({ label, look, on, onClick }: { label: string; look: CharacterLook; on: boolean; onClick: () => void }) {
  // Sin las piezas propias: podrían tapar justo lo que se elige.
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`flex w-full flex-col items-center overflow-hidden rounded-md pt-2 transition-colors duration-150 ${
        on ? "bg-surface-deep outline-3 outline-primary" : "bg-surface hover:bg-slate"
      }`}
    >
      <CharacterView look={{ ...look, pieces: [] }} className="puppet-still h-24 w-auto" />
      <span className="grid min-h-10 w-full place-items-center bg-bg/60 px-1 py-1 text-center text-[13px] leading-tight font-bold text-fg">
        {label}
      </span>
    </button>
  );
}
