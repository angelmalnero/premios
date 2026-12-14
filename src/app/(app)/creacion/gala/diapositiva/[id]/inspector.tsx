"use client";

// Panel de la derecha: propiedades de lo elegido, fondo, notas y capas.
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  ArrowUpToLine,
  ChevronDown,
  ChevronUp,
  Copy,
  Film,
  Image as ImageIcon,
  Lock,
  LockOpen,
  Smile,
  Square,
  Timer,
  Trash2,
  Type,
} from "lucide-react";
import { useId } from "react";
import { ShapeIcon } from "@/components/design/design-view";
import {
  type BackgroundFx,
  BG_FX,
  clickSteps,
  type DesignBackground,
  type DesignDoc,
  type DesignElement,
  ELEMENT_FX,
  type ElementFx,
  EMOJIS,
  type Entrance,
  ENTRANCES,
  IMAGE_FILTERS,
  type ImageFilter,
  type ImageRef,
  isGif,
  type LiveImage,
  type LoopEffect,
  LOOPS,
  type ShapeKind,
  SHAPES,
  SWATCHES,
  type TextElement,
  type Transition,
  TRANSITIONS,
} from "@/lib/design";
import type { FieldInfo } from "@/lib/design-fields";
import { align, type EditorAction, patchEls, reorder } from "./editor-state";

export type ImageChooser = (done: (ref: ImageRef, ratio: number) => void) => void;

type Props = {
  doc: DesignDoc;
  sel: string[];
  dispatch: (action: EditorAction) => void;
  chooseImage: ImageChooser;
  onDuplicate: () => void;
  onDelete: () => void;
  /** Campos que se rellenan solos (portada, entrada de premio, despedida). */
  fields: FieldInfo[];
  liveImages: { name: LiveImage; label: string }[];
};

const now = () => performance.now();

export function Inspector(props: Props) {
  const { doc, sel } = props;
  const picked = doc.els.filter((el) => sel.includes(el.id));
  return (
    <div className="flex h-full flex-col overflow-y-auto overscroll-contain">
      {picked.length === 0 && <SlidePanel {...props} />}
      {picked.length === 1 && <ElementPanel {...props} el={picked[0]} />}
      {picked.length > 1 && <MultiPanel {...props} count={picked.length} />}
      <Layers {...props} />
    </div>
  );
}

/* ───── Piezas del panel ───── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-slate px-4 py-4">
      <h3 className="mb-3 text-[12px] font-extrabold tracking-[0.08em] text-fg-mute uppercase">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] text-fg-mute">{label}</span>
      <div className="flex min-w-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

function NumberInput({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
  step?: number;
  min?: number;
  max?: number;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex min-w-0 items-center gap-1.5">
      <span className="w-4 shrink-0 text-[12px] font-bold text-fg-mute">{label}</span>
      <input
        id={id}
        type="number"
        className="field h-8 w-full min-w-0 px-2 py-0 text-[13px] tabular"
        value={Math.round(value * 100) / 100}
        step={step}
        min={min}
        max={max}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(n)) {
            onChange(min !== undefined || max !== undefined ? Math.min(max ?? n, Math.max(min ?? n, n)) : n);
          }
        }}
      />
    </label>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (n: number) => void;
  format?: (n: number) => string;
}) {
  const id = useId();
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-[13px] text-fg-mute">
          {label}
        </label>
        <span className="text-[12px] text-fg-mute tabular">{format ? format(value) : value}</span>
      </div>
      <input
        id={id}
        type="range"
        className="mt-1 w-full accent-(--color-primary)"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-[13px] text-fg-mute">
      {label}
      <input
        type="checkbox"
        className="size-4 accent-(--color-primary)"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (c: string) => void }) {
  const id = useId();
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] text-fg-mute">
          {label}
        </label>
        <input
          id={id}
          type="color"
          className="h-7 w-10 cursor-pointer rounded-sm border border-slate bg-transparent"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1" role="group" aria-label={`${label}: colores de la gala`}>
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            className={`size-6 rounded-full border transition-transform duration-150 hover:scale-110 ${value.toLowerCase() === c ? "border-2 border-white" : "border-white/20"}`}
            style={{ background: c }}
            onClick={() => onChange(c)}
            aria-label={c}
            aria-pressed={value.toLowerCase() === c}
          />
        ))}
      </div>
    </div>
  );
}

function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: React.ReactNode; title: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[13px] text-fg-mute">{label}</span>
      <div className="flex overflow-hidden rounded-sm border border-slate" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={String(o.value)}
            type="button"
            title={o.title}
            aria-label={o.title}
            aria-pressed={value === o.value}
            className={`grid h-9 min-w-9 place-items-center px-2 text-[12px] font-bold transition-colors duration-150 ${
              value === o.value ? "bg-primary text-on-primary" : "text-fg hover:bg-slate"
            }`}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function IconButton({
  label,
  onClick,
  children,
  danger = false,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`grid size-9 place-items-center rounded-sm border border-slate transition-colors duration-150 hover:bg-slate ${danger ? "text-error" : "text-fg"}`}
    >
      {children}
    </button>
  );
}

/* ───── Diapositiva (nada elegido) ───── */

