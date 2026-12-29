"use client";

// Partículas de la gala en un solo lienzo: chispas que suben, polvo que flota
// en la luz, confeti dorado, trozos que saltan y cohetes. Con tamaños,
// velocidades y profundidad distintos. Como mucho 150 a la vez (60 en el
// móvil); se para con la pestaña oculta y al salir de la diapositiva.
import { useEffect, useImperativeHandle, useRef } from "react";

/** x e y van de 0 a 1 sobre el lienzo. */
type Burst = {
  kind: "dust" | "shard" | "gold" | "star";
  x: number;
  y: number;
  count: number;
  /** Lo fuerte que salen, en alturas de lienzo por segundo. */
  power?: number;
  /** Lo que se reparten a lo ancho al salir (0 a 1): el largo de una palabra. */
  width?: number;
  colors?: string[];
};
type Rocket = { x: number; y: number; size?: number; colors?: string[] };
export type ParticlesHandle = {
  burst: (b: Burst) => void;
  /** Sube desde abajo y estalla en (x, y). */
  rocket: (r: Rocket) => void;
};

type Particle = {
  kind: Burst["kind"] | "spark" | "rocket";
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Profundidad: las de cerca son más grandes y rápidas. */
  z: number;
  size: number;
  age: number;
  /** Segundos que vive; Infinity si es de ambiente. */
  life: number;
  color: string;
  turn: number;
  spin: number;
  seed: number;
  boom?: Rocket;
};

const GOLD = ["#fff3c4", "#ffd66b", "#f2a366", "#d69c50"];
const SPARK = ["#ffd66b", "#f2a366", "#ff9f59"];
const DUST = ["#ffe9cf", "#f6d6b0"];
const SHARD = ["#1b0d05", "#8a2f0c", "#f08a2c", "#ffd66b"];
/** Focos de theater.tsx: de dónde salen y hacia dónde apuntan. */
const BEAMS = [
  [0.04, -30],
  [0.3, -9],
  [0.7, 9],
  [0.96, 30],
] as const;

const between = (a: number, b: number) => a + Math.random() * (b - a);
const pick = (list: string[]) => list[Math.floor(Math.random() * list.length)];

/** Punto de luz difuso de cada color, pintado una vez. */
const sprites = new Map<string, HTMLCanvasElement>();
function spriteOf(color: string) {
  const known = sprites.get(color);
  if (known) return known;
  const c = document.createElement("canvas");
  c.width = c.height = 48;
  const g = c.getContext("2d");
  if (g) {
    const glow = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    glow.addColorStop(0, "#ffffff");
    glow.addColorStop(0.18, color);
    glow.addColorStop(0.45, `${color}55`);
    glow.addColorStop(1, `${color}00`);
    g.fillStyle = glow;
    g.fillRect(0, 0, 48, 48);
  }
  sprites.set(color, c);
  return c;
}

type Ambient = { sparks: number; dust: number; gold: number; goldAt: number; beams: boolean };

