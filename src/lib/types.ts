import type { DesignDoc, DesignFields } from "./design";
import type { CreditsConfig } from "./credits";
import type { ShowCast } from "./characters";
// Tipos que viajan del servidor a los componentes de cliente.

export const MAX_USERS = 17;

/** Espacio del álbum: el 1 GB gratis de Vercel Blob. */
export const ALBUM_BYTES = 1_000_000_000;
/**
 * Tope de seguridad de fotos: cada una guarda su miniatura en la base de
 * datos (Neon gratis tiene 0,5 GB). Con fotos de móvil no se llega antes de
 * llenar el GB.
 */
export const MAX_PHOTOS = 5000;
/**
 * Subidas permitidas en 30 días. Cada subida gasta una de las 2.000
 * operaciones al mes del plan gratis de Vercel Blob; si se pasan, Vercel
 * bloquea el almacén 30 días. Se deja margen.
 */
export const MAX_PHOTOS_PER_MONTH = 1800;

export type NomineeView = {
  id: string;
  name: string;
  achievement: string;
  imageId: string | null;
  /** Si el nominado es una foto del álbum. */
  photoId: string | null;
  /** Si el nominado es alguien del grupo (null: alguien de fuera). */
  userId: string | null;
};

export type CategoryCardView = {
  id: string;
  title: string;
  tier: string;
  description: string;
  thumbnailId: string | null;
  nominees: NomineeView[];
  votedNomineeId: string | null;
  votedReason: string | null;
  predictedNomineeId: string | null;
};

export type RevealStyle = "eliminate" | "direct" | "podium";

// Presentación: las imágenes ya llegan como URL (reales o de ejemplo).
export type ShowNominee = {
  id: string;
  name: string;
  achievement: string;
  image: string | null;
  votes: number;
  /** Los «por qué» anónimos de quienes le votaron. */
  reasons: string[];
  /** Si es alguien del grupo. */
  userId: string | null;
};

export type ShowCategory = {
  id: string;
  title: string;
  description: string;
  image: string | null;
  /** Foto del álbum de fondo en la gala. */
  background: string | null;
  /** Quién entrega el premio. */
  presenter: string;
  /** Premio principal, otro o menor. */
  tier?: "main" | "other" | "minor";
  revealStyle: RevealStyle;
  hideVotes: boolean;
  /** Se vota en directo en mitad de la gala. */
  liveVote: boolean;
  /** Notas para quien presenta. Solo llegan al admin. */
  notes: string;
  /** Canción que suena cuando sale el ganador. */
  song: string | null;
  totalVotes: number;
  /** En el orden en que los creó el admin (no por votos). */
  nominees: ShowNominee[];
};

export type ShowSlide = {
  id: string;
  kind: "text" | "photos" | "award" | "year" | "design" | "trailer" | "quiz" | "capsule";
  title: string;
  body: string;
  image: string | null;
  winnerName: string;
  /** Si quien gana el premio especial es del grupo. */
  winnerUserId: string | null;
  /** Pase de fotos: fotos grandes de la carpeta elegida. */
  photos: string[];
  /** Forma de cada foto (ancho entre alto), en el mismo orden. */
  ratios?: number[];
  /** El año en un minuto: fotos de cada mes, del más antiguo al más reciente. */
  months: YearMonth[];
  /** Canción que suena en esta diapositiva. */
  song: string | null;
  /** Diapositiva libre: su diseño. */
  design: DesignDoc | null;
  /** Notas para quien presenta (solo el admin). */
  notes: string;
  /** Quiz: respuestas y tiempo; la buena (correct) va tapada hasta destaparla. */
  quiz: { answers: string[]; seconds: number; correct: number | null } | null;
};

/** Pregunta del quiz tal como se guarda. */
export type QuizSpec = { answers: string[]; correct: number; seconds: number };

/** Predicción de la cápsula del tiempo, escrita en la gala del año pasado. */
export type CapsuleNote = { name: string; text: string };

export type YearMonth = { label: string; photos: string[] };

/** Canción subida por el admin. Se descarga a trozos: /api/songs/{id}/{n}. */
export type ShowSong = {
  id: string;
  title: string;
  parts: number;
  mime: string;
  /** Volumen propio (0-100) y segundo en que empieza. */
  volume: number;
  startAt: number;
};

