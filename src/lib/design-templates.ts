// Plantillas para empezar una diapositiva libre. Las usan el formulario de la
// gala (al crearla) y el editor (para cambiarla entera).
import {
  type Animation,
  blankDesign,
  countdownDefaults,
  type DesignDoc,
  type DesignElement,
  emojiDefaults,
  newElementId,
  shapeDefaults,
  textDefaults,
} from "./design";

// Omit repartido por tipo, para que cada elemento conserve sus campos.
type Draft = DesignElement extends infer T ? (T extends DesignElement ? Omit<T, "id"> : never) : never;

const anim = (fx: Animation["fx"], click = 0, delay = 0, dur = 0.7): Animation => ({ fx, click, delay, dur });

function doc(els: Draft[], extra: Partial<DesignDoc> = {}): DesignDoc {
  const base = blankDesign();
  return { ...base, ...extra, els: els.map((el) => ({ ...el, id: newElementId() }) as DesignElement) };
}

function text(kind: "title" | "body", patch: Partial<Extract<DesignElement, { t: "text" }>>): Draft {
  return { ...textDefaults(kind), ...patch } as Draft;
}

export const TEMPLATES: { id: string; name: string; build: (title: string) => DesignDoc }[] = [
  { id: "blank", name: "En blanco", build: (title) => blankDesign(title) },
  {
    id: "quote",
    name: "La frase del año",
    build: () =>
      doc([
        { ...shapeDefaults("ellipse"), x: 1080, y: -240, w: 760, h: 760, fill: "#f2a366", fill2: "#ff9f59", opacity: 0.16, loop: "float" },
        text("body", { text: "La frase del año", x: 140, y: 120, w: 900, h: 60, size: 40, weight: 800, color: "#f2a366", align: "left", upper: true, anim: anim("fade") }),
        { ...shapeDefaults("line"), x: 140, y: 196, w: 160, h: 8, anim: anim("wipe", 0, 0.3) },
        text("title", { text: "«Escribe aquí la frase»", x: 140, y: 270, w: 1180, h: 340, size: 120, align: "left", lh: 1.02, anim: anim("rise", 0, 0.5, 0.9) }),
        text("body", { text: "Quién la dijo y cuándo", x: 140, y: 690, w: 900, h: 60, size: 40, align: "left", opacity: 0.8, anim: anim("fade", 1) }),
        { ...emojiDefaults("😂"), x: 1220, y: 560, w: 240, h: 240, rot: 12, anim: anim("pop", 1, 0.3) },
      ]),
  },
  {
    id: "toast",
    name: "Brindis",
    build: (title) =>
      doc(
        [
          { ...emojiDefaults("🥂"), x: 650, y: 120, w: 300, h: 300, anim: anim("pop", 0, 0.2), loop: "swing" },
          text("title", { text: title || "¡Brindis!", x: 200, y: 450, w: 1200, h: 170, size: 150, glow: true, anim: anim("zoom", 0, 0.6, 0.8) }),
          text("body", { text: "Por todos los que estáis aquí", x: 300, y: 660, w: 1000, h: 70, size: 48, opacity: 0.85, anim: anim("fade", 0, 1.3) }),
        ],
        { bg: { ...blankDesign().bg, color: "#072533", color2: "#0a1011", angle: 180 }, transition: "zoom" },
      ),
  },
  {
    id: "top3",
    name: "Top 3 con clics",
    build: (title) =>
      doc(
        [
          text("title", { text: title || "Top 3", x: 140, y: 90, w: 1320, h: 150, size: 110, align: "left", anim: anim("left") }),
          ...[3, 2, 1].flatMap((n, i): Draft[] => {
            const y = 300 + i * 190;
            return [
              { ...shapeDefaults("rect"), x: 140, y, w: 1320, h: 160, fill: "#141f21", radius: 20, anim: anim("right", i + 1, 0, 0.6) },
              text("title", { text: String(n), x: 180, y: y + 10, w: 140, h: 140, size: 130, color: n === 1 ? "#f2a366" : "#639da7", shadow: false, anim: anim("pop", i + 1, 0.2) }),
              text("body", { text: `Puesto ${n}`, x: 360, y: y + 45, w: 1050, h: 70, size: 56, align: "left", anim: anim("fade", i + 1, 0.3) }),
            ];
          }),
        ],
        { transition: "fade" },
      ),
  },
  {
    id: "number",
    name: "Dato curioso",
    build: (title) =>
      doc(
        [
          text("body", { text: title || "Este año…", x: 200, y: 140, w: 1200, h: 70, size: 52, opacity: 0.85, anim: anim("fade") }),
          text("title", { text: "237", x: 200, y: 260, w: 1200, h: 300, size: 300, color: "#f2a366", glow: true, anim: anim("zoom", 1, 0, 0.9) }),
          text("body", { text: "cafés en la máquina de la oficina", x: 200, y: 600, w: 1200, h: 80, size: 56, anim: anim("rise", 1, 0.5) }),
          { ...emojiDefaults("☕"), x: 1290, y: 560, w: 180, h: 180, anim: anim("spin", 1, 0.9), loop: "float" },
        ],
        { transition: "blur" },
      ),
  },
  {
    id: "break",
    name: "Descanso",
    build: () =>
      doc(
        [
          text("body", { text: "Descanso", x: 300, y: 150, w: 1000, h: 70, size: 52, weight: 800, color: "#f2a366", upper: true, anim: anim("drop") }),
          { ...countdownDefaults(), x: 400, y: 260, w: 800, h: 360, color: "#ffffff", anim: anim("zoom", 0, 0.3) },
          text("body", { text: "Volvemos enseguida", x: 300, y: 680, w: 1000, h: 70, size: 48, opacity: 0.8, anim: anim("fade", 0, 0.8) }),
          { ...emojiDefaults("🍻"), x: 1260, y: 600, w: 200, h: 200, rot: -10, loop: "float" },
        ],
        { transition: "fade" },
      ),
  },
  {
    id: "winner",
    name: "Y el ganador es…",
    build: (title) =>
      doc(
        [
          { ...shapeDefaults("burst"), x: 500, y: 150, w: 600, h: 600, fill: "#f2a366", fill2: "#c9822f", opacity: 0.22, loop: "spin", anim: anim("swirl", 1, 0, 1.2) },
          text("body", { text: title || "Y el ganador es…", x: 200, y: 120, w: 1200, h: 80, size: 64, font: "serif", tracking: 0.06, anim: anim("typewriter", 0, 0.4, 1.6) }),
          text("title", { text: "Nombre", x: 150, y: 340, w: 1300, h: 240, size: 220, weight: 800, color: "#ffe2b0", color2: "#c9822f", shadow: true, fx: "lifted", anim: anim("stamp", 1, 0.2, 0.6), loop: "heartbeat" }),
          text("body", { text: "por algo que nadie olvidará", x: 300, y: 640, w: 1000, h: 70, size: 44, opacity: 0.85, anim: anim("fade", 1, 0.9) }),
        ],
        { bg: { ...blankDesign().bg, color: "#05090a", color2: "#141f21", angle: 180, embers: false, fx: "spotlights" }, transition: "curtain" },
      ),
  },
  {
    id: "cinema",
    name: "Portada de cine",
    build: (title) =>
      doc(
        [
          text("body", { text: "Esta noche", x: 300, y: 200, w: 1000, h: 50, size: 34, weight: 600, color: "#f2a366", upper: true, tracking: 0.5, anim: anim("fade", 0, 0.2, 1.2) }),
          text("title", { text: title || "La gran gala", x: 100, y: 300, w: 1400, h: 220, size: 190, font: "serif", upper: true, tracking: 0.12, color: "#fbf4e6", color2: "#d9b78c", shadow: true, anim: anim("blur", 0, 0.6, 1.6), loop: "shimmer" }),
          { ...shapeDefaults("line"), x: 650, y: 560, w: 300, h: 4, fill: "#f2a366", anim: anim("unfold", 0, 1.6, 0.8) },
          text("body", { text: "Una producción de todos nosotros", x: 300, y: 610, w: 1000, h: 50, size: 30, upper: true, tracking: 0.3, opacity: 0.75, anim: anim("fade", 0, 2.1, 1.2) }),
        ],
        { bg: { ...blankDesign().bg, color: "#0a1011", color2: "#000000", angle: 180, embers: false, fx: "rays" }, transition: "through" },
      ),
  },
  {
    id: "neon",
    name: "Neón",
    build: (title) =>
      doc(
        [
          { ...shapeDefaults("heart"), x: 1180, y: 120, w: 260, h: 240, fill: null, stroke: "#ff8a7a", strokeW: 6, fx: "neon", loop: "heartbeat", anim: anim("pop", 0, 0.8) },
          text("title", { text: title || "Noche de neón", x: 120, y: 330, w: 1360, h: 200, size: 170, weight: 800, color: "#9fd3dc", glow: true, fx: "neon", anim: anim("glitch", 0, 0.2, 0.9), loop: "pulse" }),
          text("body", { text: "Escribe aquí lo que quieras", x: 120, y: 580, w: 1360, h: 70, size: 48, color: "#ff8a7a", glow: true, anim: anim("typewriter", 0, 1, 1.4) }),
        ],
        { bg: { ...blankDesign().bg, color: "#05090a", color2: "#0d1a2a", angle: 200, embers: false, fx: "stars" }, transition: "glitch" },
      ),
  },
  {
    id: "party",
    name: "¡Fiesta!",
    build: (title) =>
      doc(
        [
          { ...emojiDefaults("🎉"), x: 180, y: 140, w: 220, h: 220, rot: -14, anim: anim("bounce", 0, 0.5), loop: "wobble" },
          { ...emojiDefaults("🪩"), x: 1220, y: 110, w: 220, h: 220, anim: anim("drop", 0, 0.7), loop: "swing" },
          text("title", { text: title || "¡Fiesta!", x: 200, y: 360, w: 1200, h: 220, size: 220, weight: 800, color: "#0a1011", label: "#f2a366", upper: true, fx: "hard", anim: anim("stamp", 0, 0.2, 0.6), loop: "bounce" }),
          text("body", { text: "Todos a la pista", x: 300, y: 660, w: 1000, h: 70, size: 52, weight: 800, upper: true, tracking: 0.08, anim: anim("rise", 0, 0.9) }),
        ],
        { bg: { ...blankDesign().bg, color: "#2a1608", color2: "#0a1011", angle: 160, embers: false, fx: "confetti" }, transition: "spin" },
      ),
  },
  {
    id: "moment",
    name: "Momento emotivo",
    build: (title) =>
      doc(
        [
          text("title", { text: title || "Gracias", x: 200, y: 300, w: 1200, h: 200, size: 170, font: "serif", color: "#fbf4e6", shadow: true, anim: anim("blur", 0, 0.4, 1.8), loop: "float" }),
          text("body", { text: "Por un año que no se repetirá", x: 300, y: 540, w: 1000, h: 70, size: 46, opacity: 0.85, anim: anim("fade", 0, 1.6, 1.6) }),
        ],
        { bg: { ...blankDesign().bg, color: "#0a1011", color2: "#072533", angle: 180, embers: false, fx: "aurora" }, transition: "fade" },
      ),
  },
  {
    id: "countdown",
    name: "Cuenta atrás épica",
    build: (title) =>
      doc(
        [
          text("body", { text: title || "Empezamos en", x: 300, y: 130, w: 1000, h: 70, size: 52, weight: 800, color: "#f2a366", upper: true, tracking: 0.2, anim: anim("drop") }),
          { ...countdownDefaults(), x: 350, y: 240, w: 900, h: 420, color: "#ffe2b0", fx: "neon", anim: anim("zoom", 0, 0.3) },
          { ...shapeDefaults("ellipse"), x: 540, y: 700, w: 520, h: 20, fill: "#f2a366", opacity: 0.35, loop: "pulse" },
        ],
        { bg: { ...blankDesign().bg, color: "#05090a", color2: "#141f21", angle: 180, embers: true, fx: "rays" }, transition: "flash" },
      ),
  },
];

export function buildTemplate(id: string, title: string): DesignDoc {
  const template = TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
  return template.build(title);
}