function SlidePanel({ doc, dispatch, chooseImage }: Props) {
  const bg = doc.bg;
  const setBg = (patch: Partial<DesignBackground>, key?: string) =>
    dispatch({ type: "change", key, at: now(), fn: (d) => ({ ...d, bg: { ...d.bg, ...patch } }) });
  return (
    <>
      <Section title="Fondo">
        <ColorField label="Color" value={bg.color} onChange={(color) => setBg({ color }, "bg:color")} />
        <Toggle
          label="Degradado"
          checked={bg.color2 !== null}
          onChange={(on) => setBg({ color2: on ? "#072533" : null })}
        />
        {bg.color2 !== null && (
          <>
            <ColorField label="Segundo color" value={bg.color2} onChange={(color2) => setBg({ color2 }, "bg:color2")} />
            <Slider
              label="Dirección"
              value={bg.angle}
              min={0}
              max={360}
              step={5}
              format={(n) => `${n}°`}
              onChange={(angle) => setBg({ angle }, "bg:angle")}
            />
          </>
        )}
        <SelectRow
          label="Fondo animado"
          value={bg.fx ?? "none"}
          options={BG_FX.map((f) => ({ value: f, label: BG_FX_LABEL[f] }))}
          onChange={(fx) => setBg({ fx })}
        />
        {bg.fx && bg.fx !== "none" && (
          <p className="text-[12px] leading-snug text-fg-mute">Se mueve en la gala y en la vista previa; aquí se ve quieto.</p>
        )}
      </Section>
      <Section title="Al entrar en la gala">
        <SelectRow
          label="Transición"
          value={doc.transition ?? "slide"}
          options={TRANSITIONS.map((t) => ({ value: t, label: TRANSITION_LABEL[t] }))}
          onChange={(transition) => dispatch({ type: "change", fn: (d) => ({ ...d, transition }) })}
        />
        <p className="text-[12px] leading-snug text-fg-mute">
          {clickSteps(doc).length === 0
            ? "Sin clics: se ve todo de una vez."
            : `Tiene ${clickSteps(doc).length} ${clickSteps(doc).length === 1 ? "clic" : "clics"}: en el mando sale «Siguiente efecto».`}
        </p>
      </Section>
      <Section title="Foto de fondo">
        <div className="flex gap-2">
          <button
            type="button"
            className="btn btn-outline btn-sm flex-1"
            onClick={() => chooseImage((image) => setBg({ image }))}
          >
            <ImageIcon size={15} aria-hidden />
            {bg.image ? "Cambiar" : "Elegir foto"}
          </button>
          {bg.image && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBg({ image: null })}>
              Quitar
            </button>
          )}
        </div>
        {bg.image && (
          <>
            <Slider
              label="Oscurecer"
              value={bg.dim}
              min={0}
              max={0.95}
              step={0.05}
              format={(n) => `${Math.round(n * 100)} %`}
              onChange={(dim) => setBg({ dim }, "bg:dim")}
            />
            <Slider
              label="Desenfocar"
              value={bg.blur}
              min={0}
              max={40}
              step={1}
              onChange={(blur) => setBg({ blur }, "bg:blur")}
            />
          </>
        )}
        <Toggle label="Brasas subiendo" checked={bg.embers} onChange={(embers) => setBg({ embers })} />
      </Section>
      <Section title="Notas para ti">
        <textarea
          className="field min-h-24 text-[14px]"
          aria-label="Notas para ti"
          placeholder="Lo que quieres decir en esta diapositiva. Sale en el mando, solo para ti."
          value={doc.notes}
          maxLength={2000}
          onChange={(e) =>
            dispatch({
              type: "change",
              key: "notes",
              at: now(),
              fn: (d) => ({ ...d, notes: e.target.value }),
            })
          }
        />
      </Section>
    </>
  );
}

/* ───── Un elemento ───── */

