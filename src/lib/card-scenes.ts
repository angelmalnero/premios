// Fondos especiales de las cartas buenas: un paisaje por color. Cada uno
// tiene una parte de detrás y otra de delante, para que la foto quede dentro.
import type { CardTone } from "./cards";

type Ctx = CanvasRenderingContext2D;
export type ScenePalette = { base: string; dark: string; light: string; glow: string };

const W = 750;
const H = 1050;
const TAU = Math.PI * 2;

/** Azar que siempre da lo mismo: la carta no cambia al redibujarla. */
export function dice(seed: number) {
  let n = seed * 7919 + 17;
  return () => {
    n = (n * 16807) % 2147483647;
    return n / 2147483647;
  };
}

function wash(ctx: Ctx, p: ScenePalette, cx = 375, cy = 400) {
  const g = ctx.createRadialGradient(cx, cy, 40, cx, cy, 820);
  g.addColorStop(0, p.glow);
  g.addColorStop(0.32, p.base);
  g.addColorStop(1, p.dark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function rays(ctx: Ctx, cx: number, cy: number, count: number, color: string, alpha: number) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU;
    const half = (TAU / count) * 0.25;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - half) * 1300, cy + Math.sin(a - half) * 1300);
    ctx.lineTo(cx + Math.cos(a + half) * 1300, cy + Math.sin(a + half) * 1300);
    ctx.fill();
  }
  ctx.restore();
}

export function twinkle(ctx: Ctx, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const d = i % 2 ? r * 0.16 : r;
    ctx.lineTo(x + Math.sin((i * TAU) / 8) * d, y - Math.cos((i * TAU) / 8) * d);
  }
  ctx.fill();
}

function flame(ctx: Ctx, x: number, y: number, w: number, h: number, lean: number) {
  ctx.beginPath();
  // Panza ancha y punta que se retuerce hacia un lado.
  ctx.moveTo(x - w * 0.7, y);
  ctx.bezierCurveTo(x - w * 1.15, y - h * 0.42, x + w * 0.1 - lean, y - h * 0.55, x + lean, y - h);
  ctx.bezierCurveTo(x + lean + w * 0.2, y - h * 0.72, x + w * 0.32 - lean * 0.4, y - h * 0.62, x + w * 0.42, y - h * 0.5);
  ctx.bezierCurveTo(x + w * 0.95, y - h * 0.34, x + w * 0.9, y - h * 0.14, x + w * 0.7, y);
  ctx.fill();
}

function wave(ctx: Ctx, x: number, y: number, r: number, p: ScenePalette) {
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? p.light : i ? p.base : p.dark;
    ctx.beginPath();
    ctx.arc(x, y, r * (1 - i * 0.23), Math.PI, TAU);
    ctx.fill();
  }
}

function leaf(ctx: Ctx, x: number, y: number, size: number, turn: number, fill: string, vein: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(size * 0.42, -size * 0.25, size * 0.36, -size * 0.8, 0, -size);
  ctx.bezierCurveTo(-size * 0.36, -size * 0.8, -size * 0.42, -size * 0.25, 0, 0);
  ctx.fill();
  ctx.strokeStyle = vein;
  ctx.lineWidth = size * 0.018;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -size * 0.92);
  for (let i = 1; i < 6; i++) {
    const at = -size * 0.15 * i;
    ctx.moveTo(0, at);
    ctx.lineTo(size * 0.2, at - size * 0.12);
    ctx.moveTo(0, at);
    ctx.lineTo(-size * 0.2, at - size * 0.12);
  }
  ctx.stroke();
  ctx.restore();
}

function hexes(ctx: Ctx, size: number, color: string, keep: () => boolean, fill: string) {
  ctx.lineWidth = 3;
  const dx = size * Math.sqrt(3);
  for (let row = -1; row * size * 1.5 < H + size; row++) {
    for (let col = -1; col * dx < W + dx; col++) {
      const x = col * dx + (row % 2 ? dx / 2 : 0);
      const y = row * size * 1.5;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.sin((i * TAU) / 6) * size * 0.93, y - Math.cos((i * TAU) / 6) * size * 0.93);
      ctx.closePath();
      if (keep()) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  }
}

function bolt(ctx: Ctx, x: number, y: number, length: number, turn: number, color: string, roll: () => number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.lineWidth = 7;
  ctx.lineJoin = "miter";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let i = 1; i <= 7; i++) ctx.lineTo((roll() - 0.5) * 90, (length * i) / 7);
  ctx.stroke();
  ctx.restore();
}

