// Personajes que presentan la gala: cómo son, qué voz tienen y qué dicen en
// cada diapositiva. Sin nada del navegador ni del servidor.
import { joinNames, type Slide, slideLabel, winnersOf } from "./gala";

export const MAX_CHARACTERS = 12;
export const MAX_LINES = 8;
export const MAX_LINE_LENGTH = 300;

export const LOOK_OPTIONS = {
  species: { human: "Persona", robot: "Robot", alien: "Alien", cat: "Gato", skull: "Calavera", dog: "Perro", bear: "Oso", bunny: "Conejo", pig: "Cerdito", frog: "Rana", monster: "Monstruo", pumpkin: "Calabaza" },
  build: { normal: "Normal", slim: "Delgado", strong: "Fuerte", curvy: "Con curvas", round: "Redondo", pear: "De pera" },
  jaw: { oval: "Ovalada", round: "Redonda", square: "Cuadrada", heart: "Corazón", long: "Alargada", chubby: "Mofletuda" },
  hair: {
    none: "Sin pelo",
    short: "Corto",
    quiff: "Tupé",
    side: "De lado",
    long: "Largo",
    bob: "Media melena",
    curly: "Rizado",
    afro: "Afro",
    spiky: "De punta",
    bun: "Moño",
    pigtails: "Coletas",
    braids: "Trenzas",
    mohawk: "Cresta",
  },
  eyes: {
    round: "Normales",
    lashes: "Pestañas",
    dots: "Puntitos",
    happy: "Risueños",
    sleepy: "Dormidos",
    wink: "Guiño",
    heart: "Corazones",
    star: "Estrellas",
    glow: "Brillantes",
  },
  brows: { none: "Sin cejas", flat: "Rectas", raised: "Levantadas", angry: "Enfadadas", worried: "Preocupadas" },
  nose: { soft: "Normal", small: "Pequeña", big: "Grande", pointy: "De punta" },
  beard: { none: "Sin barba", moustache: "Bigote", handlebar: "Bigotón", goatee: "Perilla", full: "Barba" },
  hat: {
    none: "Nada",
    top: "Chistera",
    crown: "Corona",
    tiara: "Tiara",
    cap: "Gorra",
    cowboy: "Vaquero",
    beret: "Boina",
    wizard: "Mago",
    chef: "Cocinero",
    grad: "Graduación",
    viking: "Vikingo",
    laurel: "Laurel",
    party: "De fiesta",
    santa: "Navidad",
    halo: "Aureola",
    horns: "Cuernos",
    pirate: "Pirata",
    sombrero: "Mexicano",
    bucket: "De pescador",
    helmet: "Casco de obra",
    detective: "Detective",
    flowers: "Corona de flores",
    unicorn: "Unicornio",
    bunnyears: "Orejas de conejo",
    antlers: "Cuernos de reno",
    propeller: "Gorra con hélice",
  },
  glasses: {
    none: "Nada",
    round: "Redondas",
    square: "Cuadradas",
    sun: "De sol",
    heart: "Corazones",
    monocle: "Monóculo",
    patch: "Parche",
  },
  outfit: {
    suit: "Traje",
    tuxedo: "Esmoquin",
    shirt: "Camisa",
    tee: "Camiseta",
    jersey: "Deportiva",
    hoodie: "Sudadera",
    sweater: "Jersey de punto",
    gown: "Vestido",
    sequins: "Lentejuelas",
    leather: "Chupa de cuero",
    kimono: "Kimono",
    chef: "Chaquetilla",
    armor: "Armadura",
    hero: "Superhéroe",
    puffer: "Plumífero",
    robe: "Albornoz",
    astronaut: "Astronauta",
    mariachi: "Mariachi",
    overalls: "Peto",
    tracksuit: "Chándal",
  },
  pattern: {
    none: "Liso",
    stripes: "Rayas",
    pin: "Raya fina",
    dots: "Lunares",
    checks: "Cuadros",
    stars: "Estrellas",
    hearts: "Corazones",
    zigzag: "Zigzag",
    leopard: "Leopardo",
    camo: "Camuflaje",
  },
  hand: {
    mic: "Micrófono",
    trophy: "Trofeo",
    envelope: "Sobre",
    glass: "Copa",
    bouquet: "Ramo",
    wand: "Varita",
    popcorn: "Palomitas",
    beer: "Cerveza",
    coffee: "Café",
    icecream: "Helado",
    lollipop: "Piruleta",
    pizza: "Pizza",
    phone: "Móvil",
    camera: "Cámara",
    guitar: "Guitarra",
    sword: "Espada",
    balloon: "Globo",
    gift: "Regalo",
    megaphone: "Megáfono",
    book: "Libro",
    ball: "Balón",
    clapper: "Claqueta",
    none: "Nada",
  },
} as const;

