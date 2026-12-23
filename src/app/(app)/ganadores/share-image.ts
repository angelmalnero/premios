// Imagen vertical (1080×1920, como una historia) de un ganador, hecha en el
// navegador con canvas para mandarla por WhatsApp o subirla a historias.

const W = 1080;
const H = 1920;
const BG = "#0a1011";
const PRIMARY = "#f2a366";
const ON_PRIMARY = "#141f21";
const FG = "#ffffff";
const MUTE = "rgba(255,255,255,0.8)";
const DEEP = "#072533";
const TEAL = "#639da7";

export type ShareCard = {
  eventName: string;
  category: string;
  winner: string;
  /** "7 votos de 17", o vacío si la categoría oculta los votos. */
  detail: string;
  image: string | null;
  /** Texto de la barra bajo la foto. */
  badge?: string;
  /** Dibujo del personaje del premio, tal como está en la página. */
  mascot?: SVGSVGElement | null;
};

function cssVar(name: string, fallback: string) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("imagen"));
    img.src = src;
  });
}

function dataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("lectura"));
    reader.readAsDataURL(blob);
  });
}

/** Zona del dibujo que se exporta: con sitio para sombreros altos y alas. */
const MASCOT_BOX = { x: -40, y: -150, w: 480, h: 650 };

/** Convierte el personaje en imagen. El logo de la ropa va dentro: un SVG suelto no carga nada de fuera. */
async function mascotImage(svg: SVGSVGElement) {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  const { x, y, w, h } = MASCOT_BOX;
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
  copy.setAttribute("width", String(w * 2));
  copy.setAttribute("height", String(h * 2));
  copy.removeAttribute("class");
  for (const image of copy.querySelectorAll("image")) {
    const href = image.getAttribute("href");
    try {
      const response = href ? await fetch(href) : null;
      if (!response?.ok) throw new Error("logo");
      image.setAttribute("href", await dataUrl(await response.blob()));
    } catch {
      image.remove();
    }
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    return await loadImage(url);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Parte el texto en líneas que caben en `width`; como mucho `max` líneas. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width <= width || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length > max) {
    const kept = lines.slice(0, max);
    let last = kept[max - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1);
    kept[max - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

/** El tamaño de letra más grande (hasta `start`) con el que el texto cabe en `max` líneas. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  family: string,
  weight: string,
  start: number,
  min: number,
  width: number,
  max: number,
) {
  for (let size = start; size >= min; size -= 4) {
    ctx.font = `${weight} ${size}px ${family}`;
    const words = text.split(/\s+/).filter(Boolean);
    const fits = words.every((w) => ctx.measureText(w).width <= width);
    if (fits && wrap(ctx, text, width, 99).length <= max) return size;
  }
  ctx.font = `${weight} ${min}px ${family}`;
  return min;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function makeShareImage(card: ShareCard): Promise<Blob> {
  await document.fonts.ready;
  const serif = cssVar("--font-serif", "Georgia, serif");
  const sans = cssVar("--font-sans", "system-ui, sans-serif");

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");

  // Fondo: noche con resplandor naranja arriba a la izquierda.
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(120, 0, 0, 120, 0, 1300);
  glow.addColorStop(0, "rgba(242,163,102,0.55)");
  glow.addColorStop(1, "rgba(242,163,102,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  const low = ctx.createRadialGradient(W, H, 0, W, H, 1000);
  low.addColorStop(0, "rgba(7,37,51,0.95)");
  low.addColorStop(1, "rgba(7,37,51,0)");
  ctx.fillStyle = low;
  ctx.fillRect(0, 0, W, H);

  // Nombre de los premios.
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = PRIMARY;
  fitFont(ctx, card.eventName.toUpperCase(), sans, "800", 52, 30, W - 160, 1);
  ctx.fillText(card.eventName.toUpperCase(), W / 2, 170);
  ctx.fillRect(W / 2 - 60, 205, 120, 5);

  // Foto con marco naranja y resplandor.
  const size = 740;
  const x = (W - size) / 2;
  const y = 290;
  ctx.save();
  ctx.shadowColor = "rgba(242,163,102,0.6)";
  ctx.shadowBlur = 70;
  ctx.fillStyle = PRIMARY;
  roundRect(ctx, x - 8, y - 8, size + 16, size + 96, 28);
  ctx.fill();
  ctx.restore();

  ctx.save();
  roundRect(ctx, x, y, size, size, 22);
  ctx.clip();
  let drawn = false;
  if (card.image) {
    try {
      const img = await loadImage(card.image);
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      ctx.drawImage(
        img,
        (img.naturalWidth - side) / 2,
        (img.naturalHeight - side) / 2,
        side,
        side,
        x,
        y,
        size,
        size,
      );
      drawn = true;
    } catch {
      // Sin foto: iniciales.
    }
  }
  if (!drawn) {
    ctx.fillStyle = DEEP;
    ctx.fillRect(x, y, size, size);
    ctx.fillStyle = TEAL;
    ctx.font = `260px ${serif}`;
    ctx.textBaseline = "middle";
    const initials = card.winner
      .split(/\s+/)
      .map((p) => p[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase();
    ctx.fillText(initials, W / 2, y + size / 2);
    ctx.textBaseline = "alphabetic";
  }
  ctx.restore();

  // El personaje del premio, de pie sobre la barra y saliéndose del marco.
  if (card.mascot) {
    try {
      const img = await mascotImage(card.mascot);
      const h = 560;
      const w = (h * MASCOT_BOX.w) / MASCOT_BOX.h;
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.55)";
      ctx.shadowBlur = 36;
      ctx.shadowOffsetY = 10;
      ctx.beginPath();
      ctx.rect(0, 0, W, y + size);
      ctx.clip();
      ctx.drawImage(img, W - w - 50, y + size - h, w, h);
      ctx.restore();
    } catch {
      // Sin personaje, la imagen sale igual.
    }
  }

  // Barra bajo la foto.
  ctx.fillStyle = ON_PRIMARY;
  ctx.font = `800 40px ${sans}`;
  ctx.fillText((card.badge ?? "Ganador").toUpperCase(), W / 2, y + size + 60);

  // Categoría, ganador y votos.
  let cursor = y + size + 200;
  ctx.fillStyle = PRIMARY;
  const catSize = fitFont(ctx, card.category.toUpperCase(), sans, "800", 50, 32, W - 160, 2);
  for (const line of wrap(ctx, card.category.toUpperCase(), W - 160, 2)) {
    ctx.fillText(line, W / 2, cursor);
    cursor += catSize * 1.15;
  }

  cursor += 70;
  ctx.fillStyle = FG;
  const nameSize = fitFont(ctx, card.winner, serif, "400", 150, 70, W - 140, 2);
  for (const line of wrap(ctx, card.winner, W - 140, 2)) {
    ctx.fillText(line, W / 2, cursor + nameSize * 0.2);
    cursor += nameSize * 1.02;
  }

  if (card.detail) {
    cursor += 40;
    ctx.fillStyle = MUTE;
    ctx.font = `600 40px ${sans}`;
    ctx.fillText(card.detail, W / 2, cursor);
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("png"))), "image/png"),
  );
}

/** Comparte la imagen (WhatsApp, historias…) o, si no se puede, la descarga. */
export async function shareImage(blob: Blob, fileName: string, title: string) {
  const file = new File([blob], fileName, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return "shared" as const;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled" as const;
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded" as const;
}