class Field {
  private list: Particle[] = [];
  private w = 1;
  private h = 1;
  private frame = 0;
  private last = 0;
  private rain = 0;
  private clock = 0;
  private readonly phone = window.matchMedia("(max-width: 767px)").matches;
  private readonly max = this.phone ? 60 : 150;
  private readonly share = this.phone ? 0.4 : 1;
  private readonly g: CanvasRenderingContext2D | null;
  private readonly watch: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ambient: Ambient,
  ) {
    this.g = canvas.getContext("2d");
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(canvas);
    this.resize();
    for (let i = 0; i < ambient.sparks * this.share; i++) this.list.push(this.spark(Math.random()));
    for (let i = 0; i < ambient.dust * this.share; i++) this.list.push(this.mote());
    document.addEventListener("visibilitychange", this.onVisible);
    this.onVisible();
  }

  destroy() {
    cancelAnimationFrame(this.frame);
    this.watch.disconnect();
    document.removeEventListener("visibilitychange", this.onVisible);
    this.list = [];
  }

  private onVisible = () => {
    cancelAnimationFrame(this.frame);
    if (document.hidden) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  };

  private resize() {
    // Más nitidez no se nota en puntos de luz y sí en lo que cuesta pintarlos.
    const ratio = Math.min(this.phone ? 1 : 1.5, window.devicePixelRatio || 1);
    this.w = this.canvas.clientWidth || 1;
    this.h = this.canvas.clientHeight || 1;
    this.canvas.width = Math.round(this.w * ratio);
    this.canvas.height = Math.round(this.h * ratio);
    this.g?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private make(kind: Particle["kind"], x: number, y: number, more: Partial<Particle>): Particle {
    // Muchas lejos y pocas cerca.
    const z = 0.45 + Math.random() ** 2 * 1.25;
    return {
      kind,
      x,
      y,
      vx: 0,
      vy: 0,
      z,
      size: 4 * z,
      age: 0,
      life: Infinity,
      color: "#ffffff",
      turn: Math.random() * Math.PI * 2,
      spin: between(-7, 7),
      seed: Math.random() * 100,
      ...more,
    };
  }

  private spark(up = 0) {
    const p = this.make("spark", Math.random() * this.w, this.h * (1.03 - up * 1.05), { color: pick(SPARK) });
    p.vy = -this.h * between(0.05, 0.13) * p.z;
    p.size = between(5, 11) * p.z;
    return p;
  }

  private mote() {
    const p = this.make("dust", Math.random() * this.w, Math.random() * this.h, { color: pick(DUST) });
    p.vx = between(-9, 9) * p.z;
    p.vy = between(-10, 5) * p.z;
    p.size = between(3, 8) * p.z;
    return p;
  }

  private flake() {
    const p = this.make("gold", Math.random() * this.w, -20, { color: pick(GOLD) });
    p.vy = this.h * between(0.12, 0.24) * p.z;
    p.vx = between(-24, 24);
    p.size = between(6, 11) * p.z;
    return p;
  }

  /** Hace sitio: se van las más antiguas. */
  private add(extra: Particle[]) {
    this.list.push(...extra.slice(0, this.max));
    if (this.list.length > this.max) this.list.splice(0, this.list.length - this.max);
  }

  burst({ kind, x, y, count, power = 0.5, width = 0, colors }: Burst) {
    const n = Math.ceil(count * (this.phone ? 0.5 : 1));
    this.add(
      Array.from({ length: n }, () => {
        const p = this.make(kind, (x + (Math.random() - 0.5) * width) * this.w, y * this.h, {});
        const speed = this.h * power * between(0.25, 1);
        // El polvo sale raso hacia los lados; lo demás, en todas direcciones.
        const angle = kind === "dust" ? (Math.random() < 0.5 ? 0 : Math.PI) - between(-0.1, 0.5) : Math.random() * Math.PI * 2;
        p.vx = Math.cos(angle) * speed;
        p.vy = Math.sin(angle) * speed - (kind === "shard" || kind === "gold" ? speed * 0.5 : 0);
        if (kind === "dust") {
          p.color = pick(colors ?? DUST);
          p.size = between(16, 46) * p.z;
          p.life = between(0.5, 1);
        } else if (kind === "shard") {
          p.color = pick(colors ?? SHARD);
          p.size = between(9, 26) * p.z;
          p.life = between(0.9, 1.7);
        } else if (kind === "gold") {
          p.color = pick(colors ?? GOLD);
          p.size = between(7, 13) * p.z;
          p.life = between(1.6, 2.8);
        } else {
          p.color = pick(colors ?? GOLD);
          p.size = between(8, 18) * p.z;
          p.life = between(0.9, 1.8);
        }
        return p;
      }),
    );
  }

  rocket(boom: Rocket) {
    const p = this.make("rocket", (boom.x + between(-0.05, 0.05)) * this.w, this.h, { z: 1, size: 20, color: "#fff3c4", boom });
    const seconds = between(0.75, 0.95);
    p.life = seconds;
    p.vx = (boom.x * this.w - p.x) / seconds;
    p.vy = ((boom.y - 1) * this.h) / seconds;
    this.add([p]);
  }

  private tick = (now: number) => {
    // Si el navegador se atasca, no dan un salto.
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const booms: Rocket[] = [];
    const trail: Particle[] = [];
    let sparks = 0;
    this.list = this.list.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) {
        if (p.boom) booms.push(p.boom);
        return false;
      }
      p.turn += p.spin * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === "spark") {
        sparks += 1;
        p.x += Math.sin(p.age * 1.3 + p.seed) * 14 * p.z * dt;
        return p.y > -20;
      }
      if (p.kind === "rocket") {
        if (Math.random() < 0.5) {
          trail.push(this.make("star", p.x, p.y, { vy: this.h * 0.05, vx: between(-14, 14), size: between(5, 9), life: 0.45, color: "#ffd66b" }));
        }
        return true;
      }
      if (p.life === Infinity) {
        if (p.kind === "gold") {
          p.x += Math.sin(p.age * 2.2 + p.seed) * 34 * dt;
          return p.y < this.h + 20;
        }
        // El polvo de ambiente da la vuelta por el otro lado.
        p.x = (p.x + this.w) % this.w;
        p.y = (p.y + this.h) % this.h;
        return true;
      }
      const drag = Math.exp(-(p.kind === "dust" ? 4 : p.kind === "shard" ? 0.8 : 2) * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + (p.kind === "dust" ? -20 : this.h * (p.kind === "shard" ? 1.1 : 0.24)) * dt;
      return p.y < this.h + 40;
    });
    if (sparks < Math.floor(this.ambient.sparks * this.share) && this.list.length < this.max) this.list.push(this.spark());
    this.clock += dt;
    if (this.clock >= this.ambient.goldAt) this.rain += (this.ambient.gold * this.share * dt) / 5;
    while (this.rain >= 1) {
      this.rain -= 1;
      if (this.list.length < this.max) this.list.push(this.flake());
    }
    if (trail.length) this.add(trail);
    for (const b of booms) this.burst({ kind: "star", x: b.x, y: b.y, count: 42 * (b.size ?? 1), power: 0.62 * (b.size ?? 1), colors: b.colors });
    this.paint();
    this.frame = requestAnimationFrame(this.tick);
  };

  /** El polvo solo se ve donde le da la luz de un foco. */
  private lit(p: Particle) {
    let best = 0;
    for (const [bx, deg] of BEAMS) {
      const angle = (Math.atan2(-(p.x - bx * this.w), p.y + this.h * 0.06) * 180) / Math.PI;
      best = Math.max(best, Math.exp(-(((angle - deg) / 5) ** 2)));
    }
    return 0.12 + best * 0.88;
  }

  private paint() {
    const g = this.g;
    if (!g) return;
    g.clearRect(0, 0, this.w, this.h);
    g.globalCompositeOperation = "lighter";
    for (const p of this.list) {
      if (p.kind === "gold" || p.kind === "shard") continue;
      const left = p.life === Infinity ? 1 : 1 - (p.age / p.life) ** 2;
      let alpha = left;
      let size = p.size;
      if (p.kind === "spark") alpha = Math.min(1, p.age * 2) * (0.55 + 0.45 * Math.sin(p.age * 6 + p.seed)) * Math.min(1, p.y / (this.h * 0.3));
      else if (p.kind === "dust" && p.life === Infinity) alpha = (0.35 + 0.25 * Math.sin(p.age + p.seed)) * (this.ambient.beams ? this.lit(p) * 1.6 : 1);
      else if (p.kind === "dust") {
        alpha = left * 0.22;
        size = p.size * (1 + p.age * 2.4);
      }
      if (alpha <= 0.01) continue;
      g.globalAlpha = Math.min(1, alpha);
      g.drawImage(spriteOf(p.color), p.x - size, p.y - size, size * 2, size * 2);
    }
    g.globalCompositeOperation = "source-over";
    for (const p of this.list) {
      if (p.kind !== "gold" && p.kind !== "shard") continue;
      g.globalAlpha = p.life === Infinity ? 1 : Math.min(1, (1 - p.age / p.life) * 3);
      g.fillStyle = p.color;
      const c = Math.cos(p.turn);
      const s = Math.sin(p.turn);
      const r = p.size;
      g.beginPath();
      if (p.kind === "gold") {
        // Se ve de canto y de cara según gira.
        const thin = Math.abs(Math.cos(p.age * 5 + p.seed)) * 0.55 + 0.08;
        for (const [x, y] of [[-1, -thin], [1, -thin], [1, thin], [-1, thin]]) g.lineTo(p.x + (x * c - y * s) * r * 0.7, p.y + (x * s + y * c) * r * 0.7);
      } else {
        const k = 0.3 + (p.seed % 1) * 0.5;
        for (const [x, y] of [[-1, -k], [0.9, -0.5], [0.4, k], [-0.5, 0.7]]) g.lineTo(p.x + (x * c - y * s) * r, p.y + (x * s + y * c) * r);
      }
      g.fill();
    }
    g.globalAlpha = 1;
  }
}

