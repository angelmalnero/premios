"use client";

import { Dices, ImagePlus, X } from "lucide-react";
import { useDeferredValue, useEffect, useId, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { createCards, updateCard } from "@/app/actions/cards";
import { AlbumPicker } from "@/components/album-picker";
import {
  CARD_LIMITS as L,
  CARD_RARITIES,
  CARD_STYLES,
  CARD_TONES,
  type CardMove,
  type CardRarity,
  type CardSpec,
  type CardStyle,
  type CardTone,
  inventNumbers,
  inventWords,
  MAX_COST,
} from "@/lib/cards";
import { Range } from "../creacion/personajes/range";
import { CardCanvas } from "./card-canvas";

export type CardDraft = { id: string | null; spec: CardSpec; src: string | null; current: boolean };

export function CardEditor({ draft, onClose, onSaved }: { draft: CardDraft; onClose: () => void; onSaved: (id: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [spec, setSpec] = useState(draft.spec);
  const [src, setSrc] = useState(draft.src);
  const [dirty, setDirty] = useState(draft.id === null);
  const [picking, setPicking] = useState(false);
  const [pending, startTransition] = useTransition();
  // La carta se redibuja sin frenar lo que se escribe.
  const shown = useDeferredValue(spec);
  const words = CARD_STYLES[spec.style];

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  function set(patch: Partial<CardSpec>) {
    setDirty(true);
    setSpec((s) => ({ ...s, ...patch }));
  }
  /** Los números van a la escala de cada estilo y rareza. */
  function rescale(patch: { style?: CardStyle; rarity?: CardRarity }) {
    const next = { ...spec, ...patch };
    const { damage, ...numbers } = inventNumbers(next.style, next.rarity);
    set({ ...patch, ...numbers, moves: spec.moves.map((m, i) => ({ ...m, damage: damage[i] ?? "" })) });
  }
  function invent() {
    const { damage, ...numbers } = inventNumbers(spec.style, spec.rarity);
    set({ ...numbers, ...inventWords(spec.style, spec.award || null, damage) });
  }
  function setMove(at: number, patch: Partial<CardMove>) {
    const moves = [0, 1].map((i) => spec.moves[i] ?? { name: "", text: "", damage: "" });
    moves[at] = { ...moves[at], ...patch };
    set({ moves });
  }
  function leave() {
    if (!dirty || window.confirm("¿Salir sin guardar la carta?")) dialog.current?.close();
  }
  function save() {
    startTransition(async () => {
      const input = { spec, src, current: draft.current };
      if (draft.id) {
        const result = await updateCard(draft.id, input);
        if (!result.ok) return void toast.error(result.error);
        toast.success("Carta guardada");
        onSaved(draft.id);
      } else {
        const result = await createCards([input]);
        if (!result.ok) return void toast.error(result.error);
        onSaved(result.ids[0]);
      }
    });
  }

  return (
    <>
      <dialog
        ref={dialog}
        className="sheet m-auto h-[min(920px,calc(100dvh-16px))] w-[min(1120px,calc(100vw-16px))] overflow-hidden rounded-md bg-surface p-0 text-fg shadow-lift"
        aria-labelledby="card-editor-title"
        onCancel={(e) => {
          e.preventDefault();
          leave();
        }}
        onClose={onClose}
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between gap-4 p-4 sm:px-6">
            <h2 id="card-editor-title" className="text-[24px] leading-none font-extrabold">
              {draft.id ? "Cambiar carta" : "Carta nueva"}
            </h2>
            <button type="button" className="btn btn-ghost btn-icon -mr-2" onClick={leave} aria-label="Cerrar">
              <X size={22} aria-hidden />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-6 sm:px-6 lg:grid lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)] lg:gap-10 lg:overflow-hidden lg:pb-0">
            <div className="lg:overflow-y-auto lg:pb-6">
              <CardCanvas spec={shown} src={src} className="mx-auto w-[min(100%,300px)] lg:w-[min(100%,calc((100dvh-400px)/1.4))]" />
              <button type="button" className="btn btn-secondary mt-4 w-full" onClick={() => setPicking(true)}>
                <ImagePlus size={18} aria-hidden />
                {src ? "Elegir otra foto del álbum" : "Elegir una foto del álbum"}
              </button>
              {src && (
                <>
                  <Range label="Acercar" min={1} max={4} value={spec.crop.zoom} onChange={(zoom) => set({ crop: { ...spec.crop, zoom } })} />
                  <Range label="Izquierda o derecha" min={0} max={1} step={0.01} value={spec.crop.x} onChange={(x) => set({ crop: { ...spec.crop, x } })} />
                  <Range label="Arriba o abajo" min={0} max={1} step={0.01} value={spec.crop.y} onChange={(y) => set({ crop: { ...spec.crop, y } })} />
                </>
              )}
            </div>

            <div className="mt-8 space-y-6 lg:mt-0 lg:overflow-y-auto lg:pr-1 lg:pb-6">
              <Choice legend="Estilo" value={spec.style} options={CARD_STYLES} onPick={(style) => rescale({ style: style as CardStyle })} />
              <p className="-mt-3 text-[15px] text-fg-mute">
                {spec.manga ? "Con la edición manga, el estilo cambia la letra y los números." : words.hint}
              </p>
              {spec.award && (
                <label className="flex cursor-pointer items-start gap-3 rounded-md bg-surface-deep p-4">
                  <input type="checkbox" className="mt-1 size-5 accent-(--color-primary)" checked={spec.manga} onChange={(e) => set({ manga: e.target.checked })} />
                  <span>
                    <b className="block text-[16px]">Edición manga</b>
                    <span className="text-[15px] text-fg-mute">Solo para ganadores: viñetas en blanco y negro, dorados y su momento de destaparla.</span>
                  </span>
                </label>
              )}
              <Choice legend="Color" value={spec.tone} options={CARD_TONES} swatch={(k) => CARD_TONES[k as CardTone].base} onPick={(tone) => set({ tone: tone as CardTone })} />
              <Choice legend="Rareza" value={spec.rarity} options={CARD_RARITIES} onPick={(rarity) => rescale({ rarity: rarity as CardRarity })} />
              <p className="-mt-3 text-[15px] text-fg-mute">
                {spec.manga ? "Con la edición manga, la rareza cambia las estrellas, los números y el brillo." : `${CARD_RARITIES[spec.rarity].hint}.`}
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nombre" max={L.name} value={spec.name} onChange={(name) => set({ name })} />
                <Field label="Tipo" max={L.kind} value={spec.kind} onChange={(kind) => set({ kind })} />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <Field label={words.power} max={L.power} value={spec.power} onChange={(power) => set({ power })} />
                <Field label={words.guard} max={L.guard} value={spec.guard} onChange={(guard) => set({ guard })} />
                <label className="flex flex-col justify-end text-[15px] font-bold">
                  Coste
                  <select className="field mt-1.5" value={spec.cost} onChange={(e) => set({ cost: Number(e.target.value) })}>
                    {Array.from({ length: MAX_COST + 1 }, (_, i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <button type="button" className="btn btn-outline btn-sm" onClick={invent}>
                  <Dices size={17} aria-hidden />
                  Inventar otros textos y números
                </button>
              </div>
              {[0, 1].map((i) => {
                const m = spec.moves[i] ?? { name: "", text: "", damage: "" };
                return (
                  <fieldset key={i} className="space-y-3">
                    <legend className="mb-2 text-[16px] font-extrabold text-primary">{i === 0 ? "Primera habilidad" : "Segunda habilidad"}</legend>
                    <div className={spec.style === "criaturas" ? "grid grid-cols-[1fr_96px] gap-3" : ""}>
                      <Field label="Nombre" max={L.moveName} value={m.name} onChange={(name) => setMove(i, { name })} />
                      {spec.style === "criaturas" && <Field label="Daño" max={L.damage} value={m.damage} onChange={(damage) => setMove(i, { damage })} />}
                    </div>
                    <Field label="Qué hace" max={L.moveText} area value={m.text} onChange={(text) => setMove(i, { text })} />
                  </fieldset>
                );
              })}
              {!spec.manga && <Field label="Frase" max={L.quote} area value={spec.quote} onChange={(quote) => set({ quote })} />}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate p-4 sm:px-6">
            <button type="button" className="btn btn-ghost" onClick={leave}>
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={pending || !dirty || !spec.name.trim()}>
              {pending ? "Guardando…" : "Guardar carta"}
            </button>
          </div>
        </div>
      </dialog>
      {picking && (
        <AlbumPicker
          title="Foto de la carta"
          onPick={([photo]) => {
            setSrc(`/api/album/${photo.id}`);
            set({ crop: { zoom: 1, x: 0.5, y: 0.35 } });
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}

export function Choice({
  legend,
  value,
  options,
  swatch,
  onPick,
}: {
  legend: string;
  value: string;
  options: Record<string, { label: string }>;
  swatch?: (key: string) => string;
  onPick: (key: string) => void;
}) {
  return (
    <div role="group" aria-label={legend}>
      <p className="mb-2 text-[15px] font-bold">{legend}</p>
      <div className="flex flex-wrap gap-2">
        {Object.entries(options).map(([key, { label }]) => (
          <button key={key} type="button" className="btn btn-outline btn-sm" aria-pressed={value === key} onClick={() => onPick(key)}>
            {swatch && <span aria-hidden className="size-4 rounded-full" style={{ background: swatch(key) }} />}
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

function Field({ label, max, value, area = false, onChange }: { label: string; max: number; value: string; area?: boolean; onChange: (value: string) => void }) {
  const id = useId();
  const Tag = area ? "textarea" : "input";
  return (
    <div className="flex min-w-0 flex-col justify-end">
      <label htmlFor={id} className="text-[15px] font-bold">
        {label}
      </label>
      <Tag
        id={id}
        className={`field mt-1.5 ${area ? "min-h-18" : ""}`}
        maxLength={max}
        value={value}
        onChange={(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => onChange(e.target.value)}
      />
    </div>
  );
}