export const LOOK_COLORS = {
  skin: "Piel",
  hairColor: "Pelo",
  eyeColor: "Ojos",
  outfitColor: "Ropa",
  patternColor: "Estampado",
  accentColor: "Detalles",
  hatColor: "Sombrero",
} as const;

/** Medidas: nombre, mínimo y máximo (1 o 0 es lo normal). */
export const LOOK_SIZES = {
  headSize: { label: "Tamaño de la cabeza", min: 0.8, max: 1.3 },
  headWidth: { label: "Ancho de la cabeza", min: 0.82, max: 1.2 },
  eyeSize: { label: "Tamaño de los ojos", min: 0.6, max: 1.6 },
  eyeGap: { label: "Separación de los ojos", min: -10, max: 14 },
  mouthSize: { label: "Tamaño de la boca", min: 0.7, max: 1.5 },
  noseSize: { label: "Tamaño de la nariz", min: 0.6, max: 1.8 },
  bodyWidth: { label: "Ancho del cuerpo", min: 0.8, max: 1.15 },
  stature: { label: "Estatura", min: 0.78, max: 1.1 },
  neck: { label: "Largo del cuello", min: -14, max: 40 },
} as const;

/** Complementos: se pueden poner varios a la vez. */
export const EXTRAS = {
  earrings: "Pendientes",
  hoops: "Aros",
  pearls: "Perlas",
  chain: "Cadena",
  scarf: "Bufanda",
  bowtie: "Pajarita",
  tie: "Corbata",
  medal: "Medalla",
  sash: "Banda",
  suspenders: "Tirantes",
  pin: "Chapa",
  rose: "Rosa en el ojal",
  boa: "Boa de plumas",
  cape: "Capa",
  wings: "Alas de ángel",
  fairy: "Alas de hada",
  headphones: "Cascos",
  headset: "Micro de diadema",
  flower: "Flor en el pelo",
  bow: "Lazo",
  feather: "Pluma",
  band: "Cinta deportiva",
  mask: "Antifaz",
  clown: "Nariz de payaso",
  lips: "Labios pintados",
  blush: "Colorete",
  freckles: "Pecas",
  mole: "Lunar",
  plaster: "Tirita",
  warpaint: "Pintura de guerra",
  parrot: "Loro al hombro",
  sparkles: "Destellos",
  hearts: "Corazones flotando",
  notes: "Notas musicales",
  bubbles: "Burbujas",
  flames: "Llamas detrás",
  rays: "Rayos de luz",
  jetpack: "Mochila cohete",
  backpack: "Mochila",
  foxtail: "Cola de zorro",
  bag: "Bolso cruzado",
  badge: "Acreditación",
  lei: "Collar de flores",
  bandana: "Pañuelo al cuello",
  butterfly: "Mariposa",
  chick: "Pollito al hombro",
  fangs: "Colmillos",
  tear: "Lágrima",
  scar: "Cicatriz",
  glitter: "Purpurina",
} as const;

export type Extra = keyof typeof EXTRAS;
export const MAX_EXTRAS = 12;
export const MAX_PRINT = 8;

