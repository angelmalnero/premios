"use client";

// Dibuja una diapositiva libre. Todo se coloca en un lienzo fijo de 1600×900
// que luego se escala entero a la pantalla: se ve igual en el proyector, en
// el portátil, en el móvil y en el editor.
import { Film } from "lucide-react";
import { motion, type TargetAndTransition, type Transition as MotionTransition } from "motion/react";
import { createContext, use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { EASE_OUT, Embers } from "@/app/(app)/presentacion/stage";
import {
  CANVAS_H,
  CANVAS_W,
  clickSteps,
  clock,
  type DesignBackground,
  type DesignDoc,
  type DesignElement,
  type DesignFields,
  type ElementFx,
  type Entrance,
  type ImageFilter,
  type ShapeKind,
  fillFields,
  imageRefThumb,
  imageRefUrl,
  isGif,
  stepOfElement,
} from "@/lib/design";
import { loadSong } from "@/lib/music";
import { BackgroundFxLayer } from "./background-fx";

/** Campos que se rellenan solos (portada, entrada de cada premio, despedida). */
const FieldsContext = createContext<DesignFields | null>(null);
export const DesignFieldsProvider = FieldsContext.Provider;

const LIVE_LABEL = { image: "Foto del premio", background: "Fondo del premio" } as const;

const FONTS = {
  serif: "var(--font-serif)",
  sans: "var(--font-sans)",
} as const;

/** Escala que hace caber el lienzo en una caja. */
export function useFitScale<T extends HTMLElement>(padding = 0) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) => (s && s.w === width && s.h === height ? s : { w: width, h: height }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const scale = size
    ? Math.max(0.01, Math.min((size.w - padding * 2) / CANVAS_W, (size.h - padding * 2) / CANVAS_H))
    : 0;
  return { ref, scale, size };
}

