"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarRange,
  Clapperboard,
  CircleHelp,
  Hourglass,
  Copy,
  Images,
  LayoutTemplate,
  Pencil,
  Plus,
  Trash2,
  Trophy,
  Type,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  deleteGalaSlide,
  type GalaSlideInput,
  moveGalaItem,
  saveGalaSlide,
} from "@/app/actions/admin";
import { createDesignSlide, duplicateDesignSlide } from "@/app/actions/design";
import { DesignThumb } from "@/components/design/design-view";
import { TEMPLATES } from "@/lib/design-templates";
import { SubBand } from "@/components/sub-band";
import type { DesignDoc } from "@/lib/design";
import { plural } from "@/lib/format";
import { FIXED_HINT, FIXED_KEYS, FIXED_TITLE } from "@/lib/design-fields";
import type { AlbumPerson, QuizSpec, RevealStyle, ShowDesigns } from "@/lib/types";
import { ImageInput } from "../categorias/image-input";
import { type EditorSong, MusicLibrary, SongSelect } from "./music";

type SlideKind = "text" | "photos" | "award" | "year" | "design" | "trailer" | "quiz" | "capsule";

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
      songId: string | null;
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
      winnerUserId: string | null;
      songId: string | null;
      design: DesignDoc | null;
      quiz: QuizSpec | null;
    };

type Folder = { id: string; name: string };

const KINDS: { value: SlideKind; label: string; hint: string; icon: typeof Type }[] = [
  {
    value: "design",
    label: "Diapositiva libre",
    hint: "Diséñala tú: textos, fotos, formas y emojis donde quieras.",
    icon: LayoutTemplate,
  },
  { value: "text", label: "Texto", hint: "Un brindis, un aviso, una pausa.", icon: Type },
  { value: "photos", label: "Pase de fotos", hint: "Fotos de una carpeta del álbum, una tras otra.", icon: Images },
  { value: "award", label: "Premio especial", hint: "Sin votación: lo decides tú y se destapa.", icon: Trophy },
  {
    value: "year",
    label: "El año en un minuto",
    hint: "Montaje automático con las fotos del álbum, mes a mes.",
    icon: CalendarRange,
  },
  {
    value: "trailer",
    label: "Tráiler de la gala",
    hint: "Vídeo de un minuto que se monta solo al ritmo de la canción. Ponlo al principio.",
    icon: Clapperboard,
  },
  {
    value: "quiz",
    label: "Pregunta del quiz",
    hint: "Todos responden desde el móvil a contrarreloj. Cuanto antes aciertas, más puntos.",
    icon: CircleHelp,
  },
  {
    value: "capsule",
    label: "Cápsula del tiempo",
    hint: "Cada uno escribe qué pasará el año que viene. Se abre sola en la próxima gala.",
    icon: Hourglass,
  },
];

const QUIZ_SECONDS = [10, 15, 20, 30, 45, 60];
const emptyQuiz = (): QuizSpec => ({ answers: ["", ""], correct: 0, seconds: 20 });

const REVEAL_LABEL: Record<RevealStyle, string> = {
  eliminate: "Uno a uno",
  podium: "Podio",
  direct: "Directo",
};

type Draft = Omit<GalaSlideInput, "kind"> & { id?: string; kind: SlideKind };

const emptyDraft = (kind: SlideKind = "design"): Draft => ({
  kind,
  title: "",
  body: "",
  folderId: null,
  imageId: null,
  winnerName: "",
  winnerUserId: null,
  quiz: null,
});