/** Piezas propias: una foto recortada o un dibujo hecho con IA, puestos donde se quiera. */
export const MAX_PIECES = 8;
export const PIECE_LAYERS = {
  back: "Detrás de todo",
  body: "Sobre la ropa",
  face: "Sobre la cara",
  head: "Sobre la cabeza",
  front: "Delante de todo",
} as const;
export const PIECE_SHAPES = { free: "Tal cual", circle: "Redonda", square: "Cuadrada" } as const;
/** Límites para colocar una pieza dentro del dibujo. */
export const PIECE_BOX = { x: [-20, 420], y: [-60, 500], size: [20, 480], rotate: [-180, 180] } as const;
export const MAX_SHAPES = 60;
/** Un trazo del dibujo, en un lienzo de 100 × 100. */
export type PieceStroke = { d: string; fill: string; stroke: string; strokeWidth: number };
export type Piece = {
  id: string;
  name: string;
  x: number;
  y: number;
  size: number;
  rotate: number;
  flip: boolean;
  layer: keyof typeof PIECE_LAYERS;
} & ({ kind: "image"; image: string; shape: keyof typeof PIECE_SHAPES } | { kind: "drawing"; strokes: PieceStroke[] });

/** Sitios habituales donde colocar una pieza nueva. */
export const PIECE_SPOTS = {
  hat: { label: "Sombrero", layer: "head", x: 200, y: 50, size: 190 },
  face: { label: "Cara", layer: "face", x: 200, y: 200, size: 150 },
  neck: { label: "Cuello", layer: "body", x: 200, y: 360, size: 120 },
  chest: { label: "Pecho", layer: "body", x: 200, y: 430, size: 110 },
  hand: { label: "Mano", layer: "front", x: 282, y: 320, size: 150 },
  shoulder: { label: "Hombro", layer: "body", x: 88, y: 320, size: 110 },
  back: { label: "Espalda", layer: "back", x: 200, y: 330, size: 400 },
  side: { label: "Al lado", layer: "front", x: 50, y: 420, size: 150 },
} as const satisfies Record<string, { label: string; layer: Piece["layer"]; x: number; y: number; size: number }>;
export type PieceSpot = keyof typeof PIECE_SPOTS;

/** Fotos subidas que usa un personaje. */
export function lookImages(look: CharacterLook | undefined): string[] {
  if (!look) return [];
  const list = look.pieces.flatMap((p) => (p.kind === "image" ? [p.image] : []));
  return look.printImage ? [look.printImage, ...list] : list;
}

export type LookOption = keyof typeof LOOK_OPTIONS;
export type LookColor = keyof typeof LOOK_COLORS;
export type LookSize = keyof typeof LOOK_SIZES;
export type CharacterLook = {
  [K in LookOption]: keyof (typeof LOOK_OPTIONS)[K] & string;
} & Record<LookColor, string> &
  Record<LookSize, number> & {
    extras: Extra[];
    /** Texto o emoji estampado en la ropa. */
    printText: string;
    /** Foto o logo estampado en la ropa (manda sobre el texto). */
    printImage: string | null;
    pieces: Piece[];
  };

/** "words" habla de verdad; los demás hacen ruiditos mientras sale el texto. */
export const VOICE_SOUNDS = {
  words: "Con palabras",
  blip: "Videojuego",
  robot: "Robot",
  monster: "Monstruo",
  alien: "Alien",
  bird: "Pajarito",
  trombone: "Trombón",
} as const;
export type VoiceSound = keyof typeof VOICE_SOUNDS;

/** name: voz del dispositivo ("" = la primera en español). pitch y rate, de 0,5 a 2. */
export type CharacterVoice = {
  name: string;
  pitch: number;
  rate: number;
  sound: VoiceSound;
  /** Voz creada a partir de los audios de una persona; manda sobre las demás. */
  clone?: string | null;
};

export type VoiceClone = { id: string; name: string };
export const MAX_CLONES = 10;
/** Velocidades que admite una voz de persona. */
export const CLONE_SPEED = [0.7, 1.2] as const;