function ElementPanel(props: Props & { el: DesignElement }) {
  const { el, dispatch, chooseImage, onDuplicate, onDelete } = props;
  const set = (patch: Partial<DesignElement>, key?: string) =>
    dispatch({
      type: "change",
      key: key ? `${el.id}:${key}` : undefined,
      at: now(),
      fn: patchEls([el.id], patch),
    });
  const layer = (where: "front" | "forward" | "backward" | "back") =>
    dispatch({ type: "change", fn: reorder([el.id], where) });
  const center = (how: "hcenter" | "vcenter") => dispatch({ type: "change", fn: align([el.id], how) });

  return (
    <>
      <Section title={KIND_LABEL[el.t]}>
        <div className="flex flex-wrap gap-1.5">
          <IconButton label="Duplicar (Ctrl+D)" onClick={onDuplicate}>
            <Copy size={15} aria-hidden />
          </IconButton>
          <IconButton label={el.locked ? "Desbloquear" : "Bloquear (no se mueve al hacer clic)"} onClick={() => set({ locked: !el.locked })}>
            {el.locked ? <Lock size={15} aria-hidden /> : <LockOpen size={15} aria-hidden />}
          </IconButton>
          <IconButton label="Al frente" onClick={() => layer("front")}>
            <ArrowUpToLine size={15} aria-hidden />
          </IconButton>
          <IconButton label="Adelante" onClick={() => layer("forward")}>
            <ChevronUp size={15} aria-hidden />
          </IconButton>
          <IconButton label="Atrás" onClick={() => layer("backward")}>
            <ChevronDown size={15} aria-hidden />
          </IconButton>
          <IconButton label="Al fondo" onClick={() => layer("back")}>
            <ArrowDownToLine size={15} aria-hidden />
          </IconButton>
          <IconButton label="Centrar en horizontal" onClick={() => center("hcenter")}>
            <AlignCenterVertical size={15} aria-hidden />
          </IconButton>
          <IconButton label="Centrar en vertical" onClick={() => center("vcenter")}>
            <AlignCenterHorizontal size={15} aria-hidden />
          </IconButton>
          <IconButton label="Borrar (Supr)" onClick={onDelete} danger>
            <Trash2 size={15} aria-hidden />
          </IconButton>
        </div>
      </Section>

      {el.t === "text" && (
        <Section title="Texto">
          <textarea
            className="field min-h-20 text-[14px]"
            aria-label="Texto"
            value={el.text}
            maxLength={2000}
            onChange={(e) => set({ text: e.target.value }, "text")}
          />
          {props.fields.length > 0 && (
            <div>
              <p className="text-[13px] text-fg-mute">Campos que se rellenan solos</p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {props.fields.map((f) => (
                  <button
                    key={f.token}
                    type="button"
                    title={`Añade {${f.token}}`}
                    className="rounded-full border border-slate px-2 py-0.5 text-[12px] text-fg hover:bg-slate"
                    onClick={() => set({ text: `${el.text}${el.text && !el.text.endsWith(" ") ? " " : ""}{${f.token}}` })}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          )}
          <Segmented
            label="Letra"
            value={el.font}
            options={[
              { value: "serif", label: <span className="font-serif">Aa</span>, title: "Serif de la gala" },
              { value: "sans", label: "Aa", title: "Sans" },
            ]}
            onChange={(font) => set({ font })}
          />
          <Row label="Tamaño">
            <div className="w-24">
              <NumberInput label="" value={el.size} min={8} max={600} onChange={(size) => set({ size }, "size")} />
            </div>
          </Row>
          <Segmented
            label="Grosor"
            value={el.weight}
            options={[
              { value: 400, label: "N", title: "Normal" },
              { value: 600, label: "S", title: "Seminegrita" },
              { value: 800, label: "B", title: "Negrita" },
            ]}
            onChange={(weight) => set({ weight })}
          />
          <Segmented
            label="Alinear"
            value={el.align}
            options={[
              { value: "left", label: <AlignLeft size={14} aria-hidden />, title: "A la izquierda" },
              { value: "center", label: <AlignCenter size={14} aria-hidden />, title: "Centrado" },
              { value: "right", label: <AlignRight size={14} aria-hidden />, title: "A la derecha" },
            ]}
            onChange={(a) => set({ align: a })}
          />
          <ColorField label="Color" value={el.color} onChange={(color) => set({ color }, "color")} />
          <Slider
            label="Interlineado"
            value={el.lh}
            min={0.7}
            max={2.5}
            step={0.05}
            onChange={(lh) => set({ lh }, "lh")}
          />
          <Toggle label="Mayúsculas" checked={el.upper} onChange={(upper) => set({ upper })} />
          <Toggle label="Sombra" checked={el.shadow} onChange={(shadow) => set({ shadow })} />
          <Toggle label="Resplandor" checked={el.glow} onChange={(glow) => set({ glow })} />
        </Section>
      )}

      {el.t === "text" && (
        <Section title="Estilo del texto">
          <div className="grid grid-cols-3 gap-1.5">
            {QUICK_STYLES.map((q) => (
              <button
                key={q.name}
                type="button"
                title={q.name}
                className="grid h-12 place-items-center overflow-hidden rounded-sm bg-bg text-[18px] leading-none transition-transform duration-150 hover:scale-[1.04] active:scale-95"
                style={q.preview}
                onClick={() => set(q.patch)}
              >
                {q.name}
              </button>
            ))}
          </div>
          <Toggle
            label="Degradado"
            checked={Boolean(el.color2)}
            onChange={(on) => set({ color2: on ? "#c9822f" : null })}
          />
          {el.color2 && (
            <ColorField label="Color de abajo" value={el.color2} onChange={(color2) => set({ color2 }, "color2")} />
          )}
          <Slider
            label="Contorno"
            value={el.outline ?? 0}
            min={0}
            max={20}
            step={1}
            format={(n) => (n ? `${n} px` : "No")}
            onChange={(outline) => set({ outline }, "outline")}
          />
          {(el.outline ?? 0) > 0 && (
            <ColorField
              label="Color del contorno"
              value={el.outlineColor ?? "#0a1011"}
              onChange={(outlineColor) => set({ outlineColor }, "outlineColor")}
            />
          )}
          <Slider
            label="Espacio entre letras"
            value={el.tracking ?? 0}
            min={-0.1}
            max={0.6}
            step={0.01}
            format={(n) => `${Math.round(n * 100)}`}
            onChange={(tracking) => set({ tracking }, "tracking")}
          />
          <Toggle label="Etiqueta de fondo" checked={Boolean(el.label)} onChange={(on) => set({ label: on ? "#f2a366" : null })} />
          {el.label && <ColorField label="Color de la etiqueta" value={el.label} onChange={(label) => set({ label }, "label")} />}
        </Section>
      )}

      {el.t === "image" && (
        <Section title="Foto">
          <button
            type="button"
            className="btn btn-outline btn-sm w-full"
            onClick={() =>
              chooseImage((src, ratio) =>
                set({ src, h: Math.round(el.w / (Number.isFinite(ratio) && ratio > 0 ? ratio : el.w / el.h)) }),
              )
            }
          >
            <ImageIcon size={15} aria-hidden />
            Cambiar foto
          </button>
          <Segmented
            label="Encaje"
            value={el.fit}
            options={[
              { value: "cover", label: "Llenar", title: "Llenar el hueco (recorta)" },
              { value: "contain", label: "Entera", title: "Foto entera" },
            ]}
            onChange={(fit) => set({ fit })}
          />
          <Segmented
            label="Marco"
            value={el.frame}
            options={[
              { value: "none", label: "No", title: "Sin marco" },
              { value: "polaroid", label: "Polaroid", title: "Polaroid" },
              { value: "border", label: "Borde", title: "Borde blanco" },
            ]}
            onChange={(frame) => set({ frame })}
          />
          <div>
            <p className="text-[13px] text-fg-mute">Filtro</p>
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {IMAGE_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={(el.filter ?? "none") === f}
                  className={`rounded-sm px-1 py-1.5 text-[11px] font-bold uppercase transition-colors duration-150 ${
                    (el.filter ?? "none") === f ? "bg-primary text-on-primary" : "bg-bg text-fg hover:bg-slate"
                  }`}
                  onClick={() => set({ filter: f })}
                >
                  {FILTER_LABEL[f]}
                </button>
              ))}
            </div>
          </div>
          {el.frame !== "polaroid" && (
            <Slider
              label="Esquinas redondeadas"
              value={el.radius}
              min={0}
              max={Math.round(Math.min(el.w, el.h) / 2)}
              step={1}
              onChange={(radius) => set({ radius }, "radius")}
            />
          )}
        </Section>
      )}

      {el.t === "shape" && (
        <Section title="Forma">
          <div>
            <p className="text-[13px] text-fg-mute">Tipo</p>
            <div className="mt-1.5 grid grid-cols-5 gap-1" role="group" aria-label="Tipo de forma">
              {SHAPES.map((shape) => (
                <button
                  key={shape}
                  type="button"
                  title={SHAPE_LABEL[shape]}
                  aria-label={SHAPE_LABEL[shape]}
                  aria-pressed={el.shape === shape}
                  className={`grid h-9 place-items-center rounded-sm transition-colors duration-150 ${
                    el.shape === shape ? "bg-primary text-on-primary" : "bg-bg text-fg hover:bg-slate"
                  }`}
                  onClick={() => set({ shape })}
                >
                  <ShapeIcon shape={shape} size={16} />
                </button>
              ))}
            </div>
          </div>
          <Toggle
            label="Relleno"
            checked={el.fill !== null}
            onChange={(on) => set({ fill: on ? "#f2a366" : null, fill2: null })}
          />
          {el.fill !== null && (
            <>
              <ColorField label="Color" value={el.fill} onChange={(fill) => set({ fill }, "fill")} />
              <Toggle
                label="Degradado"
                checked={el.fill2 !== null}
                onChange={(on) => set({ fill2: on ? "#ff9f59" : null })}
              />
              {el.fill2 !== null && (
                <ColorField label="Segundo color" value={el.fill2} onChange={(fill2) => set({ fill2 }, "fill2")} />
              )}
            </>
          )}
          <Slider
            label="Borde"
            value={el.strokeW}
            min={0}
            max={40}
            step={1}
            onChange={(strokeW) => set({ strokeW }, "strokeW")}
          />
          {el.strokeW > 0 && (
            <ColorField label="Color del borde" value={el.stroke} onChange={(stroke) => set({ stroke }, "stroke")} />
          )}
          {el.shape === "rect" && (
            <Slider
              label="Esquinas redondeadas"
              value={el.radius}
              min={0}
              max={Math.round(Math.min(el.w, el.h) / 2)}
              step={1}
              onChange={(radius) => set({ radius }, "radius")}
            />
          )}
        </Section>
      )}

      {el.t === "emoji" && (
        <Section title="Emoji">
          <div className="grid grid-cols-8 gap-1">
            {EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                className={`grid aspect-square place-items-center rounded-sm text-[20px] hover:bg-slate ${el.emoji === e ? "bg-slate" : ""}`}
                onClick={() => set({ emoji: e })}
                aria-label={e}
                aria-pressed={el.emoji === e}
              >
                {e}
              </button>
            ))}
          </div>
          <Row label="Otro">
            <input
              className="field h-8 w-20 px-2 py-0 text-center text-[18px]"
              aria-label="Escribe o pega un emoji"
              value={el.emoji}
              maxLength={16}
              onChange={(e) => {
                if (e.target.value.trim()) set({ emoji: e.target.value.trim() }, "emoji");
              }}
            />
          </Row>
        </Section>
      )}

      {el.t === "countdown" && (
        <Section title="Cuenta atrás">
          <p className="text-[13px] leading-snug text-fg-mute">
            Empieza a contar cuando sale la diapositiva en la gala.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label="m"
              value={Math.floor(el.seconds / 60)}
              min={0}
              max={1440}
              onChange={(m) => set({ seconds: Math.max(1, m * 60 + (el.seconds % 60)) }, "min")}
            />
            <NumberInput
              label="s"
              value={el.seconds % 60}
              min={0}
              max={59}
              onChange={(s) => set({ seconds: Math.max(1, Math.floor(el.seconds / 60) * 60 + s) }, "sec")}
            />
          </div>
          <Segmented
            label="Letra"
            value={el.font}
            options={[
              { value: "serif", label: <span className="font-serif">Aa</span>, title: "Serif de la gala" },
              { value: "sans", label: "Aa", title: "Sans" },
            ]}
            onChange={(font) => set({ font })}
          />
          <ColorField label="Color" value={el.color} onChange={(color) => set({ color }, "color")} />
        </Section>
      )}

      {el.t === "video" && (
        <Section title={isGif(el.media) ? "GIF" : "Vídeo"}>
          <Segmented
            label="Encaje"
            value={el.fit}
            options={[
              { value: "cover", label: "Llenar", title: "Llenar el hueco (recorta)" },
              { value: "contain", label: "Entero", title: "Entero" },
            ]}
            onChange={(fit) => set({ fit })}
          />
          <Slider
            label="Esquinas redondeadas"
            value={el.radius}
            min={0}
            max={Math.round(Math.min(el.w, el.h) / 2)}
            step={1}
            onChange={(radius) => set({ radius }, "radius")}
          />
          {!isGif(el.media) && (
            <>
              <Toggle label="Repetir al acabar" checked={el.repeat} onChange={(repeat) => set({ repeat })} />
              <Toggle label="Con sonido (en la pantalla grande)" checked={el.sound} onChange={(sound) => set({ sound })} />
            </>
          )}
        </Section>
      )}

      <Section title="Efecto">
        <div className="grid grid-cols-5 gap-1" role="group" aria-label="Efecto alrededor">
          {(["none", ...ELEMENT_FX] as const).map((fx) => (
            <button
              key={fx}
              type="button"
              aria-pressed={(el.fx ?? "none") === fx}
              className={`rounded-sm px-1 py-1.5 text-[11px] font-bold uppercase transition-colors duration-150 ${
                (el.fx ?? "none") === fx ? "bg-primary text-on-primary" : "bg-bg text-fg hover:bg-slate"
              }`}
              onClick={() => set({ fx: fx === "none" ? null : fx })}
            >
              {FX_LABEL[fx]}
            </button>
          ))}
        </div>
      </Section>

      <AnimationPanel el={el} doc={props.doc} dispatch={dispatch} />

      <Section title="Posición">
        <div className="grid grid-cols-2 gap-2">
          <NumberInput label="X" value={el.x} onChange={(x) => set({ x }, "x")} />
          <NumberInput label="Y" value={el.y} onChange={(y) => set({ y }, "y")} />
          <NumberInput label="An" value={el.w} min={1} onChange={(w) => set({ w }, "w")} />
          <NumberInput label="Al" value={el.h} min={1} onChange={(h) => set({ h }, "h")} />
          <NumberInput label="°" value={el.rot} min={-360} max={360} onChange={(rot) => set({ rot }, "rot")} />
        </div>
        <Slider
          label="Opacidad"
          value={el.opacity}
          min={0.05}
          max={1}
          step={0.05}
          format={(n) => `${Math.round(n * 100)} %`}
          onChange={(opacity) => set({ opacity }, "opacity")}
        />
      </Section>
    </>
  );
}