/** Cómo suena la gala: volumen de la música y de los efectos (0-100), fundido en ms. */
export type SoundMix = { music: number; sfx: number; fade: number };

export type ShowItem = { type: "category" | "slide"; id: string };

export type PorraEntry = { name: string; points: number };

export type ShowData = {
  eventName: string;
  voterCount: number;
  /** En el orden de la gala. */
  categories: ShowCategory[];
  slides: ShowSlide[];
  /** Orden de la gala: categorías y diapositivas propias mezcladas. */
  order: ShowItem[];
  /** Miniaturas del álbum para el muro de fotos de la gala. */
  photos: string[];
  /** Clasificación de la porra (vacía hasta que toca enseñarla). */
  porra: PorraEntry[];
  /** Cuánta gente jugó a la porra (decide si hay diapositiva). */
  porraPlayers: number;
  /** Hora prevista de la gala (ISO), para la cuenta atrás de la sala de espera. */
  startsAt: string | null;
  /** La gente del grupo, para los créditos. */
  people: string[];
  /** Quién organiza, para los créditos. */
  host: string | null;
  /** Quién ha subido fotos al álbum, para los créditos. */
  photographers: { name: string; count: number }[];
  /** Créditos editados a mano: bloques tuyos, qué se oculta y el «Gracias». */
  credits: CreditsConfig;
  /** Música: la de la sala de espera, la de los créditos y todas las canciones. */
  music: { lobby: string | null; credits: string | null; songs: ShowSong[]; mix: SoundMix };
  /** Portada, entrada de cada premio y despedida diseñadas (null: automáticas). */
  designs: ShowDesigns;
  /** Cápsula del tiempo del año pasado: se abre en esta gala. */
  capsule: CapsuleNote[];
  /** Personajes que presentan y lo que dicen en cada diapositiva. */
  cast?: ShowCast;
};

/** Una diapositiva del guion, en la columna de miniaturas del editor. */
export type GuionItem = {
  /** fixed: portada o despedida (id = intro u outro). */
  type: "fixed" | "category" | "slide";
  id: string;
  title: string;
  kind: string;
  /** Diseño hecho a mano, si lo tiene. */
  design: DesignDoc | null;
  fields: DesignFields | null;
  /** Dónde se edita en el editor de diapositivas (si se puede). */
  href: string | null;
};

export type ShowDesigns = { intro: DesignDoc | null; category: DesignDoc | null; outro: DesignDoc | null };

/** Dónde va la gala en directo. */
export type GalaState = {
  live: boolean;
  key: string;
  step: number;
  version: number;
};

/** Resultados que se van destapando durante la gala en directo. */
export type GalaReveal = Record<
  string,
  { votes: Record<string, number>; reasons: Record<string, string[]> }
>;

export type GalaPoll = GalaState & {
  /** La presentación está abierta para que cada uno la vea a su ritmo. */
  open: boolean;
  reveal: GalaReveal;
  porra: PorraEntry[] | null;
  /** Premios especiales ya destapados: quién se lo lleva. */
  awards: Record<string, { winnerName: string; winnerUserId: string | null; image: string | null }>;
  /** Reacciones nuevas; las tuyas ya las has visto al lanzarlas. */
  reactions: { id: number; emoji: string; mine: boolean }[];
  lastReaction: number;
  /** Quién ha entrado ya con el móvil (en el orden en que llegaron). */
  present: string[];
  /** Selfies de la alfombra roja, en el orden en que llegaron. */
  selfies: Selfie[];
  /** Votación en directo en curso. */
  liveVote: {
    categoryId: string;
    voters: number;
    total: number;
    mine: string | null;
  } | null;
  /** Apuestas de la sala en el premio que está en pantalla. */
  bets: GalaBets | null;
  /** Quién conoce mejor al grupo: aciertos en los premios ya destapados. */
  ranking: { name: string; hits: number; me: boolean }[];
  /** Pregunta del quiz en pantalla. */
  quiz: GalaQuiz | null;
  /** Clasificación del quiz con las preguntas ya destapadas. */
  quizBoard: { name: string; points: number; me: boolean }[];
  /** Mensajes nuevos del muro. */
  messages: { id: number; name: string; text: string; mine: boolean }[];
  lastMessage: number;
  /** Cápsula del tiempo en pantalla: cuántas predicciones hay y la mía. */
  capsule: { sealed: number; mine: string | null } | null;
};

