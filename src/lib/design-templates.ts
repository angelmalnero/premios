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
];

export function buildTemplate(id: string, title: string): DesignDoc {
  const template = TEMPLATES.find((t) => t.id === id) ?? TEMPLATES[0];
  return template.build(title);
}