export function Particles({
  ref,
  sparks = 0,
  dust = 0,
  gold = 0,
  goldAt = 0,
  beams = false,
  reduce,
  className = "",
}: {
  ref?: React.Ref<ParticlesHandle>;
  sparks?: number;
  dust?: number;
  /** Confeti dorado que cae sin parar. */
  gold?: number;
  /** Segundo en que empieza a caer. */
  goldAt?: number;
  /** El polvo se ilumina dentro de los haces de los focos. */
  beams?: boolean;
  reduce: boolean;
  className?: string;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const field = useRef<Field | null>(null);
  useEffect(() => {
    if (reduce || !canvas.current) return;
    const made = new Field(canvas.current, { sparks, dust, gold, goldAt, beams });
    field.current = made;
    return () => {
      made.destroy();
      field.current = null;
    };
  }, [sparks, dust, gold, goldAt, beams, reduce]);
  useImperativeHandle(ref, () => ({ burst: (b) => field.current?.burst(b), rocket: (r) => field.current?.rocket(r) }), []);
  if (reduce) return null;
  return <canvas ref={canvas} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}

/** Sacudida corta de un elemento, para los golpes. */
export function shake(el: HTMLElement | null, power = 1) {
  const at = (x: number, y: number) => ({ transform: `translate(${(x * power).toFixed(2)}vmin, ${(y * power).toFixed(2)}vmin)` });
  el?.animate([at(0, 0), at(-0.5, 0.9), at(0.5, -0.5), at(-0.25, 0.25), at(0, 0)], { duration: 240, easing: "linear" });
}