const ENTRANCE_LABEL: Record<Entrance, string> = {
  fade: "Aparecer",
  rise: "Subir",
  drop: "Caer",
  left: "Desde la izquierda",
  right: "Desde la derecha",
  zoom: "Acercar",
  pop: "Saltar",
  blur: "Enfocar",
  spin: "Girar",
  wipe: "Barrido",
  typewriter: "Máquina de escribir",
  flip: "Voltear",
  bounce: "Rebotar",
  stamp: "Sello",
  unfold: "Desplegar",
  swirl: "Torbellino",
  glitch: "Interferencia",
};

const LOOP_LABEL: Record<LoopEffect, string> = {
  float: "Flotar",
  pulse: "Latir",
  swing: "Balancearse",
  spin: "Girar sin parar",
  glow: "Brillar",
  shake: "Temblar",
  bounce: "Botar",
  wobble: "Gelatina",
  heartbeat: "Latido",
  rainbow: "Arcoíris",
  shimmer: "Destello",
};

const TRANSITION_LABEL: Record<Transition, string> = {
  slide: "Deslizar",
  fade: "Fundido",
  zoom: "Acercar",
  rise: "Subir",
  blur: "Desenfoque",
  flip: "Voltear en 3D",
  spin: "Remolino",
  through: "Atravesar",
  curtain: "Telón",
  flash: "Flash",
  glitch: "Interferencia",
  none: "Sin transición",
};