/** Maneras de hablar listas para usar, sobre cualquier voz. */
export const VOICE_STYLES: { name: string; pitch: number; rate: number; retro?: boolean }[] = [
  // Además del tono, elige la voz más parecida que haya en el dispositivo.
  { name: "Tipo Loquendo", pitch: 0.9, rate: 0.95, retro: true },
  { name: "Natural", pitch: 1, rate: 1 },
  { name: "Locutor", pitch: 0.7, rate: 0.95 },
  { name: "Diva", pitch: 1.4, rate: 0.9 },
  { name: "Abuela", pitch: 1.3, rate: 0.75 },
  { name: "Peque", pitch: 1.8, rate: 1.15 },
  { name: "Gigante", pitch: 0.5, rate: 0.75 },
  { name: "Ardilla", pitch: 2, rate: 1.6 },
  { name: "Comentarista", pitch: 1.1, rate: 1.45 },
  { name: "Misterio", pitch: 0.6, rate: 0.8 },
  { name: "Con sueño", pitch: 0.8, rate: 0.6 },
];

export type Character = { id: string; name: string; look: CharacterLook; voice: CharacterVoice };

/** moment 0: al salir la diapositiva. 1: al destaparse el ganador (o la respuesta). */
export type CastLine = {
  characterId: string;
  galaKey: string;
  moment: 0 | 1;
  text: string;
  /** En una esquina o a lo grande, en el centro. */
  size: "corner" | "big";
};

export type ShowCast = {
  characters: Character[];
  lines: CastLine[];
  /** Personaje de cada premio: por "cat:id" o "slide:id". */
  mascots: Record<string, string>;
};

/** El personaje de un premio, si tiene. */
export function mascotOf(cast: ShowCast | undefined, key: string): Character | null {
  const id = cast?.mascots[key];
  return (id && cast?.characters.find((c) => c.id === id)) || null;
}

const base: CharacterLook = {
  species: "human",
  build: "normal",
  jaw: "oval",
  hair: "short",
  eyes: "round",
  brows: "flat",
  nose: "soft",
  beard: "none",
  hat: "none",
  glasses: "none",
  outfit: "suit",
  pattern: "none",
  hand: "mic",
  skin: "#e9b48f",
  hairColor: "#3a2418",
  eyeColor: "#3b2a1e",
  outfitColor: "#1f3b57",
  patternColor: "#33587d",
  accentColor: "#f2a366",
  hatColor: "#22242c",
  headSize: 1,
  headWidth: 1,
  eyeSize: 1,
  eyeGap: 0,
  mouthSize: 1,
  noseSize: 1,
  bodyWidth: 1,
  stature: 1,
  neck: 0,
  extras: [],
  printText: "",
  printImage: null,
  pieces: [],
};

type Preset = { name: string; look: CharacterLook; voice: CharacterVoice };
const preset = (name: string, pitch: number, rate: number, look: Partial<CharacterLook>): Preset => ({
  name,
  look: { ...base, ...look },
  voice: { name: "", pitch, rate, sound: "words" },
});