/** Lo que queda detrás de la foto. */
export function sceneBack(ctx: Ctx, tone: CardTone, p: ScenePalette) {
  const roll = dice(tone.length * 31 + tone.charCodeAt(0));
  wash(ctx, p);
  switch (tone) {
    case "fuego":
      rays(ctx, 375, 420, 26, p.light, 0.14);
      for (let layer = 0; layer < 3; layer++) {
        ctx.fillStyle = [p.dark, p.base, p.glow][layer];
        ctx.globalAlpha = 0.55 + layer * 0.1;
        for (let i = 0; i < 11; i++) flame(ctx, i * 78 - 10, 1050, 150 - layer * 20, 900 - layer * 190 - Math.sin(i * 1.3) * 170 - roll() * 120, (roll() - 0.5) * 120);
      }
      ctx.globalAlpha = 1;
      break;
    case "agua":
      for (let row = 0; row < 15; row++) for (let i = -1; i < 7; i++) {
        ctx.globalAlpha = 0.5;
        wave(ctx, i * 134 + (row % 2 ? 67 : 0), 110 + row * 70, 68, p);
      }
      ctx.globalAlpha = 1;
      rays(ctx, 375, 400, 18, p.light, 0.12);
      break;
    case "bosque":
      rays(ctx, 560, -60, 22, p.light, 0.2);
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * TAU;
        ctx.globalAlpha = 0.75;
        leaf(ctx, 375 + Math.cos(a) * 250, 420 + Math.sin(a) * 330, 280 + roll() * 150, a + Math.PI / 2, i % 2 ? p.base : p.dark, p.light);
      }
      ctx.globalAlpha = 1;
      break;
    case "sol":
      rays(ctx, 375, 400, 30, p.light, 0.5);
      ctx.strokeStyle = p.light;
      for (let i = 0; i < 6; i++) {
        ctx.globalAlpha = 0.7 - i * 0.09;
        ctx.lineWidth = 9 - i;
        ctx.beginPath();
        ctx.arc(375, 400, 300 + i * 46, 0, TAU);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    case "noche": {
      for (let i = 0; i < 9; i++) {
        const x = roll() * W;
        const y = roll() * H;
        const g = ctx.createRadialGradient(x, y, 0, x, y, 260);
        g.addColorStop(0, i % 2 ? p.glow : p.base);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = 0.42;
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = "#fff";
      for (let i = 0; i < 230; i++) {
        ctx.beginPath();
        ctx.arc(roll() * W, roll() * H, 0.8 + roll() * 2, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = p.light;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.55;
      for (let c = 0; c < 6; c++) {
        let x = c % 2 ? 590 + roll() * 120 : 40 + roll() * 110;
        let y = 90 + c * 105;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let i = 0; i < 4; i++) {
          x += (roll() - 0.5) * 130;
          y += 20 + roll() * 60;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      break;
    }
    case "acero":
      hexes(ctx, 58, p.light, () => roll() > 0.72, p.base);
      rays(ctx, 375, 400, 14, "#fff", 0.1);
      break;
  }
}

/** Lo que pasa por delante de la foto, pegado a los bordes. */
export function sceneFront(ctx: Ctx, tone: CardTone, p: ScenePalette) {
  const roll = dice(tone.length * 53 + tone.charCodeAt(1));
  ctx.save();
  switch (tone) {
    case "fuego":
      for (let layer = 0; layer < 2; layer++) {
        ctx.fillStyle = layer ? p.glow : p.base;
        ctx.globalAlpha = 0.86;
        for (let i = 0; i < 13; i++) {
          const edge = Math.abs(i - 6) / 6;
          flame(ctx, i * 63, 1060, 116 - layer * 30, 330 + edge * edge * 430 - layer * 110 + roll() * 70, (roll() - 0.5) * 80);
        }
      }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 46; i++) {
        ctx.fillStyle = i % 3 ? p.light : "#fff";
        ctx.beginPath();
        ctx.arc(roll() * W, roll() * 760, 1.5 + roll() * 4.5, 0, TAU);
        ctx.fill();
      }
      break;
    case "agua":
      for (let i = 0; i < 8; i++) wave(ctx, i * 108 - 4, 742 + Math.sin(i * 1.1) * 28, 84, p);
      for (let i = 0; i < 8; i++) wave(ctx, i * 108 + 50, 800, 84, p);
      for (let i = 0; i < 30; i++) {
        const side = i % 2 ? 700 - roll() * 110 : 50 + roll() * 110;
        ctx.strokeStyle = "rgba(255,255,255,0.85)";
        ctx.fillStyle = "rgba(255,255,255,0.2)";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(side, 120 + roll() * 560, 5 + roll() * 17, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      break;
    case "bosque":
      for (let i = 0; i < 9; i++) {
        leaf(ctx, -26, 190 + i * 88, 175 + roll() * 60, 0.75 + roll() * 0.7, i % 2 ? p.base : p.dark, p.light);
        leaf(ctx, 776, 160 + i * 88, 175 + roll() * 60, -0.75 - roll() * 0.7, i % 2 ? p.dark : p.base, p.light);
      }
      for (let i = 0; i < 26; i++) twinkle(ctx, roll() * W, roll() * 700, 5 + roll() * 9, p.glow);
      break;
    case "sol":
      for (let i = 0; i < 40; i++) twinkle(ctx, i % 2 ? 640 + roll() * 100 : 10 + roll() * 100, roll() * 760, 8 + roll() * 22, i % 3 ? p.light : "#fff");
      break;
    case "noche":
      ctx.fillStyle = p.light;
      ctx.shadowColor = p.light;
      ctx.shadowBlur = 34;
      ctx.beginPath();
      ctx.arc(640, 226, 58, -1.05, 1.05, true);
      ctx.arc(668, 226, 50, 1.6, -1.6, false);
      ctx.fill();
      ctx.shadowBlur = 0;
      for (let i = 0; i < 34; i++) twinkle(ctx, i % 2 ? 630 + roll() * 115 : 5 + roll() * 115, roll() * 760, 6 + roll() * 20, i % 3 ? "#fff" : p.light);
      break;
    case "acero":
      for (let i = 0; i < 4; i++) {
        bolt(ctx, 18 + roll() * 60, 110 + i * 130, 260, -0.2 - roll() * 0.3, i % 2 ? "#fff" : p.glow, roll);
        bolt(ctx, 732 - roll() * 60, 110 + i * 130, 260, 0.2 + roll() * 0.3, i % 2 ? p.glow : "#fff", roll);
      }
      break;
  }
  ctx.restore();
}