const BG_FX_LABEL: Record<BackgroundFx, string> = {
  none: "Ninguno",
  stars: "Cielo estrellado",
  aurora: "Aurora",
  spotlights: "Focos de escenario",
  confetti: "Lluvia de confeti",
  bokeh: "Luces desenfocadas",
  rays: "Rayos de sol",
};

const FILTER_LABEL: Record<ImageFilter, string> = {
  none: "Original",
  bw: "B y N",
  sepia: "Sepia",
  vivid: "Vivo",
  warm: "Cálido",
  cold: "Frío",
  dream: "Sueño",
  noir: "Noir",
};

const FX_LABEL: Record<"none" | ElementFx, string> = {
  none: "No",
  soft: "Suave",
  hard: "Dura",
  lifted: "Flotar",
  neon: "Neón",
};

export const SHAPE_LABEL: Record<ShapeKind, string> = {
  rect: "Rectángulo",
  ellipse: "Círculo",
  triangle: "Triángulo",
  diamond: "Rombo",
  star: "Estrella",
  burst: "Explosión",
  heart: "Corazón",
  arrow: "Flecha",
  hexagon: "Hexágono",
};

/** Estilos de un clic para los textos. */
const QUICK_STYLES: { name: string; preview: React.CSSProperties; patch: Partial<TextElement> }[] = [
  {
    name: "Oro",
    preview: {
      fontFamily: "var(--font-serif)",
      backgroundImage: "linear-gradient(180deg, #ffe2b0, #c9822f)",
      WebkitBackgroundClip: "text",
      color: "transparent",
    },
    patch: { fx: null, color: "#ffe2b0", color2: "#c9822f", outline: 0, label: null, glow: false, shadow: true, tracking: 0.02 },
  },
  {
    name: "Neón",
    preview: { color: "#9fd3dc", textShadow: "0 0 6px #9fd3dc, 0 0 14px #9fd3dc", fontWeight: 800 },
    patch: { color: "#9fd3dc", color2: null, outline: 0, label: null, glow: true, shadow: false, fx: "neon" },
  },
  {
    name: "Fuego",
    preview: {
      fontWeight: 800,
      backgroundImage: "linear-gradient(180deg, #ffd29a, #ff5a36)",
      WebkitBackgroundClip: "text",
      color: "transparent",
    },
    patch: { fx: null, color: "#ffd29a", color2: "#ff5a36", outline: 0, label: null, glow: true, shadow: false, weight: 800 },
  },
  {
    name: "Hueco",
    preview: { color: "#0a1011", WebkitTextStroke: "1.5px #f2a366", fontWeight: 800 },
    patch: { fx: null, color: "#0a1011", color2: null, outline: 4, outlineColor: "#f2a366", label: null, glow: false, shadow: false, weight: 800 },
  },
  {
    name: "Etiqueta",
    preview: { background: "#f2a366", color: "#0a1011", fontWeight: 800, textTransform: "uppercase", fontSize: 13 },
    patch: { fx: null, color: "#0a1011", color2: null, outline: 0, label: "#f2a366", glow: false, shadow: false, weight: 800, upper: true, tracking: 0.04 },
  },
  {
    name: "Cine",
    preview: { fontFamily: "var(--font-serif)", color: "#fbf4e6", letterSpacing: "0.2em", textTransform: "uppercase", fontSize: 13 },
    patch: { fx: null, color: "#fbf4e6", color2: null, outline: 0, label: null, glow: false, shadow: true, upper: true, tracking: 0.25, font: "serif" },
  },
];

