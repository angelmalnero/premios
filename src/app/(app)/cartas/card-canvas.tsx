"use client";

import { useEffect, useRef, useState } from "react";
import { CARD_H, CARD_W, type CardFonts, describeCard, drawCard } from "@/lib/card-draw";
import type { CardSpec } from "@/lib/cards";

const loading = new Map<string, Promise<HTMLImageElement | null>>();

/** La misma foto se pide una vez; si falla, la carta sale con iniciales. */
function loadPhoto(src: string) {
  let found = loading.get(src);
  if (!found) {
    found = new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => {
        loading.delete(src);
        resolve(null);
      };
      img.src = src;
    });
    loading.set(src, found);
    // No se guardan todas las fotos grandes en memoria.
    if (loading.size > 40) loading.delete(loading.keys().next().value!);
  }
  return found;
}

let fonts: Promise<CardFonts> | null = null;
function loadFonts() {
  fonts ??= (async () => {
    const css = getComputedStyle(document.documentElement);
    const serif = css.getPropertyValue("--font-serif").trim() || "Georgia, serif";
    const sans = css.getPropertyValue("--font-sans").trim() || "system-ui, sans-serif";
    // El canvas no espera a las letras: hay que tenerlas cargadas antes.
    await Promise.allSettled([document.fonts.load(`400 40px ${serif}`), document.fonts.load(`800 40px ${sans}`)]);
    return { serif, sans };
  })();
  return fonts;
}

/** Dibuja la carta en un canvas nuevo, a su tamaño de impresión. */
export async function renderCard(spec: CardSpec, src: string | null) {
  const [family, img] = await Promise.all([loadFonts(), src ? loadPhoto(src) : null]);
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  drawCard(ctx, spec, img && { image: img, w: img.naturalWidth, h: img.naturalHeight }, family);
  return canvas;
}

/**
 * Una carta en la página. Con `lazy` solo ocupa memoria mientras está cerca
 * de la pantalla: en un móvil, cien cartas a la vez no caben.
 */
export function CardCanvas({
  spec,
  src,
  scale = 1,
  lazy = false,
  className = "",
}: {
  spec: CardSpec;
  src: string | null;
  scale?: number;
  lazy?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [near, setNear] = useState(!lazy);

  useEffect(() => {
    const canvas = ref.current;
    if (!lazy || !canvas) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "600px 0px" });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, [lazy]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (!near) {
      canvas.width = 0;
      canvas.height = 0;
      return;
    }
    let cancelled = false;
    void Promise.all([loadFonts(), src ? loadPhoto(src) : null]).then(([family, img]) => {
      if (cancelled) return;
      requestAnimationFrame(() => {
        if (cancelled) return;
        canvas.width = CARD_W * scale;
        canvas.height = CARD_H * scale;
        const ctx = canvas.getContext("2d");
        if (ctx) drawCard(ctx, spec, img && { image: img, w: img.naturalWidth, h: img.naturalHeight }, family, scale);
      });
    });
    return () => {
      cancelled = true;
    };
  }, [near, spec, src, scale]);

  return <canvas ref={ref} role="img" aria-label={describeCard(spec)} className={`card-canvas ${className}`} />;
}
