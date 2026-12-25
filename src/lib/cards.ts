// Cartas coleccionables: qué lleva cada carta y frases para inventarlas.
// Los marcos son propios; los juegos de cartas solo son la inspiración.

export const CARD_STYLES = {
  magia: { label: "Magia", hint: "Hechizos y leyendas, con su pergamino", power: "Fuerza", guard: "Resistencia" },
  piratas: { label: "Piratas", hint: "La foto a toda la carta, como un cartel", power: "Poder", guard: "Contraataque" },
  criaturas: { label: "Criaturas", hint: "Puntos de vida, ataques y debilidad", power: "Puntos de vida", guard: "Debilidad" },
} as const;
export type CardStyle = keyof typeof CARD_STYLES;

export const CARD_TONES = {
  fuego: { label: "Fuego", base: "#c23b22", dark: "#4e120b", light: "#f7c9a8" },
  agua: { label: "Agua", base: "#2673a8", dark: "#0b2c47", light: "#c2e0f0" },
  bosque: { label: "Bosque", base: "#3b7f45", dark: "#12331b", light: "#cfe5c0" },
  sol: { label: "Sol", base: "#d99a22", dark: "#553406", light: "#fbeab5" },
  noche: { label: "Noche", base: "#6b4aa0", dark: "#22123f", light: "#dccdf0" },
  acero: { label: "Acero", base: "#6c7d85", dark: "#1f292e", light: "#dbe3e6" },
} as const;
export type CardTone = keyof typeof CARD_TONES;

export const CARD_RARITIES = {
  comun: { label: "Común", hint: "Mate, con el marco liso", stars: 1, level: 1, hit: false, chance: 40, color: "#b9c2c6" },
  rara: { label: "Rara", hint: "La foto brilla y el marco es de plata", stars: 2, level: 2, hit: false, chance: 28, color: "#7fc4e8" },
  epica: { label: "Épica", hint: "Brillo de galaxia y marco violeta", stars: 3, level: 3, hit: false, chance: 17, color: "#c59bf5" },
  fullart: { label: "Full art", hint: "La foto ocupa toda la carta, con textura", stars: 4, level: 3, hit: true, chance: 9, color: "#eef4f7" },
  legendaria: { label: "Legendaria", hint: "La foto entra en un paisaje de su color", stars: 5, level: 4, hit: true, chance: 4.5, color: "#ffc857" },
  dorada: { label: "Dorada", hint: "Toda de oro, foto incluida. La más rara", stars: 6, level: 4, hit: true, chance: 1.5, color: "#ffd873" },
} as const;
export type CardRarity = keyof typeof CARD_RARITIES;

export const CARD_LIMITS = { name: 32, kind: 48, power: 6, guard: 16, moveName: 30, moveText: 130, damage: 5, quote: 110, set: 40, award: 80 } as const;
export const MAX_COST = 9;
/** Un «hit»: sale boca abajo y se destapa. */
export const isHit = (spec: CardSpec) => spec.manga || CARD_RARITIES[spec.rarity].hit;

/** Cartas que puede guardar cada persona. */
export const MAX_CARDS = 80;

export type CardMove = { name: string; text: string; damage: string };

export type CardSpec = {
  style: CardStyle;
  tone: CardTone;
  rarity: CardRarity;
  name: string;
  /** La línea de tipo: «Leyenda del grupo». */
  kind: string;
  cost: number;
  power: string;
  guard: string;
  moves: CardMove[];
  quote: string;
  /** Al pie: el nombre de los premios. */
  set: string;
  /** Encuadre de la foto: aumento y punto que queda en el centro (0 a 1). */
  crop: { zoom: number; x: number; y: number };
  /** El premio que ganó, o vacío. */
  award: string;
  /** De qué ganador salió, aunque luego se cambie el nombre. */
  origin: string;
  /** Edición manga, solo para ganadores: viñetas en blanco y negro y la foto a color. */
  manga: boolean;
};

/** Direcciones de foto que puede llevar una carta: del álbum o de un premio. */
export const CARD_PHOTO = /^\/api\/(album|images)\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export type SavedCard = {
  id: string;
  spec: CardSpec;
  /** Foto grande y, si es del álbum, su miniatura. */
  src: string | null;
  thumb: string | null;
  mine: boolean;
  by: string | null;
  /** De un premio que aún no se ha destapado: solo la ve el admin. */
  held: boolean;
};

/** Un ganador del que se puede hacer una carta. */
export type CardWinner = { key: string; name: string; award: string; event: string; src: string | null; current: boolean };

export const originOf = (w: CardWinner) => `${w.event}|${w.award}|${w.name}`.slice(0, 300);

const KINDS: Record<CardStyle, string[]> = {
  magia: ["Criatura legendaria: humano", "Hechicero de sobremesa", "Conjuro andante", "Encantamiento nocturno", "Viajero entre bares"],
  piratas: ["Capitán de la tripulación", "Contramaestre", "Cocinero de a bordo", "Vigía del grupo", "Grumete con ambición"],
  criaturas: ["Criatura básica", "Criatura evolucionada", "Criatura nocturna", "Criatura salvaje de interior", "Criatura de sofá"],
};

