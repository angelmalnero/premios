// Dibuja una carta en un canvas de 750×1050: el tamaño de una carta de
// verdad (56 × 78,2 mm) a unos 340 puntos por pulgada. Lo que se ve en la
// página es lo mismo que se descarga.
import { dice, sceneBack, sceneFront, type ScenePalette, twinkle } from "./card-scenes";
import { CARD_RARITIES, CARD_STYLES, CARD_TONES, type CardSpec, type CardTone } from "./cards";
import { initials } from "./format";

export const CARD_W = 750;
export const CARD_H = 1050;

type Ctx = CanvasRenderingContext2D;
type Photo = { image: CanvasImageSource; w: number; h: number } | null;
export type CardFonts = { serif: string; sans: string };

const INK = "#1b1410";
const PAPER = "#f4ead2";

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function vertical(ctx: Ctx, y: number, h: number, ...stops: string[]) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function diagonal(ctx: Ctx, ...stops: string[]) {
  const g = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** Texto de una línea: la letra más grande con la que cabe. */
function fitLine(ctx: Ctx, text: string, font: (size: number) => string, start: number, min: number, width: number) {
  let size = start;
  ctx.font = font(size);
  while (size > min && ctx.measureText(text).width > width) ctx.font = font(--size);
  let shown = text;
  while (shown.length > 1 && ctx.measureText(shown).width > width) shown = `${shown.slice(0, -2).trimEnd()}…`;
  return { size, text: shown };
}

/** La foto llena el hueco, con el encuadre elegido. Sin foto, iniciales. */
function photo(ctx: Ctx, spec: CardSpec, img: Photo, x: number, y: number, w: number, h: number, r: number, fonts: CardFonts) {
  const tone = CARD_TONES[spec.tone];
  ctx.save();
  box(ctx, x, y, w, h, r);
  ctx.clip();
  if (img) {
    const cover = Math.min(img.w / w, img.h / h) / spec.crop.zoom;
    const sw = w * cover;
    const sh = h * cover;
    ctx.drawImage(img.image, (img.w - sw) * spec.crop.x, (img.h - sh) * spec.crop.y, sw, sh, x, y, w, h);
  } else {
    ctx.fillStyle = vertical(ctx, y, h, tone.base, tone.dark);
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = tone.light;
    ctx.globalAlpha = 0.85;
    ctx.font = `400 ${Math.min(w, h) * 0.5}px ${fonts.serif}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(initials(spec.name || "?"), x + w / 2, y + h / 2);
  }
  ctx.restore();
}

/** El símbolo de cada color, dentro de un círculo de radio `r`. */
function symbol(ctx: Ctx, tone: CardTone, x: number, y: number, r: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(r / 10, r / 10);
  ctx.fillStyle = color;
  ctx.beginPath();
  switch (tone) {
    case "fuego":
      ctx.moveTo(0.5, -9);
      ctx.bezierCurveTo(2, -4, 7, -2, 6, 3.5);
      ctx.bezierCurveTo(5.4, 7.2, 2.6, 8.6, 0, 8.6);
      ctx.bezierCurveTo(-3.6, 8.6, -6.2, 6, -6, 2.4);
      ctx.bezierCurveTo(-5.9, 0, -4.4, -1.4, -3.6, -3.4);
      ctx.bezierCurveTo(-2.4, -1.8, -2, -1.2, -1.4, -0.6);
      ctx.bezierCurveTo(-0.6, -3.4, -1, -6.4, 0.5, -9);
      break;
    case "agua":
      ctx.moveTo(0, -9);
      ctx.bezierCurveTo(3, -4, 6.2, -0.6, 6.2, 3);
      ctx.bezierCurveTo(6.2, 6.6, 3.4, 8.6, 0, 8.6);
      ctx.bezierCurveTo(-3.4, 8.6, -6.2, 6.6, -6.2, 3);
      ctx.bezierCurveTo(-6.2, -0.6, -3, -4, 0, -9);
      break;
    case "bosque":
      ctx.moveTo(7.5, -7.5);
      ctx.bezierCurveTo(8.5, 2, 4, 7, -2.6, 5.6);
      ctx.lineTo(-6.4, 8.6);
      ctx.lineTo(-7.8, 7.2);
      ctx.lineTo(-4.8, 3.6);
      ctx.bezierCurveTo(-6.6, -3, -1, -7.4, 7.5, -7.5);
      break;
    case "sol":
      for (let i = 0; i < 20; i++) {
        const a = (i * Math.PI) / 10;
        const d = i % 2 ? 5.4 : 9;
        ctx.lineTo(Math.sin(a) * d, -Math.cos(a) * d);
      }
      break;
    case "noche":
      ctx.arc(-0.5, 0, 8, -1.05, 1.05, true);
      ctx.arc(3.4, 0, 6.9, 1.6, -1.6, false);
      break;
    case "acero":
      for (let i = 0; i < 6; i++) ctx.lineTo(Math.sin((i * Math.PI) / 3) * 8.4, -Math.cos((i * Math.PI) / 3) * 8.4);
      ctx.closePath();
      ctx.moveTo(3.4, 0);
      ctx.arc(0, 0, 3.4, 0, Math.PI * 2, true);
      break;
  }
  ctx.closePath();
  ctx.fill("evenodd");
  ctx.restore();
}

function orb(ctx: Ctx, spec: CardSpec, x: number, y: number, r: number) {
  const tone = CARD_TONES[spec.tone];
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, tone.light);
  g.addColorStop(0.55, tone.base);
  g.addColorStop(1, tone.dark);
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function star(ctx: Ctx, x: number, y: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.44 : r;
    ctx.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
  }
  ctx.closePath();
}

/** Estrellas de la rareza, terminando en `right`. */
function stars(ctx: Ctx, spec: CardSpec, right: number, y: number, r: number) {
  const { stars: n, color } = CARD_RARITIES[spec.rarity];
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(0,0,0,0.65)";
  ctx.lineWidth = r * 0.28;
  ctx.lineJoin = "round";
  for (let i = 0; i < n; i++) {
    star(ctx, right - r - i * r * 2.15, y, r);
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
  return right - n * r * 2.15;
}

type Piece = { bold: string; text: string; italic?: boolean };

function wrapPiece(ctx: Ctx, piece: Piece, size: number, width: number, family: string) {
  const style = piece.italic ? "italic " : "";
  const words = [
    ...piece.bold.split(/\s+/).filter(Boolean).map((w) => ({ w, bold: true })),
    ...piece.text.split(/\s+/).filter(Boolean).map((w) => ({ w, bold: false })),
  ];
  const lines: { w: string; bold: boolean; x: number }[][] = [[]];
  let x = 0;
  for (const word of words) {
    ctx.font = `${style}${word.bold ? 800 : 500} ${size}px ${family}`;
    const wide = ctx.measureText(word.w).width;
    if (x > 0 && x + wide > width) {
      lines.push([]);
      x = 0;
    }
    lines[lines.length - 1].push({ ...word, x });
    x += wide + size * 0.27;
  }
  return lines;
}

/** Párrafos con la primera parte en negrita, tan grandes como quepan. */
function paragraphs(ctx: Ctx, pieces: Piece[], x: number, y: number, w: number, h: number, start: number, min: number, color: string, family: string) {
  if (!pieces.length) return;
  let size = start;
  let laid = pieces.map((p) => wrapPiece(ctx, p, size, w, family));
  const height = () => laid.reduce((sum, l) => sum + l.length * size * 1.24, 0) + (laid.length - 1) * size * 0.5;
  while (size > min && height() > h) {
    size -= 1;
    laid = pieces.map((p) => wrapPiece(ctx, p, size, w, family));
  }
  let cursor = y + Math.max(0, (h - height()) / 2) + size * 0.92;
  ctx.fillStyle = color;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  laid.forEach((lines, i) => {
    const style = pieces[i].italic ? "italic " : "";
    for (const line of lines) {
      for (const word of line) {
        ctx.font = `${style}${word.bold ? 800 : 500} ${size}px ${family}`;
        ctx.fillText(word.w, x + word.x, cursor);
      }
      cursor += size * 1.24;
    }
    cursor += size * 0.5;
  });
}

const piecesOf = (spec: CardSpec): Piece[] => [
  ...spec.moves.filter((m) => m.name || m.text).map((m) => ({ bold: m.name ? `${m.name}.` : "", text: m.text })),
  ...(spec.quote ? [{ bold: "", text: `«${spec.quote}»`, italic: true }] : []),
];

/** Borde metálico: dorado en las legendarias, del color de la rareza en las épicas. */
function metal(ctx: Ctx, spec: CardSpec) {
  if (spec.rarity === "fullart") return diagonal(ctx, "#8fa0a9", "#ffffff", "#b8e0ee", "#f6d9f0", "#fff7d6", "#ffffff", "#8fa0a9");
  if (spec.rarity === "legendaria" || spec.rarity === "dorada") return diagonal(ctx, "#8a5a12", "#ffe9a8", "#c98a1c", "#fff3c9", "#9a6716");
  if (spec.rarity === "epica") return diagonal(ctx, "#5a3b8c", "#e6d4ff", "#8d63c9", "#f3eaff", "#5a3b8c");
  if (spec.rarity === "rara") return diagonal(ctx, "#4d7488", "#e2f4fd", "#7fa9bd", "#f1faff", "#4d7488");
  return "#7d888e";
}

/** Brillo impreso sobre la foto: rayas en las raras y galaxia en las épicas. */
function holo(ctx: Ctx, spec: CardSpec, x: number, y: number, w: number, h: number) {
  if (spec.rarity !== "rara" && spec.rarity !== "epica") return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = "screen";
  if (spec.rarity === "rara") {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    for (let i = 0; i <= 10; i++) g.addColorStop(i / 10, i % 2 ? "rgba(150,220,255,0.3)" : "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  } else {
    const roll = dice(97);
    for (let i = 0; i < 120; i++) {
      const cx = x + roll() * w;
      const cy = y + roll() * h;
      const r = 4 + roll() ** 3 * 58;
      // Sobre la cara, casi nada.
      const near = Math.hypot((cx - x) / w - 0.5, (cy - y) / h - 0.45) < 0.3;
      ctx.globalAlpha = near ? 0.22 : 1;
      const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r);
      const hue = 190 + roll() * 170;
      g.addColorStop(0, `hsla(${hue}, 100%, 82%, 0.5)`);
      g.addColorStop(0.8, `hsla(${hue}, 100%, 62%, 0.2)`);
      g.addColorStop(1, `hsla(${hue}, 100%, 60%, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 0; i < 34; i++) twinkle(ctx, x + ((roll() * 0.6 + 0.7) % 1) * w, y + roll() * h, 5 + roll() * 12, "rgba(255,255,255,0.8)");
  }
  ctx.restore();
}

/** Hilos muy finos sobre el marco, para que no quede plano. */
function grain(ctx: Ctx, color: string) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.5;
  for (let i = -CARD_H; i < CARD_W; i += 13) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.bezierCurveTo(i + 260, CARD_H * 0.3, i + 420, CARD_H * 0.7, i + CARD_H, CARD_H);
    ctx.stroke();
  }
  ctx.restore();
}

