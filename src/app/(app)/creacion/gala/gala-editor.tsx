"use client";

import {
  CalendarRange,
  Flag,
  LayoutGrid,
  List,
  Medal,
  PartyPopper,
  Ticket,
  GripVertical,
  LayoutList,
  ListCollapse,
  ListPlus,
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
import { Reorder, useDragControls } from "motion/react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  deleteGalaSlide,
  type GalaSlideInput,
  reorderGala,
  saveGalaSlide,
} from "@/app/actions/admin";
import { createDesignSlide, duplicateDesignSlide } from "@/app/actions/design";
import { DesignThumb } from "@/components/design/design-view";
import { TEMPLATES } from "@/lib/design-templates";
import type { DesignDoc } from "@/lib/design";
import { plural } from "@/lib/format";
import { FIXED_HINT, FIXED_KEYS, FIXED_TITLE } from "@/lib/design-fields";
import type { AlbumPerson, QuizSpec, RevealStyle, ShowDesigns } from "@/lib/types";
import { ImageInput } from "../categorias/image-input";
import { type EditorSong, MusicLibrary, SongSelect, SoundPanel } from "./music";
import { type BoardCard, type FixedCard, GuionBoard } from "./guion-board";
import { categoryFields } from "@/lib/design-fields";
import type { SoundMix } from "@/lib/types";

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
      tier?: string;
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
  mix,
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
  mix: SoundMix;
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

  const [tab, setTab] = useState<"guion" | "musica" | "fijas">("guion");
  const [detailed, setDetailed] = useState(false);
  // Tablero (tarjetas con flechas, por defecto) o lista.
  const [view, setView] = useState<"board" | "list">("board");
  // Dónde va la diapositiva nueva: null, al final; si no, el puesto (0 = el primero).
  const [insertAt, setInsertAt] = useState<number | null>(null);
  const formRef = useRef<HTMLFormElement>(null);

  // Orden local: se mueve al instante al arrastrar y se guarda al soltar.
  const [order, setOrder] = useState(items);
  const [seen, setSeen] = useState(items);
  if (seen !== items) {
    setSeen(items);
    setOrder(items);
  }
  const orderRef = useRef(order);
  useEffect(() => {
    orderRef.current = order;
  });

  function commit(next: Item[]) {
    const key = (x: Item) => `${x.type}:${x.id}`;
    if (next.map(key).join() === items.map(key).join()) return;
    startTransition(async () => {
      const result = await reorderGala(next.map((x) => ({ type: x.type, id: x.id })));
      if (!result.ok) {
        toast.error(result.error);
        setOrder(items);
      }
    });
  }

  /** Con el teclado (flechas sobre el asa): sube o baja un puesto y se guarda. */
  function nudge(i: number, by: -1 | 1) {
    const j = i + by;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
    commit(next);
  }

  /** Del tablero: mueve una tarjeta a otro puesto y lo guarda. */
  function moveTo(from: number, to: number) {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setOrder(next);
    commit(next);
  }

  function openSlide(item: Extract<Item, { type: "slide" }>) {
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
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  }

  const categoryTotal = order.filter((x) => x.type === "category").length;
  const categoryIds = order.filter((x) => x.type === "category").map((x) => x.id);
  const cards: BoardCard[] = order.map((item) => {
    if (item.type === "category") {
      const categoryIndex = categoryIds.indexOf(item.id);
      return {
        key: `category-${item.id}`,
        title: item.title,
        label: item.tier === "main" ? "Premio principal · siempre al final" : "Premio",
        subtitle:
          item.nomineeCount === 0
            ? "Sin nominados: no sale"
            : `${plural(item.nomineeCount, "nominado", "nominados")}, ${REVEAL_LABEL[item.revealStyle].toLowerCase()}`,
        icon: Trophy,
        doc: designs.category,
        fields: designs.category
          ? categoryFields(
              { title: item.title, description: "", nominees: item.nomineeCount, presenter: item.presenter, image: null, background: null },
              categoryIndex,
              categoryTotal,
              "",
            )
          : null,
        href: `/creacion/categorias/${item.id}`,
      };
    }
    const kind = KINDS.find((k) => k.value === item.kind);
    const folder = folders.find((f) => f.id === item.folderId)?.name;
    return {
      key: `slide-${item.id}`,
      title: item.title,
      label: kind?.label ?? "Diapositiva",
      subtitle:
        item.kind === "award"
          ? `Se lo lleva ${item.winnerName}`
          : item.kind === "photos" || item.kind === "trailer" || item.kind === "year"
            ? (folder ?? "Todo el álbum")
            : "",
      icon: kind?.icon ?? LayoutTemplate,
      doc: item.kind === "design" ? item.design : null,
      fields: null,
      href: item.kind === "design" ? `/creacion/gala/diapositiva/${item.id}` : null,
      onOpen: item.kind === "design" ? undefined : () => openSlide(item),
      onDuplicate: item.kind === "design" ? () => duplicate(item) : undefined,
      onRemove: () => remove(item),
    };
  });
  const startCards: FixedCard[] = [
    { key: "intro", title: "Sala de espera y portada", subtitle: "Mientras la gente entra", icon: Ticket, href: "/creacion/gala/especial/intro" },
  ];
  const endCards: FixedCard[] = [
    ...(categoryTotal > 0
      ? [{ key: "final", title: "Palmarés", subtitle: "Todos los ganadores", icon: Medal, href: null }]
      : []),
    { key: "porra", title: "La porra", subtitle: "Si alguien jugó", icon: PartyPopper, href: null },
    { key: "credits", title: "Créditos y despedida", subtitle: "Coñas, patrocinadores…", icon: Flag, href: "/creacion/gala/creditos" },
  ];

  function addAt(index: number | null) {
    setError(null);
    setInsertAt(index);
    setDraft(emptyDraft());
    setTab("guion");
    window.setTimeout(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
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
        const created = await createDesignSlide(draft.title, template, draft.id ? null : insertAt);
        if (!created.ok) {
          setError(created.error);
          return;
        }
        router.push(`/creacion/gala/diapositiva/${created.id}`);
        return;
      }
      const result = await saveGalaSlide({ ...draft, kind: draft.kind }, draft.id ? null : insertAt);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(
        draft.id ? "Diapositiva guardada" : insertAt === null ? "Diapositiva añadida al final de la gala" : "Diapositiva añadida a la gala",
      );
      setDraft(null);
    });
  }

  function duplicate(item: Extract<Item, { type: "slide" }>) {
    startTransition(async () => {
      const result = await duplicateDesignSlide(item.id);
      if (result.ok) toast.success("Diapositiva duplicada justo después");
      else toast.error(result.error);
    });
  }

  const categoryCount = items.filter((i) => i.type === "category").length;

  return (
    <>
      <div className="pb-20">
        <div role="tablist" aria-label="Partes de la gala" className="flex flex-wrap gap-1 rounded-md bg-surface p-1">
          {(
            [
              ["guion", "Guion"],
              ["musica", "Música y volumen"],
              ["fijas", "Portada, despedida y créditos"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`min-h-11 flex-1 rounded-sm px-4 text-[15px] font-extrabold whitespace-nowrap uppercase transition-colors duration-150 ${
                tab === value ? "bg-primary text-on-primary" : "text-fg-mute hover:text-fg"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "musica" && (
          <>
            <SoundPanel mix={mix} songs={songs} />
            <MusicLibrary songs={songs} usedBytes={usedBytes} songBytes={songBytes} mix={mix} />
          </>
        )}

        {tab === "fijas" && (
          <div className="mt-10 space-y-14">
        <section aria-labelledby="fixed-designs">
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

            <section aria-labelledby="creditos-fijos">
              <h2 id="creditos-fijos" className="text-[24px] leading-none font-extrabold uppercase">
                Créditos finales
              </h2>
              <p className="mt-2 max-w-[62ch] text-[16px] text-fg-mute">
                Suben al final como en el cine. Añade coñas, patrocinadores con foto o una escena post-créditos.
              </p>
              <Link href="/creacion/gala/creditos" className="btn btn-primary mt-4">
                <Pencil size={16} aria-hidden />
                Editar créditos
              </Link>
            </section>
          </div>
        )}

        {tab === "guion" && (
          <>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-[56ch] text-[15px] text-fg-mute">
            {view === "board" ? (
              <>Así va la gala, de izquierda a derecha. Arrastra una tarjeta para moverla, o usa sus flechas.</>
            ) : (
              <>
                Arrastra desde el asa <GripVertical size={15} className="inline align-[-2px]" aria-label="(asa)" />{" "}
                para cambiar el orden, o pulsa el asa y usa las flechas del teclado.
              </>
            )}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {view === "list" && (
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setDetailed(!detailed)}
                aria-pressed={detailed}
              >
                {detailed ? <ListCollapse size={16} aria-hidden /> : <LayoutList size={16} aria-hidden />}
                {detailed ? "Vista compacta" : "Ver detalles y música"}
              </button>
            )}
            <div className="flex rounded-md bg-surface p-1" role="group" aria-label="Cómo ver el guion">
              {(
                [
                  ["board", "Tablero", LayoutGrid],
                  ["list", "Lista", List],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={view === value}
                  onClick={() => setView(value)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-sm px-3 text-[13px] font-extrabold uppercase transition-colors duration-150 ${
                    view === value ? "bg-primary text-on-primary" : "text-fg-mute hover:text-fg"
                  }`}
                >
                  <Icon size={15} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {view === "board" && (
          <GuionBoard
            start={startCards}
            cards={cards}
            end={endCards}
            pending={pending}
            onMove={moveTo}
            onAddAt={(i) => addAt(i)}
          />
        )}

        {view === "list" && (
          <>

        <ul className="mt-4 space-y-2" data-compact={detailed ? undefined : ""}>
          <FixedRow label="Sala de espera (en directo) y portada">
            <div className="row-detail">
              <SongSelect target={{ type: "lobby" }} value={lobbySongId} songs={songs} label="Música" />
            </div>
          </FixedRow>
        </ul>
        <Reorder.Group
          as="ol"
          axis="y"
          values={order}
          onReorder={(next: Item[]) => {
            orderRef.current = next;
            setOrder(next);
          }}
          className="mt-2 space-y-2"
          data-compact={detailed ? undefined : ""}
          aria-label="Orden de la gala"
        >
          {order.map((item, i) => (
            <OrderRow
              key={`${item.type}-${item.id}`}
              item={item}
              index={i}
              count={order.length}
              onDrop={() => commit(orderRef.current)}
              onNudge={(by) => nudge(i, by)}
              onAddAfter={() => addAt(i + 1)}
            >
              {item.type === "slide" && item.kind === "design" && item.design && (
                <Link
                  href={`/creacion/gala/diapositiva/${item.id}`}
                  className="row-detail hidden w-36 shrink-0 overflow-hidden rounded-sm sm:block"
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
                    <p className="row-detail mt-0.5 text-[14px] text-fg-mute">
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
                      <div className="row-detail">
                      <SongSelect
                        target={{ type: "category", id: item.id }}
                        value={item.songId}
                        songs={songs}
                        label="Canción del ganador"
                      />
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    <p className="text-[13px] font-extrabold tracking-[0.06em] text-primary uppercase">
                      {KINDS.find((k) => k.value === item.kind)?.label}
                    </p>
                    <p className="truncate text-[17px] font-bold text-fg">{item.title}</p>
                    {item.kind === "award" && (
                      <p className="row-detail mt-0.5 text-[14px] text-fg-mute">Se lo lleva {item.winnerName}</p>
                    )}
                    {item.kind === "photos" && (
                      <p className="row-detail mt-0.5 text-[14px] text-fg-mute">
                        {folders.find((f) => f.id === item.folderId)?.name ?? "Fotos al azar de todo el álbum"}
                      </p>
                    )}
                    {item.kind === "trailer" && (
                      <p className="row-detail mt-0.5 text-[14px] text-fg-mute">
                        {folders.find((f) => f.id === item.folderId)?.name ?? "Todo el álbum"}, nominados y frases
                      </p>
                    )}
                    {item.kind === "year" && (
                      <p className="row-detail mt-0.5 text-[14px] text-fg-mute">
                        {folders.find((f) => f.id === item.folderId)?.name ?? "Todo el álbum"}, mes a mes
                      </p>
                    )}
                    <div className="row-detail">
                      <SongSelect
                        target={{ type: "slide", id: item.id }}
                        value={item.songId}
                        songs={songs}
                        label={item.kind === "award" ? "Al destapar" : "Música"}
                      />
                    </div>
                  </>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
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
            </OrderRow>
          ))}
        </Reorder.Group>
        <ul className="mt-2 space-y-2" data-compact={detailed ? undefined : ""}>
          {categoryCount > 0 && <FixedRow label="Palmarés con todos los ganadores" />}
          <FixedRow label="La porra (si alguien jugó)" />
          <FixedRow label="Créditos finales y despedida">
            <Link
              href="/creacion/gala/creditos"
              className="btn btn-outline btn-sm my-2 flex w-fit"
            >
              <Pencil size={15} aria-hidden />
              Editar créditos: coñas, patrocinadores…
            </Link>
            <div className="row-detail">
              <SongSelect target={{ type: "credits" }} value={creditsSongId} songs={songs} label="Música" />
            </div>
          </FixedRow>
        </ul>
          </>
        )}

        {!draft && (
          <button
            type="button"
            className="btn btn-secondary btn-lg mt-6 w-full"
            onClick={() => addAt(null)}
          >
            <Plus size={18} strokeWidth={2.5} aria-hidden />
            Añadir diapositiva
          </button>
        )}

        {draft && (
          <form
            ref={formRef}
            onSubmit={save}
            className="reveal-down mt-10 scroll-mt-[180px] rounded-md border-2 border-primary bg-surface p-5 sm:p-8"
          >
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

            {!draft.id && (
              <div className="mt-5">
                <label htmlFor="slide-at" className="label">
                  Dónde ponerla
                </label>
                <select
                  id="slide-at"
                  className="field"
                  value={insertAt === null ? "end" : String(insertAt)}
                  onChange={(e) => setInsertAt(e.target.value === "end" ? null : Number(e.target.value))}
                >
                  <option value="end">Al final de la gala</option>
                  <option value="0">Al principio, después de la portada</option>
                  {order.map((x, i) => (
                    <option key={`${x.type}-${x.id}`} value={i + 1}>
                      Después de {i + 1}. {x.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_180px]">
              <div className="max-w-[760px] space-y-5">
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
          </>
        )}
      </div>
    </>
  );
}

/** Una fila del guion: se arrastra desde el asa, o con las flechas del teclado. */
function OrderRow({
  item,
  index,
  count,
  onDrop,
  onNudge,
  onAddAfter,
  children,
}: {
  item: Item;
  index: number;
  count: number;
  onDrop: () => void;
  onNudge: (by: -1 | 1) => void;
  onAddAfter: () => void;
  children: React.ReactNode;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      as="li"
      value={item}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      className="group relative flex items-center gap-2 rounded-md bg-surface p-2 sm:gap-3 sm:p-3"
      whileDrag={{ scale: 1.02, boxShadow: "0 12px 40px 0 rgb(0 0 0 / 0.45)", zIndex: 5 }}
    >
      <button
        type="button"
        className="grid h-11 w-8 shrink-0 cursor-grab touch-none place-items-center rounded-sm text-fg-mute hover:bg-surface-deep hover:text-fg active:cursor-grabbing"
        onPointerDown={(e) => controls.start(e)}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" && index > 0) {
            e.preventDefault();
            onNudge(-1);
          } else if (e.key === "ArrowDown" && index < count - 1) {
            e.preventDefault();
            onNudge(1);
          }
        }}
        aria-label={`Mover «${item.title}», puesto ${index + 1} de ${count}. Usa las flechas arriba y abajo.`}
      >
        <GripVertical size={20} aria-hidden />
      </button>
      <span className="w-7 shrink-0 text-right font-serif text-[22px] text-primary tabular">{index + 1}</span>
      {children}
      <button
        type="button"
        className="btn btn-ghost btn-icon shrink-0"
        onClick={onAddAfter}
        aria-label={`Añadir una diapositiva después de «${item.title}»`}
        title="Añadir después"
      >
        <ListPlus size={18} aria-hidden />
      </button>
    </Reorder.Item>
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