function SelectRow<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-center justify-between gap-3">
      <label htmlFor={id} className="text-[13px] text-fg-mute">
        {label}
      </label>
      <select
        id={id}
        className="field h-8 w-40 px-2 py-0 text-[13px]"
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Entrada, cuándo sale y movimiento continuo. */
function AnimationPanel({
  el,
  doc,
  dispatch,
}: {
  el: DesignElement;
  doc: DesignDoc;
  dispatch: (action: EditorAction) => void;
}) {
  const anim = el.anim ?? null;
  const setAnim = (patch: Partial<NonNullable<DesignElement["anim"]>> | null, key?: string) =>
    dispatch({
      type: "change",
      key: key ? `${el.id}:anim:${key}` : undefined,
      at: now(),
      fn: patchEls([el.id], (x) => ({
        ...x,
        anim: patch === null ? null : { fx: "fade", click: 0, delay: 0, dur: 0.7, ...x.anim, ...patch },
      })),
    });
  const used = clickSteps(doc);
  const nextClick = (used.at(-1) ?? 0) + 1;
  return (
    <Section title="Animación">
      <SelectRow
        label="Entrada"
        value={anim?.fx ?? "none"}
        options={[{ value: "none", label: "Ninguna" }, ...ENTRANCES.map((f) => ({ value: f, label: ENTRANCE_LABEL[f] }))]}
        onChange={(fx) => setAnim(fx === "none" ? null : { fx })}
      />
      {anim && (
        <>
          <Segmented
            label="Cuándo"
            value={anim.click > 0 ? "click" : "auto"}
            options={[
              { value: "auto", label: "Al salir", title: "Con la diapositiva" },
              { value: "click", label: "Al clic", title: "Al hacer clic" },
            ]}
            onChange={(v) => setAnim({ click: v === "click" ? (anim.click || nextClick) : 0 })}
          />
          {anim.click > 0 && (
            <Row label="Clic número">
              <div className="w-24">
                <NumberInput
                  label=""
                  value={anim.click}
                  min={1}
                  max={40}
                  onChange={(click) => setAnim({ click: Math.round(click) }, "click")}
                />
              </div>
            </Row>
          )}
          <Slider
            label="Espera"
            value={anim.delay}
            min={0}
            max={5}
            step={0.1}
            format={(n) => `${n.toFixed(1)} s`}
            onChange={(delay) => setAnim({ delay }, "delay")}
          />
          <Slider
            label="Duración"
            value={anim.dur}
            min={0.2}
            max={3}
            step={0.1}
            format={(n) => `${n.toFixed(1)} s`}
            onChange={(dur) => setAnim({ dur }, "dur")}
          />
        </>
      )}
      <SelectRow
        label="En bucle"
        value={el.loop ?? "none"}
        options={[{ value: "none", label: "Quieto" }, ...LOOPS.map((l) => ({ value: l, label: LOOP_LABEL[l] }))]}
        onChange={(loop) =>
          dispatch({ type: "change", fn: patchEls([el.id], { loop: loop === "none" ? null : loop }) })
        }
      />
      <p className="text-[12px] leading-snug text-fg-mute">
        Se ve al pulsar «Ver a pantalla completa» y en la gala.
      </p>
    </Section>
  );
}