function footer(ctx: Ctx, spec: CardSpec, x: number, y: number, width: number, color: string, fonts: CardFonts) {
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  const line = fitLine(ctx, spec.set, (s) => `600 ${s}px ${fonts.sans}`, 19, 13, width);
  ctx.fillText(line.text, x, y);
}

/* ───────────── Magia ───────────── */

function drawMagia(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts) {
  const tone = CARD_TONES[spec.tone];
  ctx.fillStyle = "#0c0908";
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.save();
  box(ctx, 26, 26, 698, 978, 30);
  ctx.clip();
  ctx.fillStyle = diagonal(ctx, tone.base, tone.dark, tone.base);
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  grain(ctx, "rgba(255,255,255,0.09)");
  ctx.restore();
  ctx.strokeStyle = metal(ctx, spec);
  ctx.lineWidth = 5;
  box(ctx, 26, 26, 698, 978, 30);
  ctx.stroke();

  const plate = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.5)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    ctx.fillStyle = vertical(ctx, y, h, "#fffaf0", tone.light);
    box(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = tone.dark;
    ctx.lineWidth = 3;
    box(ctx, x, y, w, h, r);
    ctx.stroke();
  };

  // Foto con marco doble.
  ctx.fillStyle = "#0c0908";
  ctx.fillRect(60, 118, 630, 490);
  photo(ctx, spec, img, 66, 124, 618, 478, 0, fonts);
  holo(ctx, spec, 66, 124, 618, 478);
  ctx.strokeStyle = metal(ctx, spec);
  ctx.lineWidth = 4;
  ctx.strokeRect(62, 120, 626, 486);

  // Nombre y coste.
  plate(46, 46, 658, 70, 35);
  const costs = spec.cost > 5 ? [String(spec.cost - 1), ""] : Array.from({ length: spec.cost }, () => "");
  let right = 688;
  for (const text of [...costs].reverse()) {
    orb(ctx, spec, right - 20, 81, 20);
    if (text) {
      ctx.fillStyle = "#fff";
      ctx.font = `800 26px ${fonts.sans}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, right - 20, 83);
    } else symbol(ctx, spec.tone, right - 20, 81, 13, "#fff");
    right -= 45;
  }
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const name = fitLine(ctx, spec.name, (s) => `400 ${s}px ${fonts.serif}`, 44, 24, right - 84);
  ctx.fillText(name.text, 72, 83);

  // Tipo y rareza.
  plate(46, 612, 658, 56, 28);
  const gem = stars(ctx, spec, 684, 640, 13);
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const kind = fitLine(ctx, spec.kind, (s) => `700 ${s}px ${fonts.sans}`, 27, 17, gem - 90);
  ctx.fillText(kind.text, 72, 642);

  // Pergamino.
  ctx.fillStyle = vertical(ctx, 676, 272, PAPER, "#e4d3ab");
  box(ctx, 60, 676, 630, 272, 8);
  ctx.fill();
  ctx.save();
  ctx.clip();
  symbol(ctx, spec.tone, 375, 812, 118, "rgba(90,60,20,0.08)");
  ctx.restore();
  ctx.strokeStyle = tone.dark;
  ctx.lineWidth = 3;
  box(ctx, 60, 676, 630, 272, 8);
  ctx.stroke();
  paragraphs(ctx, piecesOf(spec), 86, 692, 578, spec.power ? 218 : 240, 29, 16, INK, fonts.sans);

  footer(ctx, spec, 66, 983, 430, "rgba(255,255,255,0.85)", fonts);
  if (spec.power || spec.guard) {
    plate(548, 922, 156, 66, 16);
    ctx.fillStyle = INK;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const pt = fitLine(ctx, [spec.power, spec.guard].filter(Boolean).join(" / "), (s) => `800 ${s}px ${fonts.sans}`, 42, 16, 134);
    ctx.fillText(pt.text, 626, 957);
  }
}

/* ───────────── Piratas ───────────── */

function drawPiratas(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts) {
  const tone = CARD_TONES[spec.tone];
  ctx.fillStyle = metal(ctx, spec);
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.fillStyle = tone.dark;
  box(ctx, 16, 16, 718, 1018, 26);
  ctx.fill();
  ctx.fillStyle = vertical(ctx, 26, 998, tone.light, tone.base);
  box(ctx, 26, 26, 698, 998, 20);
  ctx.fill();
  ctx.fillStyle = tone.dark;
  ctx.fillRect(46, 46, 658, 840);
  photo(ctx, spec, img, 50, 50, 650, 832, 0, fonts);
  holo(ctx, spec, 50, 50, 650, 832);

  ctx.save();
  box(ctx, 26, 26, 698, 998, 20);
  ctx.clip();
  // Sombra arriba y abajo para que se lea todo.
  ctx.fillStyle = vertical(ctx, 50, 186, "rgba(0,0,0,0.62)", "rgba(0,0,0,0)");
  ctx.fillRect(50, 50, 650, 186);
  ctx.fillStyle = vertical(ctx, 520, 504, "rgba(0,0,0,0)", `${tone.dark}f2`);
  ctx.fillRect(50, 520, 650, 362);
  ctx.fillStyle = tone.dark;
  ctx.fillRect(26, 960, 698, 64);

  // Banda del nombre, cortada en diagonal.
  ctx.fillStyle = vertical(ctx, 858, 100, tone.base, tone.dark);
  ctx.beginPath();
  ctx.moveTo(26, 876);
  ctx.lineTo(724, 846);
  ctx.lineTo(724, 950);
  ctx.lineTo(26, 966);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = metal(ctx, spec);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(26, 876);
  ctx.lineTo(724, 846);
  ctx.moveTo(724, 950);
  ctx.lineTo(26, 966);
  ctx.stroke();
  ctx.restore();

  // Coste, con su símbolo debajo.
  orb(ctx, spec, 92, 92, 48);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(92, 92, 48, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = `900 62px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(spec.cost), 92, 96);
  symbol(ctx, spec.tone, 92, 172, 20, "#fff");

  // Poder, grande y con contorno.
  if (spec.power) {
    ctx.textAlign = "right";
    ctx.textBaseline = "alphabetic";
    const power = fitLine(ctx, spec.power, (s) => `900 ${s}px ${fonts.sans}`, 92, 40, 420);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0,0,0,0.85)";
    ctx.lineWidth = 12;
    ctx.strokeText(power.text, 698, 122);
    ctx.fillStyle = "#fff";
    ctx.fillText(power.text, 698, 122);
    ctx.font = `800 22px ${fonts.sans}`;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText("Poder", 698, 152);
  }

  // Contraataque, en vertical a la izquierda.
  if (spec.guard) {
    ctx.save();
    ctx.translate(60, 640);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const guard = fitLine(ctx, `Contraataque ${spec.guard}`, (s) => `800 ${s}px ${fonts.sans}`, 26, 16, 360);
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(0,0,0,0.75)";
    ctx.lineWidth = 7;
    ctx.strokeText(guard.text, 0, 0);
    ctx.fillStyle = "#fff";
    ctx.fillText(guard.text, 0, 0);
    ctx.restore();
  }

  // Efectos.
  const pieces = piecesOf(spec);
  if (pieces.length) {
    ctx.fillStyle = "rgba(255,252,244,0.9)";
    box(ctx, 50, 660, 650, 178, 12);
    ctx.fill();
    ctx.fillStyle = tone.base;
    box(ctx, 50, 672, 7, 154, 3);
    ctx.fill();
    paragraphs(ctx, pieces, 78, 670, 602, 158, 26, 14, INK, fonts.sans);
  }

  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.translate(375, 911);
  ctx.rotate(-0.032);
  const name = fitLine(ctx, spec.name, (s) => `400 ${s}px ${fonts.serif}`, 76, 32, 640);
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.lineWidth = 9;
  ctx.strokeText(name.text, 0, 2);
  ctx.fillText(name.text, 0, 2);
  ctx.restore();

  const left = stars(ctx, spec, 698, 993, 14);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff";
  const line = fitLine(ctx, [spec.kind, spec.set].filter(Boolean).join(", "), (s) => `700 ${s}px ${fonts.sans}`, 24, 14, left - 70);
  ctx.fillText(line.text, 52, 994);
}

