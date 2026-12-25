"use client";

import { Check, ImagePlus, LoaderCircle, Minus, Plus, Printer, Sparkles, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { createCards, deleteCards } from "@/app/actions/cards";
import { AlbumPicker } from "@/components/album-picker";
import { makeCardSheets, PER_SHEET, type PrintImage } from "@/lib/card-print";
import { CARD_RARITIES, CARD_STYLES, type CardStyle, type CardWinner, inventCard, isHit, originOf, type SavedCard } from "@/lib/cards";
import { CardCanvas, renderCard } from "./card-canvas";
import { type CardDraft, CardEditor, Choice } from "./editor";
import { CardViewer } from "./viewer";

/** Hojas de una vez: más llenarían la memoria de un móvil. */
const MAX_SHEETS = 10;

export function Collection({
  cards,
  winners,
  eventName,
  isAdmin,
}: {
  cards: SavedCard[];
  winners: CardWinner[];
  eventName: string;
  isAdmin: boolean;
}) {
  const [style, setStyle] = useState<CardStyle>("piratas");
  const [filter, setFilter] = useState("all");
  const [draft, setDraft] = useState<CardDraft | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  /** Copias de cada carta para imprimir; null = no se está imprimiendo. */
  const [copies, setCopies] = useState<Record<string, number> | null>(null);
  const [printing, setPrinting] = useState(false);
  const [pending, startTransition] = useTransition();

  const made = new Set(cards.map((c) => c.spec.origin));
  const missing = winners.filter((w) => !made.has(originOf(w)));
  const visible = cards.filter((c) => filter === "all" || (filter === "winners" ? c.spec.award : c.mine));
  const open = cards.find((c) => c.id === viewing);

  const fromWinner = (w: CardWinner) => ({
    spec: inventCard({ style, name: w.name, award: w.award, set: w.event, origin: originOf(w) }),
    src: w.src,
    current: w.current,
  });
  function makeAll() {
    startTransition(async () => {
      const result = await createCards(missing.slice(0, 60).map(fromWinner));
      if (result.ok) {
        setFilter("winners");
        toast.success(result.ids.length === 1 ? "Carta creada. Tócala para destaparla." : `${result.ids.length} cartas creadas. Tócalas para destaparlas.`);
      } else toast.error(result.error);
    });
  }

  const mine = cards.filter((c) => c.mine);
  function removeAll(list: SavedCard[], whose: string) {
    const what = list.length === 1 ? "1 carta" : `${list.length} cartas`;
    if (!window.confirm(`¿Borrar ${what} ${whose}? No se puede deshacer. Las fotos del álbum se quedan.`)) return;
    startTransition(async () => {
      const result = await deleteCards(list.map((c) => c.id));
      if (result.ok) toast.success(result.count === 1 ? "1 carta borrada" : `${result.count} cartas borradas`);
      else toast.error(result.error);
    });
  }

  const chosen = cards.filter((c) => (copies?.[c.id] ?? 0) > 0);
  const total = chosen.reduce((sum, c) => sum + (copies?.[c.id] ?? 0), 0);
  const sheets = Math.ceil(total / PER_SHEET);
  const max = MAX_SHEETS * PER_SHEET;
  function setCount(id: string, n: number) {
    setCopies((list) => ({ ...list, [id]: Math.max(0, Math.min(PER_SHEET, n)) }));
  }
  /** Repite las elegidas, por turnos, hasta completar la última hoja. */
  function fillSheet() {
    const next = { ...copies };
    let left = sheets * PER_SHEET - total;
    for (let i = 0; left > 0; i = (i + 1) % chosen.length, left--) next[chosen[i].id]++;
    setCopies(next);
  }
  async function print() {
    setPrinting(true);
    try {
      const images: PrintImage[] = [];
      const order: number[] = [];
      for (const card of chosen) {
        const drawn = await renderCard(card.spec, card.src);
        // Papel blanco debajo: el JPEG no tiene transparencia.
        const ctx = drawn.getContext("2d")!;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalCompositeOperation = "destination-over";
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, drawn.width, drawn.height);
        const blob = await new Promise<Blob | null>((resolve) => drawn.toBlob(resolve, "image/jpeg", 0.93));
        if (!blob) throw new Error("jpeg");
        for (let i = 0; i < (copies?.[card.id] ?? 0); i++) order.push(images.length);
        images.push({ jpeg: new Uint8Array(await blob.arrayBuffer()), w: drawn.width, h: drawn.height });
        drawn.width = 0;
      }
      const url = URL.createObjectURL(makeCardSheets(images, order));
      const link = document.createElement("a");
      link.href = url;
      link.download = "cartas-para-imprimir.pdf";
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success("PDF descargado. Imprímelo en A4 y a tamaño real (100 %).");
      setCopies(null);
    } catch {
      toast.error("No se pudo preparar la hoja. Prueba con menos cartas.");
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      <section className="max-w-[900px] pt-12 pb-10 md:pt-20 md:pb-14">
        <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">Cartas</h1>
        <p className="mt-5 text-[18px] leading-snug text-fg md:text-[20px]">
          Convierte las fotos del grupo en cartas coleccionables. Los ganadores tienen la suya, en edición manga.
        </p>
        <div className="mt-6">
          <Choice legend="Estilo de las cartas nuevas" value={style} options={CARD_STYLES} onPick={(s) => setStyle(s as CardStyle)} />
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="btn btn-primary" onClick={() => setPicking(true)}>
            <ImagePlus size={19} aria-hidden />
            Crear con una foto
          </button>
          {cards.length > 0 && !copies && (
            <button type="button" className="btn btn-outline" onClick={() => setCopies({})}>
              <Printer size={18} aria-hidden />
              Imprimir en A4
            </button>
          )}
        </div>
      </section>

      {missing.length > 0 && (
        <section aria-labelledby="sin-carta" className="mb-16 rounded-md bg-surface p-5 sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 id="sin-carta" className="text-[24px] leading-none font-extrabold">
                Ganadores sin carta
              </h2>
              {isAdmin && missing.some((w) => w.current) && (
                <p className="mt-2 text-[15px] text-fg-mute">Si la gala aún no se ha abierto a todos, las cartas de este año solo las verás tú.</p>
              )}
            </div>
            <button type="button" className="btn btn-primary" onClick={makeAll} disabled={pending}>
              {pending ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Sparkles size={18} aria-hidden />}
              {missing.length === 1 ? "Hacer su carta" : `Hacer las ${Math.min(60, missing.length)} cartas`}
            </button>
          </div>
          <ul className="mt-5 flex flex-wrap gap-2">
            {missing.map((w) => (
              <li key={w.key} className="max-w-full">
                <button type="button" className="btn btn-outline btn-sm h-auto max-w-full py-2 text-left" onClick={() => setDraft({ id: null, ...fromWinner(w) })}>
                  <span className="min-w-0">
                    <span className="block truncate">{w.name}</span>
                    <span className="block truncate text-[13px] font-normal text-fg-mute normal-case">{w.award}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {cards.length === 0 ? (
        <p className="rounded-md bg-surface px-5 py-8 text-[17px] text-fg-mute">
          Aún no hay cartas. Elige una foto y haz la primera: los textos se inventan solos y luego los cambias a tu gusto.
        </p>
      ) : (
        <section aria-label="Colección" className={copies ? "pb-40" : undefined}>
          <Choice
            legend={copies ? "Toca las cartas que quieras imprimir" : "Ver"}
            value={filter}
            options={{ all: { label: `Todas (${cards.length})` }, winners: { label: "Ganadores" }, mine: { label: "Mías" } }}
            onPick={setFilter}
          />
          {visible.length === 0 && <p className="mt-8 text-[17px] text-fg-mute">No hay cartas de este tipo todavía.</p>}
          <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-6 lg:grid-cols-4 xl:grid-cols-5">
            {visible.map((card) => {
              const n = copies?.[card.id] ?? 0;
              return (
                <li key={card.id}>
                  <button
                    type="button"
                    data-hit={isHit(card.spec) || undefined}
                    style={{ "--hit": CARD_RARITIES[card.spec.rarity].color } as React.CSSProperties}
                    className={`card-tile ${n > 0 ? "outline-3 outline-offset-4 outline-primary" : ""}`}
                    aria-pressed={copies ? n > 0 : undefined}
                    disabled={Boolean(copies) && n === 0 && total >= max}
                    onClick={() => (copies ? setCount(card.id, n > 0 ? 0 : 1) : setViewing(card.id))}
                  >
                    <CardCanvas spec={card.spec} src={card.thumb ?? card.src} scale={0.5} lazy className="w-full" />
                    {n > 0 && (
                      <span className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-primary text-on-primary">
                        <Check size={20} strokeWidth={3} aria-hidden />
                      </span>
                    )}
                  </button>
                  {copies && n > 0 ? (
                    <div className="mt-3 flex items-center justify-center gap-2">
                      <button type="button" className="btn btn-outline btn-sm btn-icon" onClick={() => setCount(card.id, n - 1)} aria-label={`Una copia menos de ${card.spec.name}`}>
                        <Minus size={16} aria-hidden />
                      </button>
                      <span className="min-w-16 text-center text-[15px] font-bold tabular" aria-live="polite">
                        {n} {n === 1 ? "copia" : "copias"}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm btn-icon"
                        disabled={n >= PER_SHEET || total >= max}
                        onClick={() => setCount(card.id, n + 1)}
                        aria-label={`Una copia más de ${card.spec.name}`}
                      >
                        <Plus size={16} aria-hidden />
                      </button>
                    </div>
                  ) : (
                    <p className="mt-2 truncate text-center text-[14px] text-fg-mute">
                      {card.held ? "En secreto hasta la gala" : card.by ? `De ${card.by}` : ""}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {!copies && (mine.length > 0 || isAdmin) && (
            <div className="mt-12 flex flex-wrap gap-3">
              {mine.length > 0 && (
                <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => removeAll(mine, "que has hecho tú")}>
                  <Trash2 size={16} aria-hidden />
                  Borrar todas las mías ({mine.length})
                </button>
              )}
              {isAdmin && cards.length > mine.length && (
                <button type="button" className="btn btn-danger btn-sm" disabled={pending} onClick={() => removeAll(cards, "de todo el grupo, también las de los demás")}>
                  <Trash2 size={16} aria-hidden />
                  Borrar las de todos ({cards.length})
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {copies && (
        <div className="fixed inset-x-0 bottom-[calc(64px+env(safe-area-inset-bottom))] z-40 border-t border-slate bg-surface/95 backdrop-blur-[30px] lg:bottom-0">
          <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 md:px-[72px]">
            <p className="text-[15px] text-fg" aria-live="polite">
              {total === 0
                ? `Caben ${PER_SHEET} cartas en cada hoja.`
                : `${total} ${total === 1 ? "carta" : "cartas"} en ${sheets} ${sheets === 1 ? "hoja" : "hojas"}.${total % PER_SHEET ? ` Quedan ${sheets * PER_SHEET - total} huecos.` : ""}`}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCopies(null)} disabled={printing}>
                Cancelar
              </button>
              {total === 0 ? (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setCopies(Object.fromEntries(visible.slice(0, max).map((c) => [c.id, 1])))} disabled={visible.length === 0}>
                  Elegir todas
                </button>
              ) : (
                total % PER_SHEET > 0 && (
                  <button type="button" className="btn btn-outline btn-sm" onClick={fillSheet} disabled={printing}>
                    Repetir hasta llenar
                  </button>
                )
              )}
              <button type="button" className="btn btn-primary btn-sm" onClick={print} disabled={printing || total === 0}>
                {printing ? <LoaderCircle size={17} className="animate-spin" aria-hidden /> : <Printer size={17} aria-hidden />}
                {printing ? "Preparando…" : "Descargar PDF"}
              </button>
            </div>
          </div>
        </div>
      )}

      {picking && (
        <AlbumPicker
          title="Foto de la carta"
          onPick={([photo]) =>
            setDraft({
              id: null,
              spec: inventCard({ style, name: "Sin nombre", award: null, set: eventName }),
              src: `/api/album/${photo.id}`,
              current: false,
            })
          }
          onClose={() => setPicking(false)}
        />
      )}
      {draft && (
        <CardEditor
          key={draft.id ?? "nueva"}
          draft={draft}
          onClose={() => setDraft(null)}
          onSaved={(id) => {
            setDraft(null);
            setViewing(id);
          }}
        />
      )}
      {open && !draft && (
        <CardViewer
          key={open.id}
          card={open}
          canEdit={open.mine || isAdmin}
          onEdit={() => {
            setViewing(null);
            setDraft({ id: open.id, spec: open.spec, src: open.src, current: false });
          }}
          onClose={() => setViewing(null)}
        />
      )}
    </>
  );
}