const KIND_LABEL: Record<DesignElement["t"], string> = {
  video: "Vídeo o GIF",
  text: "Texto",
  image: "Foto",
  shape: "Forma",
  emoji: "Emoji",
  countdown: "Cuenta atrás",
};

const KIND_ICON: Record<DesignElement["t"], typeof Type> = {
  video: Film,
  text: Type,
  image: ImageIcon,
  shape: Square,
  emoji: Smile,
  countdown: Timer,
};

/* ───── Varios elementos ───── */

function MultiPanel({ sel, dispatch, onDuplicate, onDelete, count }: Props & { count: number }) {
  const line = (how: Parameters<typeof align>[1]) => dispatch({ type: "change", fn: align(sel, how) });
  return (
    <Section title={`${count} elementos`}>
      <div className="flex flex-wrap gap-1.5">
        <IconButton label="Alinear a la izquierda" onClick={() => line("left")}>
          <AlignStartVertical size={15} aria-hidden />
        </IconButton>
        <IconButton label="Centrar en horizontal" onClick={() => line("hcenter")}>
          <AlignCenterVertical size={15} aria-hidden />
        </IconButton>
        <IconButton label="Alinear a la derecha" onClick={() => line("right")}>
          <AlignEndVertical size={15} aria-hidden />
        </IconButton>
        <IconButton label="Alinear arriba" onClick={() => line("top")}>
          <AlignStartHorizontal size={15} aria-hidden />
        </IconButton>
        <IconButton label="Centrar en vertical" onClick={() => line("vcenter")}>
          <AlignCenterHorizontal size={15} aria-hidden />
        </IconButton>
        <IconButton label="Alinear abajo" onClick={() => line("bottom")}>
          <AlignEndHorizontal size={15} aria-hidden />
        </IconButton>
        <IconButton label="Duplicar (Ctrl+D)" onClick={onDuplicate}>
          <Copy size={15} aria-hidden />
        </IconButton>
        <IconButton label="Borrar (Supr)" onClick={onDelete} danger>
          <Trash2 size={15} aria-hidden />
        </IconButton>
      </div>
    </Section>
  );
}