/* ───────────── Criaturas ───────────── */

function drawCriaturas(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts) {
  const tone = CARD_TONES[spec.tone];
  ctx.fillStyle = metal(ctx, spec);
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.save();
  box(ctx, 32, 32, 686, 986, 20);
  ctx.clip();
  ctx.fillStyle = diagonal(ctx, tone.light, tone.base, tone.light);
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  // Rayos que salen de detrás de la foto.
  ctx.fillStyle = "rgba(255,255,255,0.2)";
  for (let i = 0; i < 18; i++) {
    const a = (i * Math.PI) / 9;
    ctx.beginPath();
    ctx.moveTo(375, 330);
    ctx.lineTo(375 + Math.cos(a) * 1200, 330 + Math.sin(a) * 1200);
    ctx.lineTo(375 + Math.cos(a + 0.16) * 1200, 330 + Math.sin(a + 0.16) * 1200);
    ctx.fill();
  }
  ctx.restore();

  // Nombre y puntos de vida.
  orb(ctx, spec, 674, 82, 27);
  symbol(ctx, spec.tone, 674, 82, 18, "#fff");
  ctx.textBaseline = "alphabetic";
  let right = 636;
  if (spec.power) {
    ctx.fillStyle = tone.dark;
    ctx.textAlign = "right";
    ctx.font = `900 50px ${fonts.sans}`;
    ctx.fillText(spec.power, right, 100);
    right -= ctx.measureText(spec.power).width + 8;
    ctx.font = `800 22px ${fonts.sans}`;
    ctx.fillText("PV", right, 100);
    right -= 46;
  }
  ctx.textAlign = "left";
  ctx.fillStyle = INK;
  const name = fitLine(ctx, spec.name, (s) => `800 ${s}px ${fonts.sans}`, 48, 24, right - 62);
  ctx.fillText(name.text, 58, 100);

  // Foto con bisel.
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = metal(ctx, spec);
  box(ctx, 54, 122, 642, 440, 10);
  ctx.fill();
  ctx.restore();
  photo(ctx, spec, img, 66, 134, 618, 416, 4, fonts);
  holo(ctx, spec, 66, 134, 618, 416);

  // Tipo, en una cinta sobre el borde de la foto.
  ctx.fillStyle = metal(ctx, spec);
  ctx.beginPath();
  ctx.moveTo(96, 544);
  ctx.lineTo(654, 544);
  ctx.lineTo(634, 586);
  ctx.lineTo(116, 586);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = INK;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const kind = fitLine(ctx, spec.kind, (s) => `700 ${s}px ${fonts.sans}`, 23, 15, 490);
  ctx.fillText(kind.text, 375, 566);

  // Ataques, sobre una base clara.
  ctx.fillStyle = "rgba(255,255,255,0.62)";
  box(ctx, 54, 600, 642, 284, 14);
  ctx.fill();
  const moves = spec.moves.filter((m) => m.name || m.text);
  const rowH = moves.length > 1 ? 142 : 284;
  moves.forEach((m, i) => {
    const y = 600 + i * rowH;
    if (i > 0) {
      ctx.fillStyle = `${tone.dark}66`;
      ctx.fillRect(78, y - 1, 594, 2);
    }
    const mid = m.text ? y + (moves.length > 1 ? 40 : 86) : y + rowH / 2;
    const energy = Math.min(4, Math.max(1, Math.min(spec.cost, 3) + i));
    for (let e = 0; e < energy; e++) {
      orb(ctx, spec, 92 + e * 40, mid, 17);
      symbol(ctx, spec.tone, 92 + e * 40, mid, 11, "#fff");
    }
    let end = 676;
    ctx.fillStyle = INK;
    ctx.textBaseline = "middle";
    if (m.damage) {
      ctx.textAlign = "right";
      ctx.font = `900 46px ${fonts.sans}`;
      ctx.fillText(m.damage, end, mid + 3);
      end -= ctx.measureText(m.damage).width + 16;
    }
    ctx.textAlign = "left";
    const x = 92 + energy * 40 - 6;
    const title = fitLine(ctx, m.name, (s) => `800 ${s}px ${fonts.sans}`, 34, 18, end - x);
    ctx.fillText(title.text, x, mid + 2);
    if (m.text) {
      paragraphs(ctx, [{ bold: "", text: m.text }], 78, mid + 26, 594, moves.length > 1 ? 68 : 130, 25, 14, INK, fonts.sans);
    }
  });

  // Debilidad y frase.
  ctx.fillStyle = tone.dark;
  box(ctx, 54, 894, 642, 44, 10);
  ctx.fill();
  const left = stars(ctx, spec, 684, 916, 13);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const weak = fitLine(ctx, spec.guard ? `Debilidad: ${spec.guard}` : "Sin debilidades conocidas", (s) => `700 ${s}px ${fonts.sans}`, 23, 14, left - 90);
  ctx.fillText(weak.text, 74, 918);
  if (spec.quote) paragraphs(ctx, [{ bold: "", text: spec.quote, italic: true }], 60, 942, 630, 44, 20, 13, INK, fonts.sans);
  footer(ctx, spec, 60, 1006, 620, tone.dark, fonts);
}

