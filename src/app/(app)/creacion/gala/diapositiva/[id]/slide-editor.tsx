"use client";

// Editor de diapositivas libres, a pantalla completa y al estilo PowerPoint.
import {
  ArrowLeft,
  Check,
  CloudOff,
  Film,
  Image as ImageIcon,
  Keyboard,
  LayoutTemplate,
  LoaderCircle,
  Minus,
  Play,
  Redo2,
  Shapes,
  Smile,
  Timer,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useReducer, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { resetFixedDesign, saveFixedDesign, saveSlideDesign, setGalaOrder } from "@/app/actions/design";
import { AlbumPicker } from "@/components/album-picker";
import { DesignFieldsProvider, DesignThumb, DesignView, FitStage } from "@/components/design/design-view";
import {
  clickSteps,
  countdownDefaults,
  type DesignDoc,
  type DesignElement,
  type DesignFields,
  EMOJIS,
  emojiDefaults,
  type ImageRef,
  imageDefaults,
  type LiveImage,
  MAX_ELEMENTS,
  newElementId,
  SHAPES,
  shapeDefaults,
  textDefaults,
  videoDefaults,
} from "@/lib/design";
import { FIELDS, FIXED_TITLE, type FixedKey, LIVE_IMAGES } from "@/lib/design-fields";
import { TEMPLATES } from "@/lib/design-templates";
import type { GuionItem } from "@/lib/types";
import { compressImage } from "@/lib/image-client";
import { ShapeIcon } from "@/components/design/design-view";
import { EditorCanvas } from "./canvas";
import { SHAPE_LABEL } from "./inspector";
import { cloneEls, editorReducer, initEditor, patchEls, removeEls } from "./editor-state";
import { type ImageChooser, Inspector } from "./inspector";
import { type Clip, MediaDialog } from "./media-dialog";

const SAVE_DELAY = 800;

export function SlideEditor({
  id,
  title: initialTitle,
  design,
  guion,
  clips,
  fixed,
  fields = null,
}: {
  id: string;
  title: string;
  design: DesignDoc;
  guion: GuionItem[];
  clips: Clip[];
  /** Portada, entrada de premio o despedida (en vez de una diapositiva libre). */
  fixed?: { key: FixedKey; exists: boolean };
  /** Valores de muestra de los campos en vivo. */
  fields?: DesignFields | null;
}) {
  const router = useRouter();
  const [state, dispatch] = useReducer(editorReducer, design, initEditor);
  const { doc, sel } = state;
  const [title, setTitle] = useState(initialTitle);
  const [saved, setSaved] = useState({ doc: design, title: initialTitle });
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [menu, setMenu] = useState<"shape" | "emoji" | "template" | "keys" | null>(null);
  const [mediaOpen, setMediaOpen] = useState(false);
  const [templates] = useState(() => TEMPLATES.map((t) => ({ id: t.id, name: t.name, doc: t.build("") })));
  const [preview, setPreview] = useState(false);
  const [imageRequest, setImageRequest] = useState<((ref: ImageRef, ratio: number) => void) | null>(null);
  const [exists, setExists] = useState(fixed?.exists ?? true);
  const [resetting, startReset] = useTransition();
  const clipboard = useRef<DesignElement[]>([]);
  const pastes = useRef(0);

  const dirty = doc !== saved.doc || title !== saved.title;

  /* ───── Guardado automático ───── */

  const save = useEffectEvent(async (nextDoc: DesignDoc, nextTitle: string) => {
    setSaving(true);
    const result = fixed ? await saveFixedDesign(fixed.key, nextDoc) : await saveSlideDesign(id, nextTitle, nextDoc);
    setSaving(false);
    if (result.ok) {
      setExists(true);
      setSaved({ doc: nextDoc, title: nextTitle });
      setSaveError(null);
    } else {
      setSaveError(result.error);
    }
  });

  useEffect(() => {
    if (!dirty) return;
    const timer = window.setTimeout(() => void save(doc, title), SAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [dirty, doc, title]);

  const fixedKey = fixed?.key ?? null;
  // Al salir del editor, lo que quede sin guardar se manda igualmente.
  const latest = useRef({ doc, title, dirty });
  useEffect(() => {
    latest.current = { doc, title, dirty };
  }, [doc, title, dirty]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (latest.current.dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      const last = latest.current;
      if (!last.dirty) return;
      if (fixedKey) void saveFixedDesign(fixedKey, last.doc);
      else void saveSlideDesign(id, last.title, last.doc);
    };
  }, [id, fixedKey]);

  function backToAutomatic() {
    if (!fixed) return;
    if (!window.confirm(`¿Volver a la ${FIXED_TITLE[fixed.key].toLowerCase()} automática? Se borra este diseño.`)) return;
    startReset(async () => {
      latest.current = { ...latest.current, dirty: false };
      const result = await resetFixedDesign(fixed.key);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Vuelve a ser automática");
      router.push("/creacion/gala");
    });
  }

  /* ───── Acciones ───── */

  function add(el: Omit<DesignElement, "id">) {
    if (doc.els.length >= MAX_ELEMENTS) {
      toast.error(`Caben ${MAX_ELEMENTS} elementos por diapositiva.`);
      return;
    }
    const newId = newElementId();
    dispatch({
      type: "change",
      fn: (d) => (d.els.length >= MAX_ELEMENTS ? d : { ...d, els: [...d.els, { ...el, id: newId } as DesignElement] }),
    });
    dispatch({ type: "select", ids: [newId] });
    setMenu(null);
  }

  function duplicate() {
    const picked = doc.els.filter((el) => sel.includes(el.id));
    if (picked.length === 0) return;
    if (doc.els.length + picked.length > MAX_ELEMENTS) toast.error(`Caben ${MAX_ELEMENTS} elementos por diapositiva.`);
    const result = cloneEls(doc, picked);
    dispatch({ type: "change", fn: () => result.doc });
    dispatch({ type: "select", ids: result.ids });
  }

  function remove() {
    if (sel.length === 0) return;
    dispatch({ type: "change", fn: removeEls(sel) });
    setEditing(null);
  }

  function paste() {
    if (clipboard.current.length === 0) return;
    pastes.current += 1;
    const result = cloneEls(doc, clipboard.current, 24 * pastes.current);
    if (result.ids.length < clipboard.current.length) toast.error(`Caben ${MAX_ELEMENTS} elementos por diapositiva.`);
    dispatch({ type: "change", fn: () => result.doc });
    dispatch({ type: "select", ids: result.ids });
  }

  const chooseImage: ImageChooser = (done) => setImageRequest(() => done);

  function addImage() {
    chooseImage((src, ratio) => add(imageDefaults(src, ratio)));
  }

  /* ───── Teclado ───── */

  function applyTemplate(templateId: string) {
    const template = TEMPLATES.find((t) => t.id === templateId);
    if (!template) return;
    const next = template.build(title);
    dispatch({ type: "change", fn: (d) => ({ ...next, notes: d.notes }) });
    dispatch({ type: "select", ids: [] });
    setEditing(null);
    setMenu(null);
    toast("Plantilla puesta. Si no te convence, Ctrl+Z la quita.");
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (preview || imageRequest || mediaOpen) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
    const mod = e.ctrlKey || e.metaKey;
    const key = e.key.toLowerCase();

    if (mod && key === "z") {
      e.preventDefault();
      dispatch({ type: e.shiftKey ? "redo" : "undo" });
    } else if (mod && key === "y") {
      e.preventDefault();
      dispatch({ type: "redo" });
    } else if (mod && key === "d") {
      e.preventDefault();
      duplicate();
    } else if (mod && key === "c") {
      const picked = doc.els.filter((el) => sel.includes(el.id));
      if (picked.length) {
        clipboard.current = picked;
        pastes.current = 0;
      }
    } else if (mod && key === "x") {
      const picked = doc.els.filter((el) => sel.includes(el.id) && !el.locked);
      if (picked.length) {
        clipboard.current = picked;
        pastes.current = -1;
        remove();
      }
    } else if (mod && key === "v") {
      e.preventDefault();
      paste();
    } else if (mod && key === "a") {
      e.preventDefault();
      dispatch({ type: "select", ids: doc.els.filter((el) => !el.locked).map((el) => el.id) });
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove();
    } else if (e.key === "Escape") {
      setMenu(null);
      dispatch({ type: "select", ids: [] });
    } else if (e.key === "Enter" && sel.length === 1) {
      const el = doc.els.find((x) => x.id === sel[0]);
      if (el?.t === "text" && !el.locked) {
        e.preventDefault();
        setEditing(el.id);
      }
    } else if (e.key.startsWith("Arrow") && sel.length) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
      const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
      const movable = doc.els.filter((el) => sel.includes(el.id) && !el.locked).map((el) => el.id);
      dispatch({
        type: "change",
        key: "nudge",
        at: e.timeStamp,
        fn: patchEls(movable, (el) => ({ ...el, x: el.x + dx, y: el.y + dy })),
      });
    }
  });

  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const status = saveError ? (
    <span className="inline-flex items-center gap-1.5 text-error" title={saveError}>
      <CloudOff size={15} aria-hidden />
      <span className="max-w-[28ch] truncate">{saveError}</span>
    </span>
  ) : saving || dirty ? (
    <span className="inline-flex items-center gap-1.5 text-fg-mute">
      <LoaderCircle size={15} className="animate-spin" aria-hidden />
      Guardando…
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-fg-mute">
      <Check size={15} aria-hidden />
      Guardado
    </span>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg text-fg">
      {/* En pantallas pequeñas no se puede editar */}
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center lg:hidden">
        <p className="max-w-[36ch] text-[18px] text-fg-mute">
          El editor de diapositivas necesita una pantalla grande. Ábrelo desde el ordenador.
        </p>
        <Link href="/creacion/gala" className="btn btn-outline">
          <ArrowLeft size={18} aria-hidden />
          Volver al orden de la gala
        </Link>
      </div>

      {/* Barra de arriba */}
      <header className="hidden h-14 shrink-0 items-center gap-2 border-b border-slate bg-surface px-3 lg:flex">
        <Link
          href="/creacion/gala"
          className="btn btn-ghost btn-sm"
          aria-label="Volver al orden de la gala"
          title="Volver al orden de la gala"
        >
          <ArrowLeft size={18} aria-hidden />
        </Link>
        {fixed ? (
          <div className="flex items-center gap-2">
            <span className="px-1 text-[15px] font-bold">{FIXED_TITLE[fixed.key]}</span>
            {exists ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={backToAutomatic} disabled={resetting}>
                Volver a la automática
              </button>
            ) : (
              <span className="text-[12px] text-fg-mute">Automática hasta que cambies algo</span>
            )}
          </div>
        ) : (
          <input
            className="field h-9 w-56 px-2 py-0 text-[15px] font-bold"
            aria-label="Nombre de la diapositiva"
            value={title}
            maxLength={100}
            onChange={(e) => setTitle(e.target.value)}
          />
        )}
        <div className="mx-2 h-6 w-px bg-slate" />
        <span className="hidden pr-1 text-[11px] font-extrabold tracking-[0.08em] text-fg-mute uppercase xl:inline">Añadir</span>

        <ToolButton label="Título" onClick={() => add(textDefaults("title"))}>
          <Type size={18} strokeWidth={2.75} aria-hidden />
        </ToolButton>
        <ToolButton label="Texto" onClick={() => add(textDefaults("body"))}>
          <Type size={15} aria-hidden />
        </ToolButton>
        <ToolButton label="Foto" onClick={addImage}>
          <ImageIcon size={17} aria-hidden />
        </ToolButton>
        <div className="relative">
          <ToolButton label="Forma" onClick={() => setMenu(menu === "shape" ? null : "shape")} active={menu === "shape"}>
            <Shapes size={17} aria-hidden />
          </ToolButton>
          {menu === "shape" && (
            <Popover onClose={() => setMenu(null)}>
              <div className="grid w-60 grid-cols-5 gap-1 p-1">
                {SHAPES.map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    title={SHAPE_LABEL[shape]}
                    aria-label={SHAPE_LABEL[shape]}
                    className="grid size-10 place-items-center rounded-sm text-primary transition-colors duration-150 hover:bg-slate"
                    onClick={() => add(shapeDefaults(shape))}
                  >
                    <ShapeIcon shape={shape} size={22} />
                  </button>
                ))}
                <button
                  type="button"
                  title="Línea"
                  aria-label="Línea"
                  className="grid size-10 place-items-center rounded-sm text-primary transition-colors duration-150 hover:bg-slate"
                  onClick={() => add(shapeDefaults("line"))}
                >
                  <Minus size={22} aria-hidden />
                </button>
              </div>
            </Popover>
          )}
        </div>
        <div className="relative">
          <ToolButton label="Emoji" onClick={() => setMenu(menu === "emoji" ? null : "emoji")} active={menu === "emoji"}>
            <Smile size={17} aria-hidden />
          </ToolButton>
          {menu === "emoji" && (
            <Popover onClose={() => setMenu(null)}>
              <div className="grid w-64 grid-cols-6 gap-1 p-1">
                {EMOJIS.map((e) => (
                  <button
                    key={e}
                    type="button"
                    className="grid aspect-square place-items-center rounded-sm text-[22px] hover:bg-slate"
                    onClick={() => add(emojiDefaults(e))}
                    aria-label={`Añadir ${e}`}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </Popover>
          )}
        </div>
        <ToolButton label="Vídeo o GIF" onClick={() => setMediaOpen(true)}>
          <Film size={17} aria-hidden />
        </ToolButton>
        <ToolButton label="Cuenta atrás" onClick={() => add(countdownDefaults())}>
          <Timer size={17} aria-hidden />
        </ToolButton>
        <div className="relative">
          <ToolButton
            label="Plantillas"
            onClick={() => setMenu(menu === "template" ? null : "template")}
            active={menu === "template"}
          >
            <LayoutTemplate size={17} aria-hidden />
          </ToolButton>
          {menu === "template" && (
            <Popover onClose={() => setMenu(null)}>
              <p className="px-2 pt-1 pb-2 text-[12px] text-fg-mute">Cambia la diapositiva entera (se puede deshacer).</p>
              <div className="grid w-[420px] grid-cols-3 gap-2 p-1">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="rounded-sm p-1 text-left hover:bg-slate"
                    onClick={() => applyTemplate(t.id)}
                  >
                    <DesignThumb doc={t.doc} className="pointer-events-none rounded-sm" />
                    <span className="mt-1 block truncate text-[12px] font-bold">{t.name}</span>
                  </button>
                ))}
              </div>
            </Popover>
          )}
        </div>

        <div className="mx-2 h-6 w-px bg-slate" />
        <ToolButton label="Deshacer" shortcut="Ctrl+Z" onClick={() => dispatch({ type: "undo" })} disabled={!state.past.length}>
          <Undo2 size={17} aria-hidden />
        </ToolButton>
        <ToolButton label="Rehacer" shortcut="Ctrl+Y" onClick={() => dispatch({ type: "redo" })} disabled={!state.future.length}>
          <Redo2 size={17} aria-hidden />
        </ToolButton>
        <div className="relative">
          <ToolButton label="Atajos" onClick={() => setMenu(menu === "keys" ? null : "keys")} active={menu === "keys"}>
            <Keyboard size={17} aria-hidden />
          </ToolButton>
          {menu === "keys" && (
            <Popover onClose={() => setMenu(null)}>
              <dl className="grid w-[300px] grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 p-2 text-[13px]">
                {SHORTCUTS.map(([keys, what]) => (
                  <div key={keys} className="contents">
                    <dt className="text-right font-bold whitespace-nowrap text-fg">{keys}</dt>
                    <dd className="text-fg-mute">{what}</dd>
                  </div>
                ))}
              </dl>
            </Popover>
          )}
        </div>

        <div className="ml-auto flex items-center gap-3 text-[13px]">
          <span aria-live="polite">{status}</span>
          <span className="text-fg-mute tabular">
            {doc.els.length}/{MAX_ELEMENTS}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setEditing(null);
              setPreview(true);
            }}
          >
            <Play size={15} aria-hidden />
            Ver a pantalla completa
          </button>
        </div>
      </header>

      <div className="hidden min-h-0 flex-1 lg:flex">
        <GuionRail
          id={id}
          fixedKey={fixedKey}
          items={guion}
          doc={doc}
          title={title}
          onNavigate={(href) => router.push(href)}
        />
        <main className="relative flex min-w-0 flex-1 flex-col">
          <DesignFieldsProvider value={fields}>
            <EditorCanvas doc={doc} sel={sel} dispatch={dispatch} editing={editing} onEdit={setEditing} />
          </DesignFieldsProvider>
          {doc.els.length === 0 && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center p-6">
              <div className="editor-empty pointer-events-auto w-[min(440px,100%)] rounded-md bg-surface/95 p-6 text-center shadow-float backdrop-blur-[20px]">
                <p className="text-[18px] font-extrabold text-fg uppercase">Diapositiva en blanco</p>
                <p className="mt-2 text-[14px] text-fg-mute">
                  Empieza por un título o una foto, o parte de una plantilla y cámbiala a tu gusto.
                </p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => add(textDefaults("title"))}>
                    <Type size={16} strokeWidth={2.75} aria-hidden />
                    Título
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={addImage}>
                    <ImageIcon size={16} aria-hidden />
                    Foto
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => setMenu("template")}>
                    <LayoutTemplate size={16} aria-hidden />
                    Plantillas
                  </button>
                </div>
              </div>
            </div>
          )}
          <p className="shrink-0 bg-[#05090a] px-4 pb-2 text-center text-[12px] text-fg-mute">
            Doble clic en un texto para escribir. Más atajos en el botón «Atajos» de arriba.
          </p>
        </main>
        <aside className="w-[300px] shrink-0 border-l border-slate bg-surface">
          <Inspector
            doc={doc}
            sel={sel}
            dispatch={dispatch}
            chooseImage={chooseImage}
            onDuplicate={duplicate}
            onDelete={remove}
            fields={fixedKey ? FIELDS[fixedKey] : []}
            liveImages={fixedKey ? LIVE_IMAGES[fixedKey] : []}
          />
        </aside>
      </div>

      {preview && <Preview doc={doc} fields={fields} onClose={() => setPreview(false)} />}
      {mediaOpen && (
        <MediaDialog
          clips={clips}
          onClose={() => setMediaOpen(false)}
          onPick={(media, ratio) => {
            setMediaOpen(false);
            add(videoDefaults(media, ratio));
          }}
        />
      )}
      {imageRequest && (
        <ImageDialog
          liveImages={fixedKey ? LIVE_IMAGES[fixedKey] : []}
          onClose={() => setImageRequest(null)}
          onPick={(ref, ratio) => {
            setImageRequest(null);
            imageRequest(ref, ratio);
          }}
        />
      )}
    </div>
  );
}