export function GalaEditor({
  items,
  folders,
  songs,
  people,
  lobbySongId,
  creditsSongId,
  usedBytes,
  songBytes,
  designs,
}: {
  items: Item[];
  folders: Folder[];
  songs: EditorSong[];
  people: AlbumPerson[];
  lobbySongId: string | null;
  creditsSongId: string | null;
  usedBytes: number;
  songBytes: number;
  designs: ShowDesigns;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [template, setTemplate] = useState("blank");
  // Miniaturas de las plantillas (se crean una vez, solo en el navegador).
  const [previews] = useState(() => TEMPLATES.map((t) => ({ id: t.id, name: t.name, doc: t.build("") })));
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
      if (draft.kind === "design") {
        const created = await createDesignSlide(draft.title, template);
        if (!created.ok) {
          setError(created.error);
          return;
        }
        router.push(`/creacion/gala/diapositiva/${created.id}`);
        return;
      }
      const result = await saveGalaSlide({ ...draft, kind: draft.kind });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(draft.id ? "Diapositiva guardada" : "Diapositiva añadida al final de la gala");
      setDraft(null);
    });
  }

  function duplicate(item: Extract<Item, { type: "slide" }>) {
    startTransition(async () => {
      const result = await duplicateDesignSlide(item.id);
      if (result.ok) toast.success("Diapositiva duplicada al final de la gala");
      else toast.error(result.error);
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
          votación. Mete entre medias diapositivas tuyas: diapositivas libres
          que diseñas como en PowerPoint, textos, pases de fotos, el año en un
          minuto o premios especiales que decides tú.
        </p>

        <MusicLibrary songs={songs} usedBytes={usedBytes} songBytes={songBytes} />

        <section className="mt-10" aria-labelledby="fixed-designs">
          <h2 id="fixed-designs" className="text-[24px] leading-none font-extrabold uppercase">
            Diapositivas fijas
          </h2>
          <p className="mt-2 max-w-[62ch] text-[16px] text-fg-mute">
            Salen solas, pero puedes diseñarlas a tu gusto. Los nominados, el sobre y los resultados
            siguen siendo automáticos.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {FIXED_KEYS.map((key) => {
              const doc = designs[key];
              return (
                <Link
                  key={key}
                  href={`/creacion/gala/especial/${key}`}
                  className="group rounded-md bg-surface p-2 hover:bg-surface-deep"
                >
                  {doc ? (
                    <DesignThumb doc={doc} className="pointer-events-none rounded-sm" />
                  ) : (
                    <span className="grid aspect-video place-items-center rounded-sm border-2 border-dashed border-slate text-[14px] font-bold text-fg-mute">
                      Automática
                    </span>
                  )}
                  <span className="mt-2 flex items-center justify-between gap-2 px-1">
                    <span className="font-bold text-fg">{FIXED_TITLE[key]}</span>
                    <span className="inline-flex items-center gap-1 text-[13px] font-bold text-primary group-hover:underline">
                      <Pencil size={14} aria-hidden />
                      {doc ? "Editar" : "Diseñar"}
                    </span>
                  </span>
                  <span className="mt-1 block px-1 text-[13px] leading-snug text-fg-mute">{FIXED_HINT[key]}</span>
                </Link>
              );
            })}
          </div>
        </section>

        <ol className="mt-8 space-y-2">
          <FixedRow label="Sala de espera (en directo) y portada">
            <SongSelect target={{ type: "lobby" }} value={lobbySongId} songs={songs} label="Música" />
          </FixedRow>
          {items.map((item, i) => (
            <li key={`${item.type}-${item.id}`} className="flex items-center gap-3 rounded-md bg-surface p-3 sm:p-4">
              <span className="w-7 shrink-0 text-right font-serif text-[22px] text-primary tabular">
                {i + 1}
              </span>
              {item.type === "slide" && item.kind === "design" && item.design && (
                <Link
                  href={`/creacion/gala/diapositiva/${item.id}`}
                  className="hidden w-36 shrink-0 overflow-hidden rounded-sm sm:block"
                  aria-label={`Abrir «${item.title}» en el editor`}
                  tabIndex={-1}
                >
                  <DesignThumb doc={item.design} />
                </Link>
              )}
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
                    {item.nomineeCount > 0 && (
                      <SongSelect
                        target={{ type: "category", id: item.id }}
                        value={item.songId}
                        songs={songs}
                        label="Canción del ganador"
                      />
                    )}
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
                    {item.kind === "trailer" && (
                      <p className="mt-0.5 text-[14px] text-fg-mute">
                        {folders.find((f) => f.id === item.folderId)?.name ?? "Todo el álbum"}, nominados y frases
                      </p>
                    )}
                    {item.kind === "year" && (
                      <p className="mt-0.5 text-[14px] text-fg-mute">
                        {folders.find((f) => f.id === item.folderId)?.name ?? "Todo el álbum"}, mes a mes
                      </p>
                    )}
                    <SongSelect
                      target={{ type: "slide", id: item.id }}
                      value={item.songId}
                      songs={songs}
                      label={item.kind === "award" ? "Al destapar" : "Música"}
                    />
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
                ) : item.kind === "design" ? (
                  <>
                    <Link
                      href={`/creacion/gala/diapositiva/${item.id}`}
                      className="btn btn-outline btn-icon"
                      aria-label={`Editar «${item.title}»`}
                      title="Editar"
                    >
                      <Pencil size={18} aria-hidden />
                    </Link>
                    <button
                      type="button"
                      className="btn btn-outline btn-icon"
                      onClick={() => duplicate(item)}
                      disabled={pending}
                      aria-label={`Duplicar «${item.title}»`}
                      title="Duplicar"
                    >
                      <Copy size={18} aria-hidden />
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
                          winnerUserId: item.winnerUserId,
                          quiz: item.quiz,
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
          <FixedRow label="La porra (si alguien jugó)" />
          <FixedRow label="Créditos finales y despedida">
            <SongSelect target={{ type: "credits" }} value={creditsSongId} songs={songs} label="Música" />
          </FixedRow>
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
              <div className="grid gap-2 sm:grid-cols-2">
                {KINDS.filter((k) => !(draft.id && k.value === "design")).map((k) => (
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
                        onChange={() =>
                          setDraft({ ...draft, kind: k.value, quiz: k.value === "quiz" ? (draft.quiz ?? emptyQuiz()) : draft.quiz })
                        }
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
                    {draft.kind === "award"
                      ? "Nombre del premio"
                      : draft.kind === "quiz"
                        ? "Pregunta"
                        : draft.kind === "design"
                        ? "Nombre (lo ves tú en el guion y en el mando)"
                        : "Título"}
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
                          ? "Las mejores fotos"
                          : draft.kind === "year"
                            ? "El año en un minuto"
                            : draft.kind === "trailer"
                              ? "Esta noche"
                              : draft.kind === "quiz"
                                ? "¿Quién llegó tarde a más cenas?"
                                : draft.kind === "capsule"
                                  ? "La cápsula del tiempo"
                            : draft.kind === "design"
                              ? "La frase del año"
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
                    <div className="grid gap-2 sm:grid-cols-2">
                      <input
                        id="slide-winner"
                        className="field"
                        value={draft.winnerName}
                        onChange={(e) => setDraft({ ...draft, winnerName: e.target.value })}
                        maxLength={80}
                        required
                      />
                      <select
                        className="field"
                        aria-label="Quién es"
                        value={draft.winnerUserId ?? ""}
                        onChange={(e) => {
                          const person = people.find((p) => p.id === e.target.value);
                          const previous = people.find((p) => p.id === draft.winnerUserId);
                          const keepName = draft.winnerName && draft.winnerName !== previous?.displayName;
                          setDraft({
                            ...draft,
                            winnerUserId: person?.id ?? null,
                            winnerName: person && !keepName ? person.displayName : draft.winnerName,
                          });
                        }}
                      >
                        <option value="">Alguien de fuera (sin cuenta)</option>
                        {people.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="mt-1.5 text-[14px] text-fg-mute">
                      Nadie lo ve hasta que lo destapes en la gala. Si es alguien del grupo, cuenta
                      para su salón de la fama.
                    </p>
                  </div>
                )}
                {(draft.kind === "photos" || draft.kind === "year" || draft.kind === "trailer") && (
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
                      <option value="">
                        {draft.kind === "photos" ? "Fotos al azar de todo el álbum" : "Todo el álbum"}
                      </option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-[14px] text-fg-mute">
                      {draft.kind === "year"
                        ? "Los últimos 12 meses con fotos, hasta 6 por mes, por orden de fecha."
                        : draft.kind === "trailer"
                          ? "Hasta 40 fotos al azar, con los nominados y sus frases. Elige su canción en la lista: los cortes siguen su ritmo."
                          : "Salen hasta 40 fotos."}
                    </p>
                  </div>
                )}
                {draft.kind === "quiz" && draft.quiz && (
                  <QuizFields quiz={draft.quiz} onChange={(quiz) => setDraft({ ...draft, quiz })} />
                )}
                {draft.kind === "capsule" && (
                  <p className="text-[14px] text-fg-mute">
                    Con esta diapositiva en pantalla, cada uno escribe desde el móvil una predicción para el
                    año que viene. Nadie las ve, ni tú. Al cerrar la edición quedan selladas y se abren
                    solas al principio de la próxima gala, una por clic.
                  </p>
                )}
                {draft.kind !== "design" && draft.kind !== "trailer" && draft.kind !== "quiz" && draft.kind !== "capsule" && (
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
                )}
              </div>
              {draft.kind === "design" && (
                <fieldset className="sm:col-span-2">
                  <legend className="label">Empezar desde</legend>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {previews.map((t) => (
                      <label
                        key={t.id}
                        className={`cursor-pointer rounded-md border-2 p-1.5 transition-colors duration-150 ${
                          template === t.id ? "border-primary bg-surface-deep" : "border-slate"
                        }`}
                      >
                        <input
                          type="radio"
                          name="slide-template"
                          value={t.id}
                          checked={template === t.id}
                          onChange={() => setTemplate(t.id)}
                          className="sr-only"
                        />
                        <DesignThumb doc={t.doc} className="pointer-events-none rounded-sm" />
                        <span className="mt-1 block text-[14px] font-bold text-fg">{t.name}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {draft.kind !== "photos" && draft.kind !== "year" && draft.kind !== "design" && draft.kind !== "trailer" && draft.kind !== "capsule" && (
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
                {pending
                  ? "Guardando…"
                  : draft.id
                    ? "Guardar"
                    : draft.kind === "design"
                      ? "Crear y abrir el editor"
                      : "Añadir a la gala"}
              </button>
            </div>
          </form>
        )}
      </div>
    </>
  );
}

function FixedRow({ label, children }: { label: string; children?: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3 rounded-md border border-dashed border-slate px-4 py-3 text-[15px] text-fg-mute">
      <span className="w-7 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        {label}
        {children}
      </div>
    </li>
  );
}

/** Respuestas del quiz: de 2 a 4, la buena marcada y el tiempo para contestar. */
function QuizFields({ quiz, onChange }: { quiz: QuizSpec; onChange: (quiz: QuizSpec) => void }) {
  function setAnswer(i: number, text: string) {
    onChange({ ...quiz, answers: quiz.answers.map((a, k) => (k === i ? text : a)) });
  }
  function removeAnswer(i: number) {
    const answers = quiz.answers.filter((_, k) => k !== i);
    const correct = quiz.correct === i ? 0 : quiz.correct > i ? quiz.correct - 1 : quiz.correct;
    onChange({ ...quiz, answers, correct });
  }
  return (
    <>
      <fieldset>
        <legend className="label">Respuestas (marca la buena)</legend>
        <ul className="space-y-2">
          {quiz.answers.map((answer, i) => (
            <li key={i} className="flex items-center gap-2">
              <input
                type="radio"
                name="quiz-correct"
                checked={quiz.correct === i}
                onChange={() => onChange({ ...quiz, correct: i })}
                aria-label={`La respuesta ${i + 1} es la buena`}
                className="size-5 shrink-0 accent-(--color-primary)"
              />
              <span aria-hidden className={`quiz-dot quiz-${i}`} />
              <input
                className="field"
                value={answer}
                maxLength={60}
                required
                onChange={(e) => setAnswer(i, e.target.value)}
                aria-label={`Respuesta ${i + 1}`}
                placeholder={`Respuesta ${i + 1}`}
              />
              {quiz.answers.length > 2 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-icon shrink-0"
                  onClick={() => removeAnswer(i)}
                  aria-label={`Quitar la respuesta ${i + 1}`}
                >
                  <Trash2 size={16} aria-hidden />
                </button>
              )}
            </li>
          ))}
        </ul>
        {quiz.answers.length < 4 && (
          <button
            type="button"
            className="btn btn-outline btn-sm mt-2"
            onClick={() => onChange({ ...quiz, answers: [...quiz.answers, ""] })}
          >
            Añadir respuesta
          </button>
        )}
      </fieldset>
      <div>
        <label htmlFor="quiz-seconds" className="label">
          Tiempo para responder
        </label>
        <select
          id="quiz-seconds"
          className="field"
          value={quiz.seconds}
          onChange={(e) => onChange({ ...quiz, seconds: Number(e.target.value) })}
        >
          {QUIZ_SECONDS.map((s) => (
            <option key={s} value={s}>
              {s} segundos
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-[14px] text-fg-mute">
          La pregunta sale en la pantalla grande y en los móviles. Al pasar, se destapa la buena y la
          clasificación.
        </p>
      </div>
    </>
  );
}