/** Caja que centra el lienzo escalado dentro de su sitio. */
export function FitStage({
  children,
  className = "",
  padding = 0,
}: {
  children: React.ReactNode;
  className?: string;
  padding?: number;
}) {
  const { ref, scale, size } = useFitScale<HTMLDivElement>(padding);
  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`}>
      {size && scale > 0 && (
        <div
          className="absolute"
          style={{
            width: CANVAS_W,
            height: CANVAS_H,
            left: (size.w - CANVAS_W * scale) / 2,
            top: (size.h - CANVAS_H * scale) / 2,
            transform: `scale(${scale})`,
            transformOrigin: "0 0",
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

/** Fondo: color o degradado, foto (oscurecida y desenfocada) y brasas. */
export function DesignBackdrop({
  bg,
  live,
  reduce = false,
}: {
  bg: DesignBackground;
  live: boolean;
  reduce?: boolean;
}) {
  const fields = use(FieldsContext);
  const base = bg.color2
    ? `linear-gradient(${bg.angle}deg, ${bg.color}, ${bg.color2})`
    : bg.color;
  const url = bg.image ? imageRefUrl(bg.image, fields) : null;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" style={{ background: base }}>
      {bg.image && url && (
        <>
          <div
            className="absolute bg-cover bg-center"
            style={{
              // Con desenfoque, la foto se agranda un poco para que no se vean los bordes.
              inset: bg.blur > 0 ? -bg.blur * 2 : 0,
              backgroundImage: [url, imageRefThumb(bg.image)]
                .filter(Boolean)
                .map((u) => `url(${u})`)
                .join(", "),
              filter: bg.blur > 0 ? `blur(${bg.blur}px)` : undefined,
            }}
          />
          <div className="absolute inset-0" style={{ background: `rgb(10 16 17 / ${bg.dim})` }} />
        </>
      )}
      {bg.fx && bg.fx !== "none" && <BackgroundFxLayer fx={bg.fx} live={live && !reduce} />}
      {bg.embers && live && <Embers count={26} reduce={reduce} />}
    </div>
  );
}

/** Posición, tamaño y giro de un elemento dentro del lienzo. */
export function elementBox(el: DesignElement): React.CSSProperties {
  return {
    position: "absolute",
    left: el.x,
    top: el.y,
    width: el.w,
    // Los textos crecen hacia abajo si no caben.
    ...(el.t === "text" ? { minHeight: el.h } : { height: el.h }),
    transform: el.rot ? `rotate(${el.rot}deg)` : undefined,
    opacity: el.opacity,
    filter: el.fx ? fxFilter(el.fx, accentOf(el)) : undefined,
  };
}

/** Color principal de un elemento (para el neón). */
function accentOf(el: DesignElement) {
  if (el.t === "text" || el.t === "countdown") return el.color;
  if (el.t === "shape") return el.fill ?? el.stroke;
  return "#f2a366";
}

/** Sombras alrededor del elemento: siguen su forma (también en textos y PNG). */
export function fxFilter(fx: ElementFx, color: string) {
  switch (fx) {
    case "soft":
      return "drop-shadow(0 18px 36px rgb(0 0 0 / 0.55))";
    case "hard":
      return "drop-shadow(12px 12px 0 rgb(0 0 0 / 0.85))";
    case "lifted":
      return "drop-shadow(0 4px 6px rgb(0 0 0 / 0.5)) drop-shadow(0 30px 60px rgb(0 0 0 / 0.45))";
    case "neon":
      return `drop-shadow(0 0 6px ${color}) drop-shadow(0 0 22px ${color}) drop-shadow(0 0 48px ${color})`;
  }
}

/** Filtros de color para las fotos. */
export const IMAGE_FILTER_CSS: Record<ImageFilter, string | undefined> = {
  none: undefined,
  bw: "grayscale(1) contrast(1.1)",
  sepia: "sepia(0.85) contrast(1.05) brightness(0.95)",
  vivid: "saturate(1.6) contrast(1.12)",
  warm: "sepia(0.25) saturate(1.35) hue-rotate(-12deg) brightness(1.04)",
  cold: "saturate(0.9) hue-rotate(18deg) brightness(1.02) contrast(1.05)",
  dream: "saturate(1.2) brightness(1.12) contrast(0.9) blur(0.6px)",
  noir: "grayscale(1) contrast(1.6) brightness(0.85)",
};

export function textStyle(el: Extract<DesignElement, { t: "text" }>): React.CSSProperties {
  const gradient = Boolean(el.color2);
  const shadows = [
    el.shadow ? "0 6px 24px rgb(0 0 0 / 0.65)" : null,
    el.glow ? `0 0 ${Math.round(el.size * 0.35)}px ${el.color}` : null,
  ].filter(Boolean);
  // Con degradado, las letras son transparentes: la sombra va como filtro.
  const dropShadows = [
    el.shadow ? "drop-shadow(0 6px 18px rgb(0 0 0 / 0.65))" : null,
    el.glow ? `drop-shadow(0 0 ${Math.round(el.size * 0.2)}px ${el.color})` : null,
  ].filter(Boolean);
  return {
    fontFamily: FONTS[el.font],
    fontSize: el.size,
    fontWeight: el.weight,
    lineHeight: el.lh,
    color: el.color,
    textAlign: el.align,
    textTransform: el.upper ? "uppercase" : "none",
    letterSpacing: el.tracking ? `${el.tracking}em` : undefined,
    textShadow: !gradient && shadows.length ? shadows.join(", ") : undefined,
    filter: gradient && dropShadows.length ? dropShadows.join(" ") : undefined,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  };
}

/** Lo que pinta las letras: color o degradado, contorno y etiqueta. */
function TextInk({ el, text }: { el: Extract<DesignElement, { t: "text" }>; text: string }) {
  const outline = el.outline ?? 0;
  const ink: React.CSSProperties = {
    ...(el.color2
      ? {
          backgroundImage: `linear-gradient(180deg, ${el.color}, ${el.color2})`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          color: "transparent",
        }
      : {}),
    ...(outline > 0
      ? { WebkitTextStroke: `${outline}px ${el.outlineColor ?? "#0a1011"}`, paintOrder: "stroke fill" }
      : {}),
  };
  const inner = <span style={ink}>{text}</span>;
  if (!el.label) return inner;
  return (
    <span
      style={{
        background: el.label,
        padding: "0.04em 0.28em",
        borderRadius: Math.max(4, el.size * 0.12),
        boxDecorationBreak: "clone",
        WebkitBoxDecorationBreak: "clone",
      }}
    >
      {inner}
    </span>
  );
}

/** Formas que no son caja ni círculo: se dibujan en SVG y se estiran al hueco. */
export const SHAPE_PATHS: Partial<Record<ShapeKind, string>> = {
  triangle: "M50 2 L98 98 L2 98 Z",
  diamond: "M50 2 L98 50 L50 98 L2 50 Z",
  star: "M50 3 L61.8 36.2 L97 36.9 L69 58.6 L79.4 93 L50 72.5 L20.6 93 L31 58.6 L3 36.9 L38.2 36.2 Z",
  burst:
    "M50 2 L58 22 L76 9 L74 31 L96 30 L82 47 L98 60 L77 66 L86 87 L65 81 L60 98 L50 82 L40 98 L35 81 L14 87 L23 66 L2 60 L18 47 L4 30 L26 31 L24 9 L42 22 Z",
  heart: "M50 92 C20 70 2 52 2 31 C2 14 15 4 29 4 C39 4 46 10 50 18 C54 10 61 4 71 4 C85 4 98 14 98 31 C98 52 80 70 50 92 Z",
  arrow: "M2 34 L62 34 L62 10 L98 50 L62 90 L62 66 L2 66 Z",
  hexagon: "M25 3 L75 3 L98 50 L75 97 L25 97 L2 50 Z",
};

/** Dibujito de una forma para los botones del editor. */
export function ShapeIcon({ shape, size = 18 }: { shape: ShapeKind; size?: number }) {
  if (shape === "rect") return <span className="block rounded-[3px] bg-current" style={{ width: size, height: size * 0.8 }} />;
  if (shape === "ellipse") return <span className="block rounded-full bg-current" style={{ width: size, height: size }} />;
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d={SHAPE_PATHS[shape]} fill="currentColor" />
    </svg>
  );
}

function SvgShape({ el }: { el: Extract<DesignElement, { t: "shape" }> }) {
  const gid = `g-${el.id}`;
  const fill = el.fill === null ? "none" : el.fill2 ? `url(#${gid})` : el.fill;
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="block size-full overflow-visible">
      {el.fill2 && el.fill && (
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={el.fill} />
            <stop offset="1" stopColor={el.fill2} />
          </linearGradient>
        </defs>
      )}
      <path
        d={SHAPE_PATHS[el.shape]}
        fill={fill}
        stroke={el.strokeW > 0 ? el.stroke : "none"}
        strokeWidth={el.strokeW}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

const noSubscribe = () => () => {};
const subscribeSecond = (onChange: () => void) => {
  const id = window.setInterval(onChange, 250);
  return () => window.clearInterval(id);
};
const getNow = () => Math.floor(Date.now() / 250) * 250;

/** Cuenta atrás que empieza cuando sale la diapositiva. */
function Countdown({ el, live }: { el: Extract<DesignElement, { t: "countdown" }>; live: boolean }) {
  const now = useSyncExternalStore(live ? subscribeSecond : noSubscribe, getNow, () => 0);
  const [start] = useState(() => (live ? Date.now() : 0));
  const left = live && now ? el.seconds - (now - start) / 1000 : el.seconds;
  return (
    <div
      className="grid size-full place-items-center tabular"
      style={{
        fontFamily: FONTS[el.font],
        fontSize: el.h * 0.8,
        lineHeight: 1,
        color: el.color,
      }}
    >
      {left <= 0 ? "0:00" : clock(left)}
    </div>
  );
}

/** Vídeo o GIF: se descarga a trozos y se mueve (o suena) cuando se ve. */
function VideoContent({
  el,
  live,
  active,
  muted,
}: {
  el: Extract<DesignElement, { t: "video" }>;
  live: boolean;
  active: boolean;
  muted: boolean;
}) {
  const [url, setUrl] = useState<{ id: string; src: string } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const { id, mime, parts } = el.media;

  useEffect(() => {
    let cancelled = false;
    loadSong({ id, title: "", mime, parts })
      .then((src) => {
        if (!cancelled) setUrl({ id, src });
      })
      .catch(() => {
        if (!cancelled) setFailed(id);
      });
    return () => {
      cancelled = true;
    };
  }, [id, mime, parts]);

  const src = url?.id === id ? url.src : null;
  const playing = live && active;
  useEffect(() => {
    const node = video.current;
    if (!node || !src) return;
    if (playing) {
      node.currentTime = 0;
      void node.play().catch(() => {
        // Sin permiso para sonar: que se vea, aunque sea sin sonido.
        node.muted = true;
        void node.play().catch(() => {});
      });
    } else {
      node.pause();
    }
  }, [playing, src]);

  const shape = { borderRadius: el.radius, objectFit: el.fit } as const;
  if (!src) {
    return (
      <div
        className="grid size-full place-items-center bg-[#141f21] text-white/40"
        style={{ borderRadius: el.radius }}
      >
        {failed === id ? (
          <span className="text-[28px]">No se pudo cargar</span>
        ) : (
          <Film size={Math.min(el.w, el.h) * 0.25} aria-hidden />
        )}
      </div>
    );
  }
  if (isGif(el.media)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" draggable={false} className="block size-full" style={shape} />;
  }
  return (
    <video
      ref={video}
      src={src}
      className="block size-full bg-black"
      style={shape}
      muted={muted || !el.sound}
      loop={el.repeat}
      playsInline
      preload="auto"
    />
  );
}

/** Lo de dentro de cada elemento (sin la posición). */
export function ElementContent({
  el,
  live,
  active = true,
  muted = true,
}: {
  el: DesignElement;
  live: boolean;
  /** Ya está a la vista (los de «al hacer clic» esperan a su clic). */
  active?: boolean;
  muted?: boolean;
}) {
  const fields = use(FieldsContext);
  switch (el.t) {
    case "text":
      return (
        <div style={textStyle(el)}>
          <TextInk el={el} text={fillFields(el.text, fields) || " "} />
        </div>
      );
    case "image": {
      const thumb = imageRefThumb(el.src);
      const url = imageRefUrl(el.src, fields);
      if (!url) {
        // Foto de la categoría que no tiene: en la gala no sale nada.
        if (live || el.src.kind !== "live") return null;
        return (
          <div
            className="grid size-full place-items-center border-4 border-dashed border-white/30 bg-[#141f21] text-center text-white/50"
            style={{ borderRadius: el.radius, fontSize: Math.max(18, Math.min(el.w, el.h) * 0.08) }}
          >
            {LIVE_LABEL[el.src.name]}
          </div>
        );
      }
      const polaroid = el.frame === "polaroid";
      return (
        <div
          className="size-full overflow-hidden"
          style={{
            borderRadius: polaroid ? 4 : el.radius,
            background: polaroid ? "#fbf4e6" : "#141f21",
            padding: polaroid ? "4% 4% 16%" : el.frame === "border" ? 10 : 0,
            boxShadow: polaroid || el.frame === "border" ? "0 12px 40px rgb(0 0 0 / 0.45)" : undefined,
            ...(el.frame === "border" ? { background: "#ffffff" } : {}),
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={url}
            alt=""
            draggable={false}
            decoding="async"
            className="block size-full bg-cover bg-center"
            style={{
              objectFit: el.fit,
              filter: el.filter ? IMAGE_FILTER_CSS[el.filter] : undefined,
              borderRadius: polaroid ? 2 : el.frame === "border" ? Math.max(0, el.radius - 8) : el.radius,
              backgroundImage: thumb && el.fit === "cover" ? `url(${thumb})` : undefined,
            }}
          />
        </div>
      );
    }
    case "shape":
      if (el.shape !== "rect" && el.shape !== "ellipse") return <SvgShape el={el} />;
      return (
        <div
          className="size-full"
          style={{
            background:
              el.fill === null ? "transparent" : el.fill2 ? `linear-gradient(180deg, ${el.fill}, ${el.fill2})` : el.fill,
            border: el.strokeW > 0 ? `${el.strokeW}px solid ${el.stroke}` : undefined,
            borderRadius: el.shape === "ellipse" ? "50%" : el.radius,
          }}
        />
      );
    case "emoji":
      return (
        <div
          className="grid size-full place-items-center"
          style={{ fontSize: Math.min(el.w, el.h) * 0.82, lineHeight: 1 }}
        >
          {el.emoji}
        </div>
      );
    case "countdown":
      // Empieza a contar cuando aparece.
      return <Countdown key={active ? "on" : "off"} el={el} live={live && active} />;
    case "video":
      return <VideoContent el={el} live={live} active={active} muted={muted} />;
  }
}

/* ───── Animaciones ───── */

const HIDDEN: Record<Entrance, TargetAndTransition> = {
  fade: { opacity: 0 },
  rise: { opacity: 0, y: 80 },
  drop: { opacity: 0, y: -80 },
  left: { opacity: 0, x: -180 },
  right: { opacity: 0, x: 180 },
  zoom: { opacity: 0, scale: 0.6 },
  pop: { opacity: 0, scale: 0.3 },
  blur: { opacity: 0, scale: 1.08, filter: "blur(24px)" },
  spin: { opacity: 0, scale: 0.4, rotate: -180 },
  wipe: { clipPath: "inset(0% 100% 0% 0%)" },
  typewriter: { clipPath: "inset(0% 100% 0% 0%)" },
  flip: { opacity: 0, rotateX: 90, transformPerspective: 1400 },
  bounce: { opacity: 0, y: -420 },
  stamp: { opacity: 0, scale: 2.4, rotate: -8 },
  unfold: { opacity: 0, scaleY: 0 },
  swirl: { opacity: 0, scale: 0.2, rotate: 540, filter: "blur(18px)" },
  glitch: { opacity: 0, x: -40, skewX: 18, filter: "hue-rotate(90deg) saturate(3)" },
};

const SHOWN: Record<Entrance, TargetAndTransition> = {
  fade: { opacity: 1 },
  rise: { opacity: 1, y: 0 },
  drop: { opacity: 1, y: 0 },
  left: { opacity: 1, x: 0 },
  right: { opacity: 1, x: 0 },
  zoom: { opacity: 1, scale: 1 },
  pop: { opacity: 1, scale: 1 },
  blur: { opacity: 1, scale: 1, filter: "blur(0px)" },
  spin: { opacity: 1, scale: 1, rotate: 0 },
  wipe: { clipPath: "inset(0% 0% 0% 0%)" },
  typewriter: { clipPath: "inset(0% 0% 0% 0%)" },
  flip: { opacity: 1, rotateX: 0, transformPerspective: 1400 },
  bounce: { opacity: 1, y: 0 },
  stamp: { opacity: 1, scale: 1, rotate: 0 },
  unfold: { opacity: 1, scaleY: 1 },
  swirl: { opacity: 1, scale: 1, rotate: 0, filter: "blur(0px)" },
  glitch: {
    opacity: [0, 1, 0.3, 1, 0.6, 1],
    x: [-40, 26, -18, 10, -4, 0],
    skewX: [18, -12, 8, -4, 2, 0],
    filter: [
      "hue-rotate(90deg) saturate(3)",
      "hue-rotate(-60deg) saturate(2)",
      "hue-rotate(40deg) saturate(2)",
      "hue-rotate(0deg) saturate(1)",
      "hue-rotate(0deg) saturate(1)",
      "hue-rotate(0deg) saturate(1)",
    ],
  },
};

/** Cuántos «golpes» de máquina de escribir: uno por letra, con tope. */
function typeSteps(el: DesignElement) {
  return el.t === "text" ? Math.max(4, Math.min(60, el.text.length)) : 12;
}

/** Cómo se mueve cada entrada. */
function enterTransition(fx: Entrance, el: DesignElement, anim: { dur: number; delay: number }): MotionTransition {
  const base = { duration: anim.dur, delay: anim.delay };
  switch (fx) {
    case "pop":
      return { type: "spring", bounce: 0.45, duration: Math.max(0.3, anim.dur), delay: anim.delay };
    case "bounce":
      return { type: "spring", bounce: 0.55, duration: Math.max(0.5, anim.dur * 1.3), delay: anim.delay };
    case "stamp":
      return { type: "spring", bounce: 0.25, duration: Math.max(0.3, anim.dur * 0.7), delay: anim.delay };
    case "typewriter": {
      const n = typeSteps(el);
      return { ...base, duration: Math.max(anim.dur, n * 0.05), ease: (t: number) => Math.floor(t * n) / n };
    }
    case "glitch":
      return { ...base, ease: "linear" };
    case "unfold":
      return { ...base, ease: EASE_OUT };
    default:
      return { ...base, ease: EASE_OUT };
  }
}

/** Envuelve un elemento con su entrada y su movimiento en bucle. */
function Motion({
  el,
  visible,
  live,
  reduce,
  children,
}: {
  el: DesignElement;
  visible: boolean;
  live: boolean;
  reduce: boolean;
  children: React.ReactNode;
}) {
  const loop = live && !reduce && el.loop ? `design-loop-${el.loop}` : "";
  const inner = loop ? <div className={`size-full ${loop}`}>{children}</div> : children;
  if (!live || !el.anim) return visible ? <>{inner}</> : null;
  const fx = reduce ? "fade" : el.anim.fx;
  const enter = enterTransition(fx, el, el.anim);
  return (
    <motion.div
      className="size-full"
      style={fx === "unfold" ? { transformOrigin: "50% 0%" } : undefined}
      initial={HIDDEN[fx]}
      animate={visible ? { ...SHOWN[fx], transition: enter } : { ...HIDDEN[fx], transition: { duration: 0.25 } }}
    >
      {inner}
    </motion.div>
  );
}

/**
 * Diapositiva entera, a 1600×900 (hay que meterla en un FitStage).
 * `live`: en la gala (cuenta atrás corriendo y brasas); si no, quieta.
 */
export function DesignView({
  doc,
  live = false,
  reduce = false,
  step = Number.POSITIVE_INFINITY,
  muted = true,
  fields,
}: {
  doc: DesignDoc;
  live?: boolean;
  reduce?: boolean;
  /** Campos en vivo; sin ellos, se usan los de quien envuelva (o se ven {así}). */
  fields?: DesignFields | null;
  /** Clics dados: lo de clics posteriores aún no se ve. */
  step?: number;
  /** Los vídeos no suenan (en los móviles). */
  muted?: boolean;
}) {
  const steps = clickSteps(doc);
  const inherited = use(FieldsContext);
  return (
    <FieldsContext value={fields ?? inherited}>
    <div className="absolute inset-0 overflow-hidden" style={{ width: CANVAS_W, height: CANVAS_H }}>
      <DesignBackdrop bg={doc.bg} live={live} reduce={reduce} />
      {doc.els.map((el) => {
        const visible = !live || stepOfElement(el, steps) <= step;
        return (
          <div key={el.id} style={elementBox(el)}>
            <Motion el={el} visible={visible} live={live} reduce={reduce}>
              <ElementContent el={el} live={live} active={visible} muted={muted} />
            </Motion>
          </div>
        );
      })}
    </div>
    </FieldsContext>
  );
}

/** Miniatura quieta de una diapositiva libre. */
export function DesignThumb({
  doc,
  fields,
  className = "",
}: {
  doc: DesignDoc;
  fields?: DesignFields | null;
  className?: string;
}) {
  return (
    <FitStage className={`aspect-video ${className}`}>
      <DesignView doc={doc} fields={fields} />
    </FitStage>
  );
}
