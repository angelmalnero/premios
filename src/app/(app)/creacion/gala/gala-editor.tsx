"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Images,
  Pencil,
  Plus,
  Trash2,
  Trophy,
  Type,
} from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  deleteGalaSlide,
  type GalaSlideInput,
  moveGalaItem,
  saveGalaSlide,
} from "@/app/actions/admin";
import { SubBand } from "@/components/sub-band";
import { plural } from "@/lib/format";
import type { RevealStyle } from "@/lib/types";
import { ImageInput } from "../categorias/image-input";

type SlideKind = "text" | "photos" | "award";

type Item =
  | {
      type: "category";
      id: string;
      title: string;
      nomineeCount: number;
      liveVote: boolean;
      hideVotes: boolean;
      revealStyle: RevealStyle;
      presenter: string;
    }
  | {
      type: "slide";
      id: string;
      kind: SlideKind;
      title: string;
      body: string;
      folderId: string | null;
      imageId: string | null;
      winnerName: string;
    };

type Folder = { id: string; name: string };

const KINDS: { value: SlideKind; label: string; hint: string; icon: typeof Type }[] = [
  { value: "text", label: "Texto", hint: "Un brindis, un aviso, una pausa.", icon: Type },
  { value: "photos", label: "Pase de fotos", hint: "Fotos de una carpeta del álbum, una tras otra.", icon: Images },
  { value: "award", label: "Premio especial", hint: "Sin votación: lo decides tú y se destapa.", icon: Trophy },
];

const REVEAL_LABEL: Record<RevealStyle, string> = {
  eliminate: "Uno a uno",
  podium: "Podio",
  direct: "Directo",
};

type Draft = GalaSlideInput & { id?: string };

const emptyDraft = (kind: SlideKind = "text"): Draft => ({
  kind,
  title: "",
  body: "",
  folderId: null,
  imageId: null,
  winnerName: "",
});

