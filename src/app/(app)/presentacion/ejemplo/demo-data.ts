import type { RevealStyle, ShowData, ShowItem, ShowSlide, YearMonth } from "@/lib/types";

// Datos inventados para ver la presentación sin votos reales.
// Las "fotos" son ilustraciones SVG generadas aquí mismo.

// Tonos de la propia paleta de la web, para que el ejemplo encaje.
const PALETTE = [
  { bg: "#f2a366", fg: "#141f21" },
  { bg: "#283f43", fg: "#ffffff" },
  { bg: "#072533", fg: "#f2a366" },
  { bg: "#639da7", fg: "#0a1011" },
  { bg: "#141f21", fg: "#639da7" },
  { bg: "#ff9f59", fg: "#0a1011" },
  { bg: "#1f2425", fg: "#ffffff" },
];

function svgUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function portrait(name: string, i: number) {
  const { bg, fg } = PALETTE[i % PALETTE.length];
  const letters = name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">` +
      `<rect width="400" height="400" fill="${bg}"/>` +
      `<circle cx="200" cy="170" r="92" fill="${fg}" opacity=".16"/>` +
      `<path d="M40 400c0-90 72-140 160-140s160 50 160 140z" fill="${fg}" opacity=".16"/>` +
      `<text x="200" y="202" font-family="system-ui,sans-serif" font-size="92" font-weight="800" fill="${fg}" text-anchor="middle">${letters}</text>` +
      `</svg>`,
  );
}

function poster(i: number) {
  const { bg, fg } = PALETTE[(i + 2) % PALETTE.length];
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">` +
      `<rect width="400" height="400" fill="${bg}"/>` +
      `<circle cx="300" cy="100" r="150" fill="${fg}" opacity=".14"/>` +
      `<circle cx="90" cy="340" r="120" fill="${fg}" opacity=".1"/>` +
      `<path d="M200 125l22 45 50 7-36 35 9 50-45-24-45 24 9-50-36-35 50-7z" fill="${fg}" opacity=".85"/>` +
      `</svg>`,
  );
}

/** "Fotos del álbum" abstractas para el muro de la gala. */
function snapshot(i: number) {
  const { bg, fg } = PALETTE[(i * 3) % PALETTE.length];
  const x = 80 + ((i * 97) % 140);
  const y = 80 + ((i * 53) % 140);
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">` +
      `<rect width="300" height="300" fill="${bg}"/>` +
      `<circle cx="${x}" cy="${y}" r="70" fill="${fg}" opacity=".22"/>` +
      `<circle cx="${300 - x}" cy="${300 - y}" r="40" fill="${fg}" opacity=".35"/>` +
      `<rect x="0" y="230" width="300" height="70" fill="${fg}" opacity=".12"/>` +
      `</svg>`,
  );
}

type Draft = {
  title: string;
  description: string;
  presenter?: string;
  revealStyle?: RevealStyle;
  hideVotes?: boolean;
  /** Frases anónimas para el ganador. */
  reasons?: string[];
  nominees: [name: string, achievement: string, votes: number][];
};

const DRAFTS: Draft[] = [
  {
    // Primero la de 17 nominados: así se ve que caben todos en pantalla.
    title: "Tirado del año",
    description:
      "El que más sale, más bebe, más gasta y peor acaba. Todas. Las. Noches.",
    presenter: "Lucía",
    reasons: ["Lo de la boda no se olvida", "Cuatro bares, un martes", "Leyenda viva"],
    nominees: [
      ["Javi", "Cerró tres bares en una sola noche y abrió el cuarto.", 5],
      ["Álvaro", "Dijo «una y a casa» y apareció el domingo.", 4],
      ["Hugo", "Perdió el móvil, la cartera y la dignidad. En ese orden.", 3],
      ["Paula", "Pagó una ronda a un bar entero que no conocía.", 2],
      ["Diego", "Durmió en el portal equivocado. Dos veces.", 1],
      ["Nico", "Bailó encima de una mesa que no aguantó.", 1],
      ["Raúl", "Se pidió un taxi a su propia calle.", 1],
      ["Lucía", "Karaoke hasta el cierre, todos los viernes.", 0],
      ["Marcos", "Desayunó churros sin haberse acostado.", 0],
      ["Ana", "Organizó la previa y no llegó a la fiesta.", 0],
      ["Sara", "Confundió el tinto de verano con el agua.", 0],
      ["Pablo", "Llegó tarde incluso a irse.", 0],
      ["Irene", "Hizo amigos en cada bar de la ciudad.", 0],
      ["Marta", "Se dejó el abrigo en tres sitios distintos.", 0],
      ["Carla", "Su «última» duró cuatro horas.", 0],
      ["Elena", "Bailó sin música en la parada del bus.", 0],
      ["Noelia", "Juró que no salía y fue la última en irse.", 0],
    ],
  },
  {
    title: "Mejor momento del año",
    description: "El momento que más veces hemos vuelto a contar en la sobremesa.",
    revealStyle: "podium",
    reasons: ["Todavía me duele la garganta de reír"],
    nominees: [
      ["Lucía", "Se subió al karaoke a las once y no se bajó hasta el cierre.", 6],
      ["Marcos", "Llegó al aeropuerto con el DNI caducado y aun así embarcó.", 4],
      ["Ana", "Organizó la cena sorpresa sin que nadie se enterase.", 3],
      ["Diego", "Ganó la porra del Mundial sin haber visto un partido.", 2],
      ["Sara", "Hizo paella para veinte en una barbacoa de camping.", 1],
    ],
  },
  {
    title: "Peor puntualidad",
    description: "Para quien siempre está «a cinco minutos».",
    revealStyle: "direct",
    hideVotes: true,
    nominees: [
      ["Pablo", "Llegó a su propio cumpleaños cuando ya se había cortado la tarta.", 7],
      ["Irene", "Tres trenes perdidos en el mismo mes.", 5],
      ["Hugo", "«Ya bajo» y bajó cuarenta minutos después.", 3],
      ["Marta", "Puso la alarma en la zona horaria equivocada.", 1],
    ],
  },
  {
    title: "Revelación del año",
    description: "Quien más nos ha sorprendido estos doce meses.",
    nominees: [
      ["Carla", "Corrió su primera media maratón sin avisar a nadie.", 5],
      ["Nico", "Aprendió a cocinar y ahora no hay quien le saque de la cocina.", 5],
      ["Elena", "Se apuntó a teatro y acabó de protagonista.", 4],
      ["Raúl", "Dejó el móvil un mes entero.", 2],
    ],
  },
];