/* ───── Capas ───── */

function Layers({ doc, sel, dispatch }: Props) {
  if (doc.els.length === 0) {
    return (
      <p className="px-4 py-4 text-[13px] leading-snug text-fg-mute">
        Añade textos, fotos, formas o emojis con los botones de arriba.
      </p>
    );
  }
  return (
    <Section title="Capas">
      <ol className="-mx-1 space-y-0.5">
        {[...doc.els].reverse().map((el) => {
          const Icon = KIND_ICON[el.t];
          const on = sel.includes(el.id);
          const name =
            el.t === "text"
              ? el.text.split("\n")[0] || "Texto vacío"
              : el.t === "emoji"
                ? `${el.emoji} Emoji`
                : KIND_LABEL[el.t];
          return (
            <li key={el.id} className="flex items-center gap-1">
              <button
                type="button"
                className={`flex min-w-0 flex-1 items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[13px] ${
                  on ? "bg-primary/20 text-fg" : "text-fg-mute hover:bg-slate"
                }`}
                onClick={(e) =>
                  dispatch({
                    type: "select",
                    ids: e.shiftKey ? (on ? sel.filter((id) => id !== el.id) : [...sel, el.id]) : [el.id],
                  })
                }
                aria-pressed={on}
              >
                <Icon size={14} aria-hidden className="shrink-0" />
                <span className="truncate">{name}</span>
                {el.anim && el.anim.click > 0 && (
                  <span
                    className="ml-auto shrink-0 rounded-full bg-primary px-1.5 text-[10px] font-bold text-on-primary"
                    title={`Sale en el clic ${el.anim.click}`}
                  >
                    {el.anim.click}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="grid size-7 shrink-0 place-items-center rounded-sm text-fg-mute hover:bg-slate"
                title={el.locked ? "Desbloquear" : "Bloquear"}
                aria-label={el.locked ? `Desbloquear ${name}` : `Bloquear ${name}`}
                onClick={() => dispatch({ type: "change", fn: patchEls([el.id], { locked: !el.locked }) })}
              >
                {el.locked ? <Lock size={13} aria-hidden /> : <LockOpen size={13} aria-hidden className="opacity-40" />}
              </button>
            </li>
          );
        })}
      </ol>
    </Section>
  );
}