/* ───────────── Las buenas: full art, legendaria y dorada ───────────── */

const GOLDEN: ScenePalette = { base: "#b57a18", dark: "#3d2405", light: "#ffe9a8", glow: "#ffd873" };

const paletteOf = (spec: CardSpec): ScenePalette =>
  spec.rarity === "dorada" ? GOLDEN : { ...CARD_TONES[spec.tone], glow: { fuego: "#ffb14a", agua: "#7fe0ff", bosque: "#b8f07a", sol: "#fff0a0", noche: "#d58bff", acero: "#a8e6ff" }[spec.tone] };

function layer() {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  return { canvas, ctx: canvas.getContext("2d", { willReadFrequently: true })! };
}

/** La foto fundida con el fondo por los bordes. En las doradas, grabada en oro. */
function blended(spec: CardSpec, img: Photo, fonts: CardFonts) {
  const { canvas, ctx } = layer();
  const x = 45;
  const y = 70;
  const w = 660;
  const h = 700;
  photo(ctx, spec, img, x, y, w, h, 0, fonts);
  if (spec.rarity === "dorada") {
    const data = ctx.getImageData(x, y, w, h);
    const px = data.data;
    const stops = [[40, 20, 2], [142, 88, 14], [240, 184, 74], [255, 248, 218]];
    for (let i = 0; i < px.length; i += 4) {
      const row = Math.floor(i / 4 / w);
      const col = (i / 4) % w;
      let v = (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255;
      v = Math.min(1, Math.max(0, (v - 0.08) * 1.22));
      // Líneas finas, como en un billete.
      v = Math.min(0.999, Math.max(0, v + Math.sin((row + Math.sin(col / 46) * 7) * 1.25) * 0.055));
      const at = v * 3;
      const a = stops[Math.floor(at)];
      const b = stops[Math.floor(at) + 1];
      for (let c = 0; c < 3; c++) px[i + c] = a[c] + (b[c] - a[c]) * (at % 1);
    }
    ctx.putImageData(data, x, y);
  }
  // Óvalo suave.
  ctx.globalCompositeOperation = "destination-in";
  ctx.translate(x + w / 2, y + h / 2);
  ctx.scale(1, h / w);
  const fade = ctx.createRadialGradient(0, 0, w * 0.33, 0, 0, w * 0.5);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = fade;
  ctx.fillRect(-w, -w, w * 2, w * 2);
  return canvas;
}

/** Pinta un efecto por toda la carta, pero muy suave donde está la cara. */
function aroundFace(ctx: Ctx, mode: GlobalCompositeOperation, paint: (ctx: Ctx) => void) {
  const sheet = layer();
  paint(sheet.ctx);
  sheet.ctx.globalCompositeOperation = "destination-out";
  sheet.ctx.translate(375, 420);
  sheet.ctx.scale(1, 1.3);
  const hole = sheet.ctx.createRadialGradient(0, 0, 150, 0, 0, 400);
  hole.addColorStop(0, "rgba(0,0,0,0.88)");
  hole.addColorStop(1, "rgba(0,0,0,0)");
  sheet.ctx.fillStyle = hole;
  sheet.ctx.fillRect(-900, -900, 1800, 1800);
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.drawImage(sheet.canvas, 0, 0);
  ctx.restore();
}

/** Relieve de las cartas con textura: líneas curvas finísimas de luz y sombra. */
function texture(target: Ctx, alpha: number) {
  aroundFace(target, "overlay", (ctx) => {
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 150; i++) {
      ctx.strokeStyle = i % 2 ? `rgba(255,255,255,${alpha})` : `rgba(0,0,0,${alpha * 0.7})`;
      ctx.beginPath();
      ctx.arc(375, 1500, 430 + i * 8, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function hitArt(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts) {
  const palette = paletteOf(spec);
  if (spec.rarity === "fullart") {
    photo(ctx, spec, img, 0, 0, CARD_W, CARD_H, 0, fonts);
    // El color de la carta entra por los bordes, con su fondo especial.
    const edge = layer();
    sceneBack(edge.ctx, spec.tone, palette);
    edge.ctx.globalCompositeOperation = "destination-out";
    edge.ctx.translate(375, 440);
    edge.ctx.scale(1, 1.42);
    const hole = edge.ctx.createRadialGradient(0, 0, 265, 0, 0, 430);
    hole.addColorStop(0, "#000");
    hole.addColorStop(1, "rgba(0,0,0,0)");
    edge.ctx.fillStyle = hole;
    edge.ctx.fillRect(-900, -900, 1800, 1800);
    ctx.drawImage(edge.canvas, 0, 0);
    aroundFace(ctx, "soft-light", (c) => {
      c.globalAlpha = 0.75;
      c.fillStyle = diagonal(c, "#ff7ab8", "#ffe27a", "#7affc4", "#7ab8ff", "#d59bff", "#ff7ab8");
      c.fillRect(0, 0, CARD_W, CARD_H);
    });
    texture(ctx, 0.26);
    return;
  }
  sceneBack(ctx, spec.tone, palette);
  // Resplandor detrás de la persona.
  const glow = ctx.createRadialGradient(375, 410, 120, 375, 410, 430);
  glow.addColorStop(0, palette.glow);
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.drawImage(blended(spec, img, fonts), 0, 0);
  sceneFront(ctx, spec.tone, palette);
  texture(ctx, spec.rarity === "dorada" ? 0.3 : 0.14);
}

/** Letras con contorno; las mejores, en oro. */
function outlined(ctx: Ctx, spec: CardSpec, text: string, x: number, y: number, size: number, thick = 0.2) {
  ctx.lineJoin = "round";
  ctx.strokeStyle = "rgba(12,8,6,0.92)";
  ctx.lineWidth = size * thick;
  ctx.strokeText(text, x, y);
  if (spec.rarity === "fullart") ctx.fillStyle = "#fff";
  else {
    const g = ctx.createLinearGradient(0, y - size * 0.5, 0, y + size * 0.5);
    ["#fff8e0", "#ffd873", "#d3922a", "#ffeab0"].forEach((c, i) => g.addColorStop(i / 3, c));
    ctx.fillStyle = g;
  }
  ctx.fillText(text, x, y);
}

function drawHit(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts) {
  const palette = paletteOf(spec);
  hitArt(ctx, spec, img, fonts);

  ctx.fillStyle = vertical(ctx, 0, 190, "rgba(8,5,4,0.72)", "rgba(8,5,4,0)");
  ctx.fillRect(0, 0, CARD_W, 190);
  ctx.fillStyle = vertical(ctx, 600, 450, "rgba(8,5,4,0)", "rgba(8,5,4,0.78)", "rgba(8,5,4,0.94)");
  ctx.fillRect(0, 600, CARD_W, 450);

  const ringed = (x: number, y: number, r: number, text: string) => {
    orb(ctx, spec, x, y, r);
    ctx.strokeStyle = metal(ctx, spec);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = `900 ${r * 1.25}px ${fonts.sans}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (text) ctx.fillText(text, x, y + r * 0.08);
    else symbol(ctx, spec.tone, x, y, r * 0.66, "#fff");
  };
  const serif = (s: number) => `400 ${s}px ${fonts.serif}`;
  const heavy = (s: number) => `900 ${s}px ${fonts.sans}`;
  const words = CARD_STYLES[spec.style];
  ctx.textBaseline = "middle";

  let numbers: string[] = [];
  if (spec.style === "piratas") {
    // Coste y poder arriba; el nombre, enorme, abajo.
    ringed(92, 92, 46, String(spec.cost));
    if (spec.power) {
      ctx.textAlign = "right";
      const power = fitLine(ctx, spec.power, heavy, 94, 40, 440);
      outlined(ctx, spec, power.text, 702, 92, power.size, 0.16);
    }
    ctx.textAlign = "center";
    const name = fitLine(ctx, spec.name, serif, 100, 38, 640);
    outlined(ctx, spec, name.text, 375, 742, name.size);
    if (spec.guard) numbers = [`${words.guard} ${spec.guard}`];
  } else {
    // Nombre arriba, como en las cartas normales, pero suelto sobre la foto.
    ringed(676, 88, 34, "");
    let right = 628;
    if (spec.style === "criaturas" && spec.power) {
      ctx.textAlign = "right";
      const hp = fitLine(ctx, spec.power, heavy, 60, 30, 200);
      outlined(ctx, spec, hp.text, right, 90, hp.size, 0.2);
      right -= ctx.measureText(hp.text).width + 60;
      ctx.font = `800 24px ${fonts.sans}`;
      ctx.textAlign = "left";
      outlined(ctx, spec, "PV", right + 14, 100, 24, 0.3);
    } else if (spec.style === "magia") {
      right -= 14;
      ctx.textAlign = "right";
      ctx.font = heavy(46);
      outlined(ctx, spec, String(spec.cost), right, 90, 46);
      right -= 44;
      numbers = [spec.power && `${words.power} ${spec.power}`, spec.guard && `${words.guard} ${spec.guard}`].filter(Boolean) as string[];
    }
    if (spec.style === "criaturas") numbers = [spec.guard ? `${words.guard}: ${spec.guard}` : ""].filter(Boolean);
    ctx.textAlign = "left";
    const name = fitLine(ctx, spec.name, spec.style === "magia" ? serif : heavy, spec.style === "magia" ? 66 : 58, 26, right - 62);
    outlined(ctx, spec, name.text, 50, 90, name.size);
  }

  // Línea de tipo con filetes metálicos.
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff";
  const kind = fitLine(ctx, spec.award || spec.kind, (s) => `700 ${s}px ${fonts.sans}`, 26, 16, 480);
  const half = ctx.measureText(kind.text).width / 2 + 18;
  ctx.fillText(kind.text, 375, 813);
  ctx.fillStyle = metal(ctx, spec);
  ctx.fillRect(56, 811, Math.max(0, 319 - half), 3);
  ctx.fillRect(375 + half, 811, Math.max(0, 319 - half), 3);

  const pieces = [
    ...spec.moves
      .filter((m) => m.name || m.text)
      .map((m) => ({ bold: [m.name && `${m.name}.`, spec.style === "criaturas" && m.damage].filter(Boolean).join(" "), text: m.text })),
    ...(spec.quote ? [{ bold: "", text: `«${spec.quote}»`, italic: true }] : []),
  ];
  paragraphs(ctx, pieces, 56, 834, 638, 128, 25, 13, "#fff", fonts.sans);

  const left = stars(ctx, spec, 694, 990, 13);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = palette.light;
  const line = fitLine(ctx, numbers.join("    ") || spec.set, (s) => `800 ${s}px ${fonts.sans}`, 25, 14, left - 74);
  ctx.fillText(line.text, 56, 990);

  // Filo metálico; las doradas llevan doble marco.
  ctx.strokeStyle = metal(ctx, spec);
  ctx.lineWidth = spec.rarity === "fullart" ? 18 : 26;
  box(ctx, 4, 4, CARD_W - 8, CARD_H - 8, 34);
  ctx.stroke();
  if (spec.rarity === "dorada") {
    ctx.lineWidth = 4;
    box(ctx, 28, 28, CARD_W - 56, CARD_H - 56, 20);
    ctx.stroke();
  }
}

/* ───────────── Edición manga (ganadores) ───────────── */

type Point = readonly [number, number];

function polygon(ctx: Ctx, points: readonly Point[]) {
  ctx.beginPath();
  for (const [x, y] of points) ctx.lineTo(x, y);
  ctx.closePath();
}

/**
 * Pasa un trozo de la foto a tinta: negro en las sombras, trama de puntos en
 * los medios, papel en las luces y los contornos repasados.
 */
function inked(spec: CardSpec, img: NonNullable<Photo>, w: number, h: number, zoom: number, dx: number, dy: number) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const cover = Math.min(img.w / w, img.h / h) / (spec.crop.zoom * zoom);
  const sw = w * cover;
  const sh = h * cover;
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  ctx.drawImage(img.image, (img.w - sw) * clamp(spec.crop.x + dx), (img.h - sh) * clamp(spec.crop.y + dy), sw, sh, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const light = new Float32Array(w * h);
  const counts = new Uint32Array(256);
  for (let i = 0; i < light.length; i++) {
    light[i] = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11;
    counts[light[i] | 0]++;
  }
  // Contraste a tope: el 4 % más oscuro es negro y el 8 % más claro, blanco.
  const level = (share: number) => {
    let sum = 0;
    for (let v = 0; v < 256; v++) if ((sum += counts[v]) >= light.length * share) return v;
    return 255;
  };
  const low = level(0.04);
  const span = Math.max(30, level(0.92) - low);
  const step = 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const v = (light[i] - low) / span;
      const right = light[y * w + Math.min(w - 1, x + step)] - light[y * w + Math.max(0, x - step)];
      const down = light[Math.min(h - 1, y + step) * w + x] - light[Math.max(0, y - step) * w + x];
      const edge = Math.abs(right) + Math.abs(down) > span * 0.42;
      // Trama a 45 grados: el punto crece según oscurece.
      const u = ((x + y) % 8) - 3.5;
      const t = ((x - y + 8000) % 8) - 3.5;
      const dot = u * u + t * t < (0.8 - v) * 26;
      const ink = v < 0.2 || edge || (v < 0.74 && dot);
      px[i * 4] = ink ? 16 : 250;
      px[i * 4 + 1] = ink ? 14 : 247;
      px[i * 4 + 2] = ink ? 18 : 238;
      px[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(data, 0, 0);
  return canvas;
}

/** Líneas de velocidad hacia un punto. */
function speed(ctx: Ctx, cx: number, cy: number, inner: number, count: number, color: string) {
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    // Irregulares pero siempre iguales: la carta no cambia al redibujarla.
    const jitter = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    const a = ((i + jitter * 0.7) / count) * Math.PI * 2;
    const near = inner * (0.8 + jitter * 0.7);
    const wide = 0.006 + jitter * 0.014;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * near, cy + Math.sin(a) * near);
    ctx.lineTo(cx + Math.cos(a - wide) * 1300, cy + Math.sin(a - wide) * 1300);
    ctx.lineTo(cx + Math.cos(a + wide) * 1300, cy + Math.sin(a + wide) * 1300);
    ctx.fill();
  }
}

function shout(ctx: Ctx, text: string, x: number, y: number, size: number, turn: number, fonts: CardFonts) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.transform(1, 0, -0.2, 1, 0, 0);
  ctx.font = `900 ${size}px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0f0d12";
  ctx.lineWidth = size * 0.3;
  ctx.strokeText(text, 0, 0);
  ctx.strokeStyle = "#fffdf6";
  ctx.lineWidth = size * 0.13;
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = "#0f0d12";
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Viñetas de detrás: forma, encuadre de la foto y si lleva líneas de velocidad. */
const PANELS: { shape: Point[]; zoom: number; dx: number; dy: number }[] = [
  { shape: [[0, 0], [452, 0], [396, 262], [0, 306]], zoom: 1.9, dx: 0, dy: 0.15 },
  { shape: [[468, 0], [750, 0], [750, 222], [412, 260]], zoom: 3, dx: 0.04, dy: 0.14 },
  { shape: [[0, 322], [330, 286], [300, 690], [0, 716]], zoom: 1.25, dx: -0.3, dy: 0.1 },
  { shape: [[346, 284], [750, 238], [750, 656], [316, 690]], zoom: 1.35, dx: 0.35, dy: 0 },
  { shape: [[0, 732], [750, 672], [750, 1050], [0, 1050]], zoom: 1.1, dx: 0, dy: 0.45 },
];

const GOLD = ["#8a5a12", "#ffe9a8", "#d99a22", "#fff6d6", "#b57a18"];

function drawManga(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts) {
  const tone = CARD_TONES[spec.tone];
  ctx.fillStyle = "#fbf7ee";
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  // Página de manga.
  PANELS.forEach(({ shape, zoom, dx, dy }, i) => {
    const xs = shape.map((p) => p[0]);
    const ys = shape.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const w = Math.max(...xs) - x;
    const h = Math.max(...ys) - y;
    ctx.save();
    polygon(ctx, shape);
    ctx.clip();
    const art = img && inked(spec, img, w, h, zoom, dx, dy);
    if (art) ctx.drawImage(art, x, y);
    else {
      ctx.fillStyle = "#fbf7ee";
      ctx.fillRect(x, y, w, h);
    }
    if (i === 2 || i === 3 || !art) speed(ctx, 375, 450, 330, 90, "#100e12");
    ctx.restore();
    polygon(ctx, shape);
    ctx.strokeStyle = "#0f0d12";
    ctx.lineWidth = 6;
    ctx.stroke();
  });

  // La persona, a color, rompiendo la página.
  const hero: Point[] = [[112, 176], [668, 142], [640, 676], [84, 704]];
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  polygon(ctx, hero);
  ctx.fillStyle = "#0f0d12";
  ctx.fill();
  ctx.restore();
  ctx.save();
  polygon(ctx, hero);
  ctx.clip();
  photo(ctx, spec, img, 84, 142, 584, 562, 0, fonts);
  ctx.restore();
  ctx.lineJoin = "miter";
  polygon(ctx, hero);
  ctx.strokeStyle = "#0f0d12";
  ctx.lineWidth = 24;
  ctx.stroke();
  ctx.strokeStyle = diagonal(ctx, ...GOLD);
  ctx.lineWidth = 13;
  ctx.stroke();

  shout(ctx, "¡GANA!", 566, 168, 70, 0.1, fonts);

  // Abajo, sombra para que se lea.
  ctx.fillStyle = vertical(ctx, 640, 410, "rgba(12,9,14,0)", "rgba(12,9,14,0.9)", "rgba(12,9,14,0.97)");
  ctx.fillRect(0, 640, CARD_W, 410);

  // Coste y fuerza, con las palabras de cada estilo.
  orb(ctx, spec, 86, 88, 46);
  ctx.strokeStyle = diagonal(ctx, ...GOLD);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(86, 88, 46, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#fff";
  ctx.font = `900 56px ${fonts.sans}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(spec.cost), 86, 92);

  // Nombre en oro, grande, pisando la viñeta.
  ctx.save();
  ctx.translate(375, 734);
  ctx.rotate(-0.045);
  const family = spec.style === "criaturas" ? `900 {}px ${fonts.sans}` : `400 {}px ${fonts.serif}`;
  const name = fitLine(ctx, spec.name, (s) => family.replace("{}", String(s)), 104, 40, 650);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#0f0d12";
  ctx.lineWidth = name.size * 0.24;
  ctx.strokeText(name.text, 0, 0);
  const shine = ctx.createLinearGradient(0, -name.size * 0.5, 0, name.size * 0.5);
  ["#fff6d6", "#ffd873", "#c98a1c", "#ffe9a8"].forEach((c, i) => shine.addColorStop(i / 3, c));
  ctx.fillStyle = shine;
  ctx.fillText(name.text, 0, 0);
  ctx.restore();

  // El premio, en una cinta del color de la carta.
  ctx.fillStyle = tone.base;
  polygon(ctx, [[52, 806], [708, 786], [698, 836], [42, 852]]);
  ctx.fill();
  ctx.save();
  ctx.translate(375, 821);
  ctx.rotate(-0.027);
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const award = fitLine(ctx, spec.award || spec.kind, (s) => `800 ${s}px ${fonts.sans}`, 31, 17, 610);
  ctx.fillText(award.text, 0, 1);
  ctx.restore();

  const words = CARD_STYLES[spec.style];
  const numbers = [spec.power && `${words.power} ${spec.power}`, spec.guard && `${words.guard} ${spec.guard}`].filter(Boolean).join("    ");
  const moves = spec.moves
    .filter((m) => m.name || m.text)
    .map((m) => ({ bold: [m.name && `${m.name}.`, m.damage].filter(Boolean).join(" "), text: m.text }));
  paragraphs(ctx, moves, 56, 862, 638, 104, 24, 13, "#fff", fonts.sans);

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffd873";
  const left = stars(ctx, spec, 694, 992, 13);
  const line = fitLine(ctx, numbers || spec.kind, (s) => `800 ${s}px ${fonts.sans}`, 26, 14, left - 72);
  ctx.fillText(line.text, 56, 992);

  // Marco dorado.
  ctx.strokeStyle = "#0f0d12";
  ctx.lineWidth = 34;
  box(ctx, 0, 0, CARD_W, CARD_H, 38);
  ctx.stroke();
  ctx.strokeStyle = diagonal(ctx, ...GOLD);
  ctx.lineWidth = 20;
  box(ctx, 4, 4, CARD_W - 8, CARD_H - 8, 34);
  ctx.stroke();
}

/** Dibuja la carta entera. `scale` 1 = 750×1050. */
export function drawCard(ctx: Ctx, spec: CardSpec, img: Photo, fonts: CardFonts, scale = 1) {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  ctx.save();
  box(ctx, 0, 0, CARD_W, CARD_H, 38);
  ctx.clip();
  if (spec.manga) drawManga(ctx, spec, img, fonts);
  else if (CARD_RARITIES[spec.rarity].hit) drawHit(ctx, spec, img, fonts);
  else if (spec.style === "piratas") drawPiratas(ctx, spec, img, fonts);
  else if (spec.style === "criaturas") drawCriaturas(ctx, spec, img, fonts);
  else drawMagia(ctx, spec, img, fonts);
  ctx.restore();
}

/** Texto alternativo: lo que pone en la carta. */
export function describeCard(spec: CardSpec) {
  const s = CARD_STYLES[spec.style];
  return [
    `Carta de ${s.label.toLowerCase()}: ${spec.name}`,
    spec.award && `Ganador de ${spec.award}, edición manga`,
    spec.kind,
    CARD_RARITIES[spec.rarity].label,
    spec.power && `${s.power} ${spec.power}`,
    spec.guard && `${s.guard} ${spec.guard}`,
    ...spec.moves.map((m) => [m.name, m.text].filter(Boolean).join(": ")),
    spec.quote,
  ]
    .filter(Boolean)
    .join(". ");
}