export function GalaEditor({ items, folders }: { items: Item[]; folders: Folder[] }) {
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);

  function move(item: Item, direction: -1 | 1) {
    startTransition(async () => {
      const result = await moveGalaItem({ type: item.type, id: item.id }, direction);
      if (!result.ok) toast.error(result.error);
    });
  }

  function remove(item: Extract<Item, { type: "slide" }>) {
    if (!window.confirm(`¿Borrar la diapositiva «${item.title}»?`)) return;
    startTransition(async () => {
      const result = await deleteGalaSlide(item.id);
      if (result.ok) toast.success("Diapositiva borrada");
      else toast.error(result.error);
    });
  }

  function save(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setError(null);
    startTransition(async () => {
      const result = await saveGalaSlide(draft);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(draft.id ? "Diapositiva guardada" : "Diapositiva añadida al final de la gala");
      setDraft(null);
    });
  }

  const categoryCount = items.filter((i) => i.type === "category").length;

  return (
    <>
      <SubBand
        left={
          <Link href="/creacion" className="inline-flex items-center gap-2 hover:underline hover:underline-offset-4">
            <ArrowLeft size={18} strokeWidth={2.5} aria-hidden />
            Creación
          </Link>
        }
        right={<span>{plural(items.length, "elemento", "elementos")}</span>}
      />
      <div className="mx-auto max-w-[900px] px-4 pb-20 sm:px-6">
        <h1 className="title-serif mt-12 text-[clamp(40px,6vw,64.5px)] leading-[1.05] md:mt-16">
          Orden de la gala
        </h1>
        <p className="mt-4 max-w-[62ch] text-[18px] text-fg-mute">
          El orden en que se entregan los premios, distinto del de la zona de
          votación. Mete entre medias diapositivas tuyas: textos, pases de
          fotos o premios especiales que decides tú.
        </p>

        <ol className="mt-8 space-y-2">
          <FixedRow label="Portada" />
          {items.map((item, i) => (
            <li key={`${item.type}-${item.id}`} className="flex items-center gap-3 rounded-md bg-surface p-3 sm:p-4">
              <span className="w-7 shrink-0 text-right font-serif text-[22px] text-primary tabular">
                {i + 1}
              </span>
              <div className="min-w-0 flex-1">
                {item.type === "category" ? (
                  <>
                    <p className="truncate text-[17px] font-extrabold text-fg uppercase">{item.title}</p>
                    <p className="mt-0.5 text-[14px] text-fg-mute">
                      {item.nomineeCount === 0
                        ? "Sin nominados: no sale en la gala"
                        : [
                            plural(item.nomineeCount, "nominado", "nominados"),
                            REVEAL_LABEL[item.revealStyle],
                            item.liveVote ? "Votación en directo" : null,
                            item.hideVotes ? "Votos ocultos" : null,
                            item.presenter ? `Entrega: ${item.presenter}` : null,
                          ]
                            .filter(Boolean)
                            .join(". ")}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="text-[13px] font-extrabold tracking-[0.06em] text-primary uppercase">
                      {KINDS.find((k) => k.value === item.kind)?.label}
                    </p>
                    <p className="truncate text-[17px] font-bold text-fg">{item.title}</p>
                    {item.kind === "award" && (
                      <p className="mt-0.5 text-[14px] text-fg-mute">Se lo lleva {item.winnerName}</p>
                    )}
                    {item.kind === "photos" && (
                      <p className="mt-0.5 text-[14px] text-fg-mute">
                        {folders.find((f) => f.id === item.folderId)?.name ?? "Fotos al azar de todo el álbum"}
                      </p>
                    )}
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  className="btn btn-outline btn-icon"
                  onClick={() => move(item, -1)}
                  disabled={pending || i === 0}
                  aria-label={`Adelantar «${item.title}»`}
                  title="Antes"
                >
                  <ArrowUp size={18} aria-hidden />
                </button>
                <button
                  type="button"
                  className="btn btn-outline btn-icon"
                  onClick={() => move(item, 1)}
                  disabled={pending || i === items.length - 1}
                  aria-label={`Retrasar «${item.title}»`}
                  title="Después"
                >
                  <ArrowDown size={18} aria-hidden />
                </button>
                {item.type === "category" ? (
                  <Link
                    href={`/creacion/categorias/${item.id}`}
                    className="btn btn-outline btn-icon"
                    aria-label={`Editar «${item.title}»`}
                    title="Editar"
                  >
                    <Pencil size={18} aria-hidden />
                  </Link>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline btn-icon"
                      onClick={() => {
                        setError(null);
                        setDraft({
                          id: item.id,
                          kind: item.kind,
                          title: item.title,
                          body: item.body,
                          folderId: item.folderId,
                          imageId: item.imageId,
                          winnerName: item.winnerName,
                        });
                      }}
                      aria-label={`Editar «${item.title}»`}
                      title="Editar"
                    >
                      <Pencil size={18} aria-hidden />
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-icon text-error"
                      onClick={() => remove(item)}
                      disabled={pending}
                      aria-label={`Borrar «${item.title}»`}
                      title="Borrar"
                    >
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
          {categoryCount > 0 && <FixedRow label="Palmarés con todos los ganadores" />}
          <FixedRow label="La porra (si alguien jugó) y despedida" />
        </ol>

        {!draft && (
          <button
            type="button"
            className="btn btn-secondary btn-lg mt-6 w-full"
            onClick={() => {
              setError(null);
              setDraft(emptyDraft());
            }}
          >
            <Plus size={18} strokeWidth={2.5} aria-hidden />
            Añadir diapositiva
          </button>
        )}

        {draft && (
          <form onSubmit={save} className="mt-8 rounded-md border-2 border-primary bg-surface p-5 sm:p-6">
            <h2 className="text-[24px] leading-none font-extrabold uppercase">
              {draft.id ? "Editar diapositiva" : "Nueva diapositiva"}
            </h2>

            <fieldset className="mt-5">
              <legend className="label">Tipo</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {KINDS.map((k) => (
                  <label
                    key={k.value}
                    className={`flex cursor-pointer flex-col gap-1 rounded-md border-2 p-3 transition-colors duration-150 ${
                      draft.kind === k.value ? "border-primary bg-surface-deep" : "border-slate"
                    }`}
                  >
                    <span className="flex items-center gap-2 font-bold text-fg">
                      <input
                        type="radio"
                        name="slide-kind"
                        value={k.value}
                        checked={draft.kind === k.value}
                        onChange={() => setDraft({ ...draft, kind: k.value })}
                        className="accent-(--color-primary)"
                      />
                      <k.icon size={16} aria-hidden />
                      {k.label}
                    </span>
                    <span className="text-[14px] text-fg-mute">{k.hint}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_180px]">
              <div className="space-y-4">
                <div>
                  <label htmlFor="slide-title" className="label">
                    {draft.kind === "award" ? "Nombre del premio" : "Título"}
                  </label>
                  <input
                    id="slide-title"
                    className="field"
                    value={draft.title}
                    onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    placeholder={
                      draft.kind === "award"
                        ? "Premio a toda una vida"
                        : draft.kind === "photos"
                          ? "El año en fotos"
                          : "Brindis"
                    }
                    maxLength={100}
                    required
                  />
                </div>
                {draft.kind === "award" && (
                  <div>
                    <label htmlFor="slide-winner" className="label">
                      Quién se lo lleva
                    </label>
                    <input
                      id="slide-winner"
                      className="field"
                      value={draft.winnerName}
                      onChange={(e) => setDraft({ ...draft, winnerName: e.target.value })}
                      maxLength={80}
                      required
                    />
                    <p className="mt-1.5 text-[14px] text-fg-mute">
                      Nadie lo ve hasta que lo destapes en la gala.
                    </p>
                  </div>
                )}
                {draft.kind === "photos" && (
                  <div>
                    <label htmlFor="slide-folder" className="label">
                      Carpeta
                    </label>
                    <select
                      id="slide-folder"
                      className="field"
                      value={draft.folderId ?? ""}
                      onChange={(e) => setDraft({ ...draft, folderId: e.target.value || null })}
                    >
                      <option value="">Fotos al azar de todo el álbum</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[14px] text-fg-mute">Salen hasta 40 fotos.</p>
                  </div>
                )}
                <div>
                  <label htmlFor="slide-body" className="label">
                    Texto
                  </label>
                  <textarea
                    id="slide-body"
                    className="field"
                    rows={3}
                    value={draft.body}
                    onChange={(e) => setDraft({ ...draft, body: e.target.value })}
                    placeholder="Opcional"
                    maxLength={600}
                  />
                </div>
              </div>
              {draft.kind !== "photos" && (
                <div>
                  <span className="label">Foto</span>
                  <ImageInput
                    value={draft.imageId ?? null}
                    onChange={(imageId) => setDraft({ ...draft, imageId })}
                    label="Subir foto"
                  />
                  <p className="mt-1.5 text-[14px] text-fg-mute">Opcional.</p>
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="mt-4 text-[15px] font-bold text-error">
                {error}
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button type="button" className="btn btn-ghost" onClick={() => setDraft(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={pending}>
                {pending ? "Guardando…" : draft.id ? "Guardar" : "Añadir a la gala"}
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

function FixedRow({ label }: { label: string }) {
  return (
    <li className="flex items-center gap-3 rounded-md border border-dashed border-slate px-4 py-3 text-[15px] text-fg-mute">
      <span className="w-7 shrink-0" aria-hidden />
      {label}
    </li>
  );
}