export type GalaQuiz = {
  slideId: string;
  /** Aún se puede responder. */
  open: boolean;
  /** Milisegundos que quedan para responder. */
  remaining: number;
  answered: number;
  total: number;
  mine: number | null;
  /** Al destapar: cuántos eligieron cada respuesta, la buena y mis puntos. */
  counts: number[] | null;
  correct: number | null;
  myPoints: number | null;
};

/** Cifras de la noche para los créditos finales. */
export type CreditStats = {
  /** Quién más mandó cada emoji (los que más se usaron). */
  senders: { name: string; emoji: string; n: number }[];
  totalReactions: number;
  /** Diapositivas con más reacciones (por su clave en la gala). */
  moments: { key: string; n: number }[];
  /** Quién sale en más fotos del álbum. */
  tagged: { name: string; n: number } | null;
  /** Tomas falsas: las fotos con más 😂. */
  bloopers: { photo: string; n: number }[];
};

export type Selfie = { name: string; photo: string; at: number };

export type GalaBets = {
  categoryId: string;
  /** Aún se puede apostar (los nominados están en pantalla, sin destapar). */
  open: boolean;
  counts: Record<string, number>;
  total: number;
  mine: string | null;
  /** Quién acertó, cuando ya se ha destapado. */
  right: string[] | null;
};

export const REACTIONS = ["👏", "😂", "🔥", "😮", "❤️", "🍻"] as const;

export type AlbumPhoto = {
  id: string;
  /** Dirección de la foto grande. */
  full: string;
  thumbId: string;
  width: number;
  height: number;
  takenAt: string;
  uploaderId: string | null;
  folderId: string | null;
  /** Reacciones de todos, por emoji. */
  reactions: Partial<Record<PhotoReaction, number>>;
  /** Total de reacciones (para «las más queridas»). */
  loves: number;
  /** Mi reacción, si he reaccionado. */
  mine: PhotoReaction | null;
  /** Quién sale en la foto (ids de usuario). */
  people: string[];
};

export const PHOTO_REACTIONS = ["❤️", "😂", "🔥", "😮"] as const;
export type PhotoReaction = (typeof PHOTO_REACTIONS)[number];

export type AlbumPerson = { id: string; displayName: string };

export type AlbumFolder = { id: string; name: string; createdBy: string | null };

/** Carpetas del álbum: largo máximo del nombre y cuántas puede haber. */
export const FOLDER_NAME_MAX = 40;
export const MAX_FOLDERS = 60;

export type AlbumQuota = {
  /** Bytes ocupados: fotos grandes y canciones de la gala. */
  usedBytes: number;
  /** De ellos, los de las canciones. */
  songBytes: number;
  /** Fotos en el álbum. */
  count: number;
  /** Fotos que se pueden subir este mes (tope de operaciones de Blob). */
  monthLeft: number;
  /** Por qué no se puede subir, si no se puede. */
  blocked: "space" | "month" | "count" | null;
  /** Si el tope que manda es el mensual, cuándo se libera la siguiente. */
  monthlyUntil: string | null;
};

/** "120 MB", "1,2 GB". */
export function formatBytes(bytes: number) {
  if (bytes >= 1e9) {
    return `${(bytes / 1e9).toLocaleString("es-ES", { maximumFractionDigits: 2 })} GB`;
  }
  return `${Math.round(bytes / 1e6).toLocaleString("es-ES")} MB`;
}

/** Canciones de la gala: van a trozos de 3,5 MB (Vercel deja pasar 4,5 MB). */
export const SONG_PART_BYTES = 3_500_000;
export const MAX_SONG_BYTES = 15_000_000;
export const MAX_SONGS = 20;

/** Vídeos y GIF de las diapositivas libres: también a trozos, en el mismo almacén. */
export const MAX_CLIP_BYTES = 25_000_000;
export const MAX_CLIPS = 20;
export const MAX_CLIP_PARTS = Math.ceil(MAX_CLIP_BYTES / 3_500_000);
export const CLIP_TYPES = ["video/mp4", "video/webm", "image/gif"] as const;
export const SONG_TYPES = [
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/x-m4a",
  "audio/aac",
  "audio/ogg",
  "audio/webm",
  "audio/wav",
  "audio/x-wav",
] as const;

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function imageUrl(id: string) {
  return `/api/images/${id}`;
}
