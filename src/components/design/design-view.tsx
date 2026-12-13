"use client";

// Dibuja una diapositiva libre. Todo se coloca en un lienzo fijo de 1600×900
// que luego se escala entero a la pantalla: se ve igual en el proyector, en
// el portátil, en el móvil y en el editor.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Embers } from "@/app/(app)/presentacion/stage";
import {
  CANVAS_H,
  CANVAS_W,
  clock,
  type DesignBackground,
  type DesignDoc,
  type DesignElement,
  imageRefThumb,
  imageRefUrl,
} from "@/lib/design";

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
  const base = bg.color2
    ? `linear-gradient(${bg.angle}deg, ${bg.color}, ${bg.color2})`
    : bg.color;
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden" style={{ background: base }}>
      {bg.image && (
        <>
          <div
            className="absolute bg-cover bg-center"
            style={{
              // Con desenfoque, la foto se agranda un poco para que no se vean los bordes.
              inset: bg.blur > 0 ? -bg.blur * 2 : 0,
              backgroundImage: [imageRefUrl(bg.image), imageRefThumb(bg.image)]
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

/** Lo de dentro de cada elemento (sin la posición). */
export function ElementContent({ el, live }: { el: DesignElement; live: boolean }) {
  switch (el.t) {
    case "text":
      return <div style={textStyle(el)}>{el.text || " "}</div>;
    case "image": {
      const thumb = imageRefThumb(el.src);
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
            src={imageRefUrl(el.src)}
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
      return <Countdown el={el} live={live} />;
  }
}

/**
 * Diapositiva entera, a 1600×900 (hay que meterla en un FitStage).
 * `live`: en la gala (cuenta atrás corriendo y brasas); si no, quieta.
 */
export function DesignView({
  doc,
  live = false,
  reduce = false,
}: {
  doc: DesignDoc;
  live?: boolean;
  reduce?: boolean;
}) {
  return (
    <div className="absolute inset-0 overflow-hidden" style={{ width: CANVAS_W, height: CANVAS_H }}>
      <DesignBackdrop bg={doc.bg} live={live} reduce={reduce} />
      {doc.els.map((el) => (
        <div key={el.id} style={elementBox(el)}>
          <ElementContent el={el} live={live} />
        </div>
      ))}
    </div>
  );
}

/** Miniatura quieta de una diapositiva libre. */
export function DesignThumb({ doc, className = "" }: { doc: DesignDoc; className?: string }) {
  return (
    <FitStage className={`aspect-video ${className}`}>
      <DesignView doc={doc} />
    </FitStage>
  );
}