export const PRESETS: Preset[] = [
  preset("Don Galán", 0.8, 1, {
    hair: "quiff",
    jaw: "square",
    brows: "raised",
    beard: "moustache",
    outfit: "tuxedo",
    outfitColor: "#20242c",
    extras: ["rose"],
  }),
  preset("La Diva", 1.4, 0.95, {
    hair: "long",
    jaw: "heart",
    eyes: "lashes",
    eyeSize: 1.25,
    brows: "raised",
    nose: "small",
    outfit: "sequins",
    skin: "#c98a62",
    hairColor: "#7a1f3d",
    eyeColor: "#2f6b4f",
    outfitColor: "#a3224f",
    accentColor: "#ffd27a",
    extras: ["lips", "blush", "hoops", "sparkles"],
  }),
  preset("Robotín 3000", 0.5, 0.9, {
    species: "robot",
    hair: "none",
    eyes: "glow",
    brows: "none",
    outfit: "armor",
    skin: "#9fb4bb",
    eyeColor: "#6ff0ff",
    outfitColor: "#5d7680",
    extras: ["headphones"],
  }),
  preset("Zorblax", 1.8, 1.15, {
    species: "alien",
    hair: "none",
    eyeSize: 1.2,
    brows: "none",
    outfit: "hero",
    skin: "#8fd18a",
    eyeColor: "#1c1030",
    outfitColor: "#4c2f7a",
    printText: "Z",
    hand: "wand",
  }),
  preset("Míster Bigotes", 1.2, 0.9, {
    species: "cat",
    hair: "none",
    glasses: "monocle",
    hat: "top",
    brows: "none",
    outfit: "suit",
    pattern: "pin",
    skin: "#d9944f",
    eyeColor: "#3f7a3a",
    outfitColor: "#4a2a2a",
    patternColor: "#7a4a42",
    extras: ["rose"],
  }),
  preset("Calaverón", 0.55, 1.05, {
    species: "skull",
    hair: "mohawk",
    eyes: "glow",
    brows: "angry",
    outfit: "leather",
    skin: "#f1ead9",
    hairColor: "#e2503a",
    eyeColor: "#ff8a3c",
    outfitColor: "#22262b",
    extras: ["chain"],
  }),
  preset("Doña Reina", 1.15, 0.85, {
    hair: "bun",
    jaw: "round",
    eyes: "lashes",
    hairColor: "#d9d3cc",
    hat: "crown",
    hatColor: "#f6c344",
    outfit: "gown",
    outfitColor: "#5a2b7c",
    patternColor: "#7d49a5",
    pattern: "stars",
    glasses: "round",
    hand: "trophy",
    extras: ["pearls", "earrings", "blush", "sash"],
  }),
  preset("Osito Paco", 0.65, 0.9, {
    species: "bear",
    build: "round",
    hair: "none",
    brows: "none",
    outfit: "overalls",
    skin: "#a8744a",
    outfitColor: "#3f6fb5",
    patternColor: "#33587d",
    hand: "balloon",
    accentColor: "#ffd27a",
  }),
  preset("Croac", 1.5, 1.2, {
    species: "frog",
    build: "pear",
    hair: "none",
    brows: "none",
    hat: "propeller",
    hatColor: "#d8434e",
    outfit: "tracksuit",
    skin: "#7cc36a",
    outfitColor: "#e0a92e",
    accentColor: "#fff4d8",
    hand: "megaphone",
  }),
  preset("Lupe", 1.2, 1.05, {
    build: "curvy",
    hair: "braids",
    eyes: "lashes",
    hat: "sombrero",
    hatColor: "#c8502f",
    outfit: "mariachi",
    skin: "#c98a62",
    hairColor: "#1c1512",
    outfitColor: "#22262b",
    accentColor: "#ffd27a",
    hand: "guitar",
    extras: ["lips", "blush"],
  }),
  preset("El Capitán", 0.7, 1.1, {
    hair: "long",
    jaw: "long",
    beard: "full",
    hairColor: "#2a1a14",
    skin: "#b9784f",
    glasses: "patch",
    hat: "pirate",
    hatColor: "#22262b",
    outfit: "shirt",
    pattern: "stripes",
    outfitColor: "#f3eee4",
    patternColor: "#a32d2a",
    hand: "glass",
    extras: ["parrot", "hoops"],
  }),
];

const any = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const SKINS = ["#f6d3bb", "#e9b48f", "#d19a70", "#b9784f", "#8a5535", "#5d3a26", "#8fd18a", "#9ec7e8", "#d9a7e0", "#9fb4bb"];
const TINTS = ["#1f3b57", "#a3224f", "#20242c", "#4c2f7a", "#2f6b4f", "#c8502f", "#e0a92e", "#3f8fa8", "#f3eee4", "#d8668a"];
const HAIRS = ["#1c1512", "#3a2418", "#7a4a26", "#c98b3c", "#e8cf8c", "#a33a22", "#d9d3cc", "#7a1f3d", "#3f8fa8", "#8a4bb0"];