/* ───── Barra de herramientas ───── */

const SHORTCUTS: [string, string][] = [
  ["Doble clic", "Escribir en un texto"],
  ["Intro", "Escribir en el texto elegido"],
  ["Mayús + clic", "Elegir varios"],
  ["Mayús al estirar", "Mantener la proporción"],
  ["Alt al mover", "Sin imanes"],
  ["Flechas", "Mover 1 px (con Mayús, 10)"],
  ["Ctrl+Z / Ctrl+Y", "Deshacer / rehacer"],
  ["Ctrl+D", "Duplicar"],
  ["Ctrl+C / X / V", "Copiar, cortar y pegar"],
  ["Ctrl+A", "Elegirlo todo"],
  ["Supr", "Borrar"],
  ["Esc", "Soltar lo elegido"],
];

function ToolButton({
  label,
  shortcut,
  onClick,
  children,
  disabled = false,
  active = false,
}: {
  label: string;
  shortcut?: string;
  onClick: () => void;
  children: React.ReactNode;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={shortcut ? `${label} (${shortcut})` : label}
      onClick={onClick}
      disabled={disabled}
      aria-expanded={active || undefined}
      className={`flex h-11 min-w-11 flex-col items-center justify-center gap-1 rounded-sm px-2 text-[11px] leading-none font-bold transition-colors duration-150 disabled:opacity-35 ${
        active ? "bg-slate text-fg" : "text-fg-mute hover:bg-slate hover:text-fg"
      }`}
    >
      {children}
      <span>{label}</span>
    </button>
  );
}