const BOX = { rot: 0, opacity: 1, locked: false };

const QUIZ_SLIDE: ShowSlide = {
  id: "demo-slide-quiz",
  kind: "quiz",
  title: "¿Quién llegó tarde a más cenas este año?",
  body: "",
  image: null,
  winnerName: "",
  winnerUserId: null,
  photos: [],
  months: [],
  song: null,
  design: null,
  notes: "",
  quiz: { answers: ["Hugo", "Sara", "Diego", "Paula"], seconds: 20, correct: 2 },
};

const SLIDES: ShowSlide[] = [
  {
    id: "demo-slide-0",
    kind: "text",
    title: "Brindis",
    body: "Antes de seguir: todos arriba y copa en alto.",
    image: null,
    winnerName: "",
    winnerUserId: null,
    photos: [],
    months: [],
    song: null,
    design: null,
    notes: "",
    quiz: null,
  },
  {
    id: "demo-slide-1",
    kind: "photos",
    title: "El año en fotos",
    body: "Lo mejor del álbum, en bucle.",
    image: null,
    winnerName: "",
    winnerUserId: null,
    photos: [],
    months: [],
    song: null,
    design: null,
    notes: "",
    quiz: null,
  },
  {
    id: "demo-slide-2",
    kind: "award",
    title: "Premio a toda una vida",
    body: "Sin votación: lo decide la organización.",
    image: null,
    winnerName: "Noelia",
    winnerUserId: null,
    photos: [],
    months: [],
    song: null,
    design: null,
    notes: "",
    quiz: null,
  },
  {
    id: "demo-slide-3",
    kind: "year",
    title: "El año en un minuto",
    body: "Doce meses del álbum, uno detrás de otro.",
    image: null,
    winnerName: "",
    winnerUserId: null,
    photos: [],
    months: [],
    song: null,
    design: null,
    notes: "",
    quiz: null,
  },
  {
    id: "demo-slide-4",
    kind: "design",
    title: "La frase del año",
    body: "",
    image: null,
    winnerName: "",
    winnerUserId: null,
    photos: [],
    months: [],
    song: null,
    notes: "Leer la frase despacio. Al clic sale quién la dijo.",
    quiz: null,
    design: {
      v: 1,
      bg: { color: "#072533", color2: "#0a1011", angle: 160, image: null, dim: 0.5, blur: 0, embers: true },
      notes: "",
      transition: "zoom",
      els: [
        { ...BOX, id: "d1", loop: "float", t: "shape", shape: "ellipse", x: 1060, y: -220, w: 760, h: 760, fill: "#f2a366", fill2: "#ff9f59", stroke: "#ffffff", strokeW: 0, radius: 0, opacity: 0.18 },
        { ...BOX, id: "d2", anim: { fx: "fade", click: 0, delay: 0, dur: 0.6 }, t: "text", x: 140, y: 120, w: 900, h: 60, text: "La frase del año", font: "sans", size: 40, weight: 800, color: "#f2a366", align: "left", lh: 1.1, upper: true, shadow: false, glow: false },
        { ...BOX, id: "d3", anim: { fx: "wipe", click: 0, delay: 0.3, dur: 0.6 }, t: "shape", shape: "rect", x: 140, y: 196, w: 160, h: 8, fill: "#f2a366", fill2: null, stroke: "#ffffff", strokeW: 0, radius: 4 },
        { ...BOX, id: "d4", anim: { fx: "rise", click: 0, delay: 0.5, dur: 0.9 }, t: "text", x: 140, y: 270, w: 1180, h: 340, text: "«Yo invito a la siguiente ronda»", font: "serif", size: 120, weight: 400, color: "#ffffff", align: "left", lh: 1.02, upper: true, shadow: true, glow: false },
        { ...BOX, id: "d5", anim: { fx: "fade", click: 1, delay: 0, dur: 0.7 }, t: "text", x: 140, y: 690, w: 900, h: 60, text: "Hugo, en marzo. Nunca llegó a pagarla.", font: "sans", size: 40, weight: 600, color: "#ffffff", align: "left", lh: 1.2, upper: false, shadow: false, glow: false, opacity: 0.8 },
        { ...BOX, id: "d6", anim: { fx: "pop", click: 1, delay: 0.3, dur: 0.6 }, t: "emoji", emoji: "🍻", x: 1210, y: 560, w: 260, h: 260, rot: 12 },
      ],
    },
  },
];