const MOVES: Omit<CardMove, "damage">[] = [
  { name: "Llegar tarde", text: "Pierde el primer turno, pero entra saludando a todo el mundo." },
  { name: "La última y nos vamos", text: "Repite este turno tantas veces como quieras." },
  { name: "Audio de siete minutos", text: "El rival no puede jugar hasta que lo escuche entero." },
  { name: "Visto a las 3:47", text: "Ignora el próximo ataque. Contestará mañana." },
  { name: "Plan improvisado", text: "Roba una carta. Nadie sabe cómo, pero sale bien." },
  { name: "Yo invito", text: "Cura a todo el grupo. Solo se puede usar una vez al año." },
  { name: "Siesta estratégica", text: "Recupera toda la energía y se pierde lo importante." },
  { name: "Mirada fulminante", text: "El rival baja la voz durante dos turnos." },
  { name: "Foto movida", text: "Esquiva cualquier ataque, pero sale borroso en todas." },
  { name: "Me sé un atajo", text: "Avanza tres casillas y retrocede cinco." },
  { name: "Risa contagiosa", text: "Todos los jugadores pierden un turno riéndose." },
  { name: "Tengo una idea", text: "Lanza una moneda. Si sale cara, acaba en anécdota." },
  { name: "Cinco minutos y salgo", text: "Retrasa la partida cuarenta minutos." },
  { name: "Baile prohibido", text: "Despeja la pista entera. No se puede bloquear." },
];

const AWARD_MOVES: ((award: string) => Omit<CardMove, "damage">)[] = [
  (a) => ({ name: "Discurso de ganador", text: `Enseña el premio «${a}» y nadie puede interrumpir.` }),
  (a) => ({ name: "Aura de campeón", text: `Mientras tenga «${a}», entra en juego con ovación.` }),
  (a) => ({ name: "Votado por todos", text: `Ganó «${a}». El rival no puede pedir recuento.` }),
];

const QUOTES = [
  "Dijo que se quedaba un rato. Eso fue el martes.",
  "Las leyendas nacen. Esta, además, trasnocha.",
  "Nadie le vio llegar, pero todos le oyeron.",
  "No es suerte. Bueno, un poco sí.",
  "Hay quien colecciona cartas y quien acaba en una.",
  "Su grupo de WhatsApp le teme y le adora.",
];

const WEAK = ["Madrugar", "Los lunes", "Los planes", "La cuenta", "El reguetón", "Las escaleras"];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const between = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** La rareza, a suertes: casi siempre normal y muy de vez en cuando, dorada. */
function rollRarity(): CardRarity {
  let left = Math.random() * 100;
  for (const [key, { chance }] of Object.entries(CARD_RARITIES)) if ((left -= chance) < 0) return key as CardRarity;
  return "comun";
}

/** Los números, a la escala de cada estilo. */
export function inventNumbers(style: CardStyle, rarity: CardRarity) {
  const { level } = CARD_RARITIES[rarity];
  if (style === "magia") {
    return { cost: between(level, level + 3), power: String(between(level, level * 3)), guard: String(between(level, level * 3)), damage: ["", ""] };
  }
  if (style === "piratas") {
    return { cost: between(level + 1, level + 5), power: String(between(level * 2 + 1, level * 2 + 4) * 1000), guard: `+${between(1, 2)}000`, damage: ["", ""] };
  }
  return {
    cost: between(1, 3),
    power: String(between(level * 5, level * 7 + 4) * 10),
    guard: pick(WEAK),
    damage: [String(between(1, level + 2) * 10), String(between(level + 3, level * 4 + 4) * 10)],
  };
}

/** Las palabras: tipo, dos habilidades y una frase. */
export function inventWords(style: CardStyle, award: string | null, damage: string[]): Pick<CardSpec, "kind" | "moves" | "quote"> {
  const first = award ? pick(AWARD_MOVES)(award) : pick(MOVES);
  const second = pick(MOVES.filter((m) => m.name !== first.name));
  return {
    kind: pick(KINDS[style]),
    moves: [first, second].map((m, i) => ({ name: m.name, text: cut(m.text, CARD_LIMITS.moveText), damage: damage[i] ?? "" })),
    quote: pick(QUOTES),
  };
}

export function inventCard(base: { style: CardStyle; name: string; award: string | null; set: string; origin?: string }): CardSpec {
  const rarity: CardRarity = base.award ? "legendaria" : rollRarity();
  const { damage, ...numbers } = inventNumbers(base.style, rarity);
  return {
    style: base.style,
    tone: pick(Object.keys(CARD_TONES) as CardTone[]),
    rarity,
    name: cut(base.name, CARD_LIMITS.name),
    ...numbers,
    ...inventWords(base.style, base.award, damage),
    set: cut(base.set, CARD_LIMITS.set),
    crop: { zoom: 1, x: 0.5, y: 0.35 },
    award: cut(base.award ?? "", CARD_LIMITS.award),
    origin: base.origin ?? "",
    manga: base.award !== null,
  };
}