function Popover({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  // Esc cierra el menú; el foco entra en él para seguir con el teclado.
  useEffect(() => {
    ref.current?.querySelector<HTMLElement>("button, a, [tabindex]")?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} aria-hidden />
      <div
        ref={ref}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
        className="editor-popover absolute top-full left-0 z-20 mt-1 max-h-[70vh] min-w-40 overflow-y-auto overscroll-contain rounded-md border border-slate bg-surface p-1 shadow-[0_12px_40px_rgb(0_0_0/0.5)]"
      >
        {children}
      </div>
    </>
  );
}

/* ───── Columna del guion ───── */

function GuionRail({
  id,
  fixedKey,
  items,
  doc,
  title,
  onNavigate,
}: {
  id: string;
  fixedKey: FixedKey | null;
  items: GuionItem[];
  doc: DesignDoc;
  title: string;
  onNavigate: (href: string) => void;
}) {
  const [order, setOrder] = useState(items);
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function drop(targetKey: string) {
    const from = order.findIndex((x) => `${x.type}:${x.id}` === dragging);
    const to = order.findIndex((x) => `${x.type}:${x.id}` === targetKey);
    // Portada y despedida no se mueven, ni nada se pone delante o detrás de ellas.
    if (order[to]?.type === "fixed") {
      setDragging(null);
      setOver(null);
      return;
    }
    setDragging(null);
    setOver(null);
    if (from < 0 || to < 0 || from === to) return;
    const previous = order;
    const next = [...order];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setOrder(next);
    startTransition(async () => {
      const result = await setGalaOrder(
        next.flatMap((x) => (x.type === "fixed" ? [] : [{ type: x.type, id: x.id }])),
      );
      if (!result.ok) {
        setOrder(previous);
        toast.error(result.error);
      }
    });
  }

  return (
    <nav aria-label="Guion de la gala" className="w-[190px] shrink-0 overflow-y-auto overscroll-contain border-r border-slate bg-surface p-2">
      <p className="mb-2 px-1 text-[12px] leading-snug text-fg-mute">
        Arrastra para cambiar el orden. {pending && <LoaderCircle size={12} className="inline animate-spin" aria-label="Guardando orden" />}
      </p>
      <ol className="space-y-2">
        {order.map((item, i) => {
          const key = `${item.type}:${item.id}`;
          const current = fixedKey
            ? (item.type === "fixed" && item.id === fixedKey) || (fixedKey === "category" && item.type === "category")
            : item.type === "slide" && item.id === id;
          const thumbDoc = current ? doc : item.design;
          const label = current && !fixedKey ? title : item.title;
          const movable = item.type !== "fixed";
          return (
            <li
              key={key}
              draggable={movable}
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = "move";
                setDragging(key);
              }}
              onDragEnd={() => {
                setDragging(null);
                setOver(null);
              }}
              onDragOver={(e) => {
                if (!dragging || !movable) return;
                e.preventDefault();
                setOver(key);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(key);
              }}
              className={`flex gap-1.5 rounded-sm ${over === key && dragging !== key ? "outline-2 outline-primary" : ""} ${
                dragging === key ? "opacity-40" : ""
              }`}
            >
              <span className="w-4 shrink-0 pt-0.5 text-right text-[11px] text-fg-mute tabular">{i + 1}</span>
              <div className="min-w-0 flex-1">
                {thumbDoc || item.href ? (
                  <button
                    type="button"
                    className={`block w-full overflow-hidden rounded-sm ${
                      current ? "outline-2 outline-offset-1 outline-primary" : "hover:outline-1 hover:outline-fg-mute"
                    }`}
                    onClick={() => {
                      if (!current && item.href) onNavigate(item.href);
                    }}
                    aria-current={current ? "page" : undefined}
                    aria-label={current ? `${label} (abierta)` : `Abrir ${label}`}
                  >
                    {thumbDoc ? (
                      <DesignThumb doc={thumbDoc} fields={item.fields} className="pointer-events-none" />
                    ) : (
                      <span className="grid aspect-video place-items-center border border-dashed border-slate p-1 text-center text-[10px] leading-tight text-fg-mute">
                        {item.type === "category" ? "Premio (automático)" : `${item.title} (automática)`}
                      </span>
                    )}
                  </button>
                ) : (
                  <div
                    className="grid aspect-video place-items-center rounded-sm border border-dashed border-slate p-1 text-center text-[10px] leading-tight text-fg-mute"
                    title="Esta se genera sola en la gala"
                  >
                    <span className="line-clamp-3">
                      {item.type === "category" ? "Premio" : KIND_NAME[item.kind] ?? "Diapositiva"}
                    </span>
                  </div>
                )}
                <p className={`mt-0.5 truncate text-[11px] ${current ? "font-bold text-fg" : "text-fg-mute"}`}>{label}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const KIND_NAME: Record<string, string> = {
  text: "Texto",
  photos: "Pase de fotos",
  award: "Premio especial",
  year: "El año en un minuto",
  trailer: "Tráiler",
  quiz: "Pregunta del quiz",
  capsule: "Cápsula del tiempo",
};

/* ───── Vista previa ───── */

function Preview({
  doc,
  fields,
  onClose,
}: {
  doc: DesignDoc;
  fields: DesignFields | null;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const clicks = clickSteps(doc).length;
  const [step, setStep] = useState(0);
  const [round, setRound] = useState(0);
  function step1(delta: 1 | -1) {
    if (delta === 1 && step >= clicks) {
      // Al acabar, vuelve a empezar desde el principio.
      setStep(0);
      setRound((r) => r + 1);
      return;
    }
    setStep((s) => Math.max(0, Math.min(clicks, s + delta)));
  }
  const advance = useEffectEvent(step1);
  function exit() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    onClose();
  }
  const close = useEffectEvent(exit);
  useEffect(() => {
    const node = ref.current;
    node?.requestFullscreen?.().catch(() => {});
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
      else if (["ArrowRight", "ArrowDown", " ", "Enter", "PageDown"].includes(e.key)) {
        e.preventDefault();
        advance(1);
      } else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) {
        e.preventDefault();
        advance(-1);
      }
    };
    const onFull = () => {
      if (!document.fullscreenElement) close();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFull);
    };
  }, []);
  return (
    <div ref={ref} className="stage-night fixed inset-0 z-[60] bg-black" onClick={() => step1(1)}>
      <FitStage className="h-full w-full">
        <DesignView key={round} doc={doc} fields={fields} live step={step} muted={false} />
      </FitStage>
      <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-1.5 text-[13px] text-white/80">
        {clicks === 0
          ? "Clic para repetir. Esc para salir."
          : step < clicks
            ? `Clic o flecha: siguiente efecto (${step + 1} de ${clicks}). Esc para salir.`
            : "Clic para repetir desde el principio. Esc para salir."}
      </p>
      <button
        type="button"
        className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-black/60 text-white"
        aria-label="Cerrar la vista previa"
        onClick={(e) => {
          e.stopPropagation();
          exit();
        }}
      >
        <X size={20} aria-hidden />
      </button>
    </div>
  );
}

/* ───── Elegir foto ───── */

function measure(url: string) {
  return new Promise<number>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.naturalWidth / Math.max(1, img.naturalHeight));
    img.onerror = () => resolve(4 / 3);
    img.src = url;
  });
}