const PEOPLE = [
  "Ana", "Carla", "Diego", "Elena", "Hugo", "Irene", "Lucía", "Marta", "Nico",
  "Noelia", "Pablo", "Paula", "Raúl", "Sara", "Sergio", "Teresa", "Víctor",
];

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

export function buildDemoData(eventName: string): ShowData {
  let photo = 0;
  const wall = Array.from({ length: 24 }, (_, i) => snapshot(i));
  const categories = DRAFTS.map((d, ci) => {
    const top = Math.max(...d.nominees.map(([, , votes]) => votes));
    const nominees = d.nominees.map(([name, achievement, votes], ni) => ({
      id: `demo-${ci}-${ni}`,
      name,
      achievement,
      image: portrait(name, photo++),
      userId: null,
      votes,
      reasons: votes === top ? (d.reasons ?? []) : [],
    }));
    return {
      id: `demo-${ci}`,
      title: d.title,
      description: d.description,
      image: poster(ci),
      background: null,
      presenter: d.presenter ?? "",
      revealStyle: d.revealStyle ?? "eliminate",
      hideVotes: d.hideVotes ?? false,
      liveVote: false,
      notes: "",
      song: null,
      nominees,
      totalVotes: nominees.reduce((sum, n) => sum + n.votes, 0),
    };
  });
  const months: YearMonth[] = MONTHS.map((label, m) => ({
    label,
    photos: Array.from({ length: 3 + (m % 4) }, (_, k) => snapshot(m * 5 + k)),
  }));
  const slides = [...SLIDES, QUIZ_SLIDE].map((x) =>
    x.kind === "photos" ? { ...x, photos: wall.slice(0, 8) } : x.kind === "year" ? { ...x, months } : x,
  );
  const order: ShowItem[] = [
    { type: "category", id: categories[0].id },
    { type: "slide", id: slides[0].id },
    { type: "slide", id: slides[4].id },
    { type: "category", id: categories[1].id },
    { type: "slide", id: QUIZ_SLIDE.id },
    { type: "slide", id: slides[1].id },
    { type: "category", id: categories[2].id },
    { type: "slide", id: slides[3].id },
    { type: "category", id: categories[3].id },
    { type: "slide", id: slides[2].id },
  ];
  return {
    eventName,
    voterCount: 17,
    photos: wall,
    categories,
    slides,
    order,
    credits: {
      hidden: [],
      thanks: "Gracias",
      thanksSub: "por un año más.",
      blocks: [
        {
          id: "demo-sponsors",
          kind: "sponsors",
          role: "Patrocinado por",
          lines: ["Bar Manolo", "Kebab El Sultán", "El Wi-Fi del vecino"],
          logos: [
            { name: "Bar Manolo", imageId: null },
            { name: "Kebab El Sultán", imageId: null },
            { name: "El Wi-Fi del vecino", imageId: null },
          ],
          place: "middle",
        },
        {
          id: "demo-crew",
          kind: "lines",
          role: "Equipo técnico",
          lines: ["Catering: La abuela de Hugo", "Seguridad: El perro de Sara", "Peluquería: Nadie, y se nota"],
          place: "end",
        },
        {
          id: "demo-joke",
          kind: "joke",
          role: "",
          lines: ["Ningún Diego resultó herido durante la grabación de esta gala."],
          place: "after",
        },
      ],
    },
    capsule: [
      { name: "Sara", text: "Hugo por fin aprenderá a aparcar a la primera." },
      { name: "Diego", text: "Este año ganaré yo la porra. Apuntadlo." },
      { name: "Paula", text: "Alguien del grupo se irá a vivir fuera." },
    ],
    porra: [
      { name: "Ana", points: 3 },
      { name: "Hugo", points: 2 },
      { name: "Sara", points: 2 },
      { name: "Diego", points: 1 },
      { name: "Paula", points: 0 },
    ],
    porraPlayers: 5,
    startsAt: null,
    people: PEOPLE,
    host: "La organización",
    photographers: [
      { name: "Lucía", count: 214 },
      { name: "Sergio", count: 96 },
      { name: "Teresa", count: 41 },
    ],
    music: { lobby: null, credits: null, songs: [], mix: { music: 85, sfx: 80, fade: 1200 } },
    designs: { intro: null, category: null, outro: null },
  };
}
