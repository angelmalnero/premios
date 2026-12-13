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
  type Entrance,
  fillFields,
  imageRefThumb,
  imageRefUrl,
  isGif,
  stepOfElement,
} from "@/lib/design";
import { loadSong } from "@/lib/music";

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
  };
}

export function textStyle(el: Extract<DesignElement, { t: "text" }>): React.CSSProperties {
  const shadows = [
    el.shadow ? "0 6px 24px rgb(0 0 0 / 0.65)" : null,
    el.glow ? `0 0 ${Math.round(el.size * 0.35)}px ${el.color}` : null,
  ].filter(Boolean);
  return {
    fontFamily: FONTS[el.font],
    fontSize: el.size,
    fontWeight: el.weight,
    lineHeight: el.lh,
    color: el.color,
    textAlign: el.align,
    textTransform: el.upper ? "uppercase" : "none",
    textShadow: shadows.length ? shadows.join(", ") : undefined,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  };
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
      return <div style={textStyle(el)}>{fillFields(el.text, fields) || " "}</div>;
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
              borderRadius: polaroid ? 2 : el.frame === "border" ? Math.max(0, el.radius - 8) : el.radius,
              backgroundImage: thumb && el.fit === "cover" ? `url(${thumb})` : undefined,
            }}
          />
        </div>
      );
    }
    case "shape":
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
};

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
  const enter: MotionTransition =
    fx === "pop"
      ? { type: "spring", bounce: 0.45, duration: Math.max(0.3, el.anim.dur), delay: el.anim.delay }
      : { duration: el.anim.dur, delay: el.anim.delay, ease: EASE_OUT };
  return (
    <motion.div
      className="size-full"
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