function ImageDialog({
  liveImages,
  onPick,
  onClose,
}: {
  liveImages: { name: LiveImage; label: string }[];
  onPick: (ref: ImageRef, ratio: number) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [album, setAlbum] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open && !album) dialog.showModal();
  }, [album]);

  async function upload(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Eso no es una imagen.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const blob = await compressImage(file).catch(() => {
        throw new Error("No se pudo leer la foto. Prueba con un JPG o PNG.");
      });
      const body = new FormData();
      body.append("file", blob, "foto");
      const response = await fetch("/api/images", { method: "POST", body });
      const json = (await response.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!response.ok || !json.id) throw new Error(json.error ?? "No se pudo subir la foto.");
      const local = URL.createObjectURL(blob);
      const ratio = await measure(local);
      URL.revokeObjectURL(local);
      onPick({ kind: "image", id: json.id }, ratio);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo subir la foto.");
      setBusy(false);
    }
  }

  if (album) {
    return (
      <AlbumPicker
        title="Elige una foto del álbum"
        onClose={onClose}
        onPick={async ([photo]) => {
          if (!photo) return onClose();
          const ratio = await measure(`/api/images/${photo.thumbId}`);
          onPick({ kind: "photo", id: photo.id, thumb: photo.thumbId }, ratio);
        }}
      />
    );
  }

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="m-auto w-[min(440px,92vw)] rounded-md border border-slate bg-surface p-6 text-fg backdrop:bg-black/70"
    >
      <h2 className="text-[22px] leading-none font-extrabold uppercase">Añadir foto</h2>
      <div className="mt-5 grid gap-2">
        {liveImages.map((live) => (
          <button
            key={live.name}
            type="button"
            className="btn btn-primary"
            onClick={() => onPick({ kind: "live", name: live.name }, live.name === "background" ? 16 / 9 : 1)}
            disabled={busy}
          >
            <ImageIcon size={18} aria-hidden />
            {live.label} (cambia en cada premio)
          </button>
        ))}
        <button type="button" className="btn btn-secondary" onClick={() => setAlbum(true)} disabled={busy}>
          <ImageIcon size={18} aria-hidden />
          Del álbum
        </button>
        <label className={`btn btn-outline cursor-pointer ${busy ? "pointer-events-none opacity-60" : ""}`}>
          {busy ? <LoaderCircle size={18} className="animate-spin" aria-hidden /> : <Upload size={18} aria-hidden />}
          {busy ? "Subiendo…" : "Subir del ordenador"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => void upload(e.target.files?.[0])}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-[14px] font-bold text-error">
          {error}
        </p>
      )}
      <div className="mt-5 flex justify-end">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </dialog>
  );
}
