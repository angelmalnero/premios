import type { ShowData } from "@/lib/types";

// Datos inventados para ver la presentación sin votos reales.
// Las "fotos" son ilustraciones SVG generadas aquí mismo.

const PALETTE = [
  { bg: "#c7f0da", fg: "#103c25" },
  { bg: "#262622", fg: "#ffffff" },
  { bg: "#6845ab", fg: "#ffffff" },
  { bg: "#e5e5e0", fg: "#262622" },
  { bg: "#435ee5", fg: "#ffffff" },
  { bg: "#7e238b", fg: "#ffffff" },
  { bg: "#f6f6f3", fg: "#62625b" },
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
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">` +
      `<rect width="400" height="500" fill="${bg}"/>` +
      `<circle cx="200" cy="190" r="92" fill="${fg}" opacity=".16"/>` +
      `<path d="M40 500c0-110 72-180 160-180s160 70 160 180z" fill="${fg}" opacity=".16"/>` +
      `<text x="200" y="222" font-family="system-ui,sans-serif" font-size="92" font-weight="800" fill="${fg}" text-anchor="middle">${letters}</text>` +
      `</svg>`,
  );
}

function poster(i: number) {
  const { bg, fg } = PALETTE[(i + 2) % PALETTE.length];
  return svgUrl(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">` +
      `<rect width="400" height="500" fill="${bg}"/>` +
      `<circle cx="300" cy="120" r="150" fill="${fg}" opacity=".14"/>` +
      `<circle cx="90" cy="400" r="120" fill="${fg}" opacity=".1"/>` +
      `<path d="M200 150l22 45 50 7-36 35 9 50-45-24-45 24 9-50-36-35 50-7z" fill="${fg}" opacity=".85"/>` +
      `</svg>`,
  );
}

type Draft = {
  title: string;
  description: string;
  nominees: [name: string, achievement: string, votes: number][];
};

const DRAFTS: Draft[] = [
  {
    title: "Mejor momento del año",
    description: "El momento que más veces hemos vuelto a contar en la sobremesa.",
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

export function buildDemoData(eventName: string): ShowData {
  let photo = 0;
  return {
    eventName,
    voterCount: 17,
    categories: DRAFTS.map((d, ci) => {
      const nominees = d.nominees.map(([name, achievement, votes], ni) => ({
        id: `demo-${ci}-${ni}`,
        name,
        achievement,
        image: portrait(name, photo++),
        votes,
      }));
      return {
        id: `demo-${ci}`,
        title: d.title,
        description: d.description,
        image: poster(ci),
        nominees,
        totalVotes: nominees.reduce((sum, n) => sum + n.votes, 0),
      };
    }),
  };
}