/** Un personaje al azar. Solo desde un clic (usa números aleatorios). */
export function randomLook(): CharacterLook {
  const look = { ...base } as Record<string, unknown>;
  for (const [key, values] of Object.entries(LOOK_OPTIONS)) look[key] = any(Object.keys(values));
  if (Math.random() < 0.55) look.species = "human";
  if (Math.random() < 0.5) look.hat = "none";
  if (Math.random() < 0.55) look.glasses = "none";
  if (Math.random() < 0.6) look.beard = "none";
  for (const [key, { min, max }] of Object.entries(LOOK_SIZES)) {
    look[key] = Math.round((min + (max - min) * (0.2 + Math.random() * 0.6)) * 100) / 100;
  }
  const extras = Object.keys(EXTRAS) as Extra[];
  return {
    ...(look as CharacterLook),
    skin: any(SKINS),
    hairColor: any(HAIRS),
    eyeColor: any(["#3b2a1e", "#2f6b4f", "#2d5f8a", "#6a4a8a", "#8a5a1e"]),
    outfitColor: any(TINTS),
    patternColor: any(TINTS),
    accentColor: any(["#f2a366", "#ffd27a", "#e2503a", "#6ff0ff", "#f3eee4", "#d8668a"]),
    hatColor: any(TINTS),
    extras: [...new Set([any(extras), any(extras), any(extras)])],
  };
}

/** Diapositivas que tienen un segundo momento: el ganador o la respuesta. */
export function hasReveal(slide: Slide) {
  return (
    slide.kind === "nominees" ||
    (slide.kind === "custom" && (slide.slide.kind === "award" || slide.slide.kind === "quiz"))
  );
}

/** Huecos que se rellenan solos en las frases. */
export const PLACEHOLDERS = {
  "{premio}": "Nombre del premio",
  "{nominados}": "Los nominados",
  "{ganador}": "Quien gana",
  "{votos}": "Votos del ganador",
  "{evento}": "Nombre de la gala",
} as const;

/**
 * Rellena los huecos. El ganador solo se dice cuando ya se ha destapado:
 * antes, unos puntos suspensivos, para no chafar la sorpresa.
 */
export function fillLine(text: string, slide: Slide, moment: 0 | 1, eventName: string) {
  const category = "category" in slide ? slide.category : null;
  const revealed = moment === 1 || slide.kind === "results";
  let winner = "";
  let votes = "";
  if (revealed && category) {
    const list = winnersOf(category);
    winner = joinNames(list.map((w) => w.name));
    votes = list.length ? String(list[0].votes) : "";
  } else if (revealed && slide.kind === "custom") {
    const { kind, quiz, winnerName } = slide.slide;
    winner = kind === "quiz" && quiz?.correct != null ? (quiz.answers[quiz.correct] ?? "") : winnerName;
  }
  const values: Record<string, string> = {
    "{premio}": category?.title ?? slideLabel(slide),
    "{nominados}": category ? joinNames(category.nominees.map((n) => n.name)) : "",
    "{ganador}": winner || "…",
    "{votos}": category?.hideVotes ? "…" : votes || "…",
    "{evento}": eventName,
  };
  return text.replace(/\{[a-z]+\}/g, (key) => values[key] ?? key);
}

/** Frases de ejemplo para arrancar el guion, según la diapositiva. */
export function sampleLines(galaKey: string, n: number): Pick<CastLine, "moment" | "text" | "size">[] {
  const pick = (list: string[]) => list[n % list.length];
  const say = (text: string, moment: 0 | 1 = 0, size: CastLine["size"] = "corner") => ({ moment, text, size });
  if (galaKey === "intro") return [say("¡Buenas noches a todos! Bienvenidos a {evento}. Poneos cómodos, que empezamos.", 0, "big")];
  if (galaKey === "outro") return [say("Y hasta aquí {evento}. ¡Gracias a todos y hasta el año que viene!", 0, "big")];
  if (galaKey.startsWith("cat:")) {
    return [
      say(
        pick([
          "Vamos con el siguiente premio: {premio}.",
          "Atención, que llega uno de los buenos: {premio}.",
          "Silencio en la sala. Toca entregar {premio}.",
          "Y ahora, el premio que todos esperabais: {premio}.",
        ]),
      ),
    ];
  }
  if (galaKey.startsWith("nom:")) {
    return [
      say(pick(["Los nominados son: {nominados}.", "Se lo disputan {nominados}. ¡Suerte!", "Aquí están: {nominados}. ¿Quién se lo lleva?"])),
      say(pick(["¡Y el premio es para {ganador}!", "¡{ganador}! ¡Un aplauso, por favor!", "¡Se lo lleva {ganador}! ¡Sube a por él!"]), 1),
    ];
  }
  return [];
}
