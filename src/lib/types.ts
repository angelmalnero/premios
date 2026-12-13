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
};

export type CategoryCardView = {
  id: string;
  title: string;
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
  revealStyle: RevealStyle;
  hideVotes: boolean;
  /** Se vota en directo en mitad de la gala. */
  liveVote: boolean;
  /** Notas para quien presenta. Solo llegan al admin. */
  notes: string;
  totalVotes: number;
  /** En el orden en que los creó el admin (no por votos). */
  nominees: ShowNominee[];
};

export type ShowSlide = {
  id: string;
  kind: "text" | "photos" | "award";
  title: string;
  body: string;
  image: string | null;
  winnerName: string;
  /** Pase de fotos: fotos grandes de la carpeta elegida. */
  photos: string[];
};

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
};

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
  awards: Record<string, { winnerName: string; image: string | null }>;
  /** Reacciones nuevas; las tuyas ya las has visto al lanzarlas. */
  reactions: { id: number; emoji: string; mine: boolean }[];
  lastReaction: number;
  /** Votación en directo en curso. */
  liveVote: {
    categoryId: string;
    voters: number;
    total: number;
    mine: string | null;
  } | null;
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
};

export type AlbumPerson = { id: string; displayName: string };

export type AlbumFolder = { id: string; name: string; createdBy: string | null };

/** Carpetas del álbum: largo máximo del nombre y cuántas puede haber. */
export const FOLDER_NAME_MAX = 40;
export const MAX_FOLDERS = 60;

export type AlbumQuota = {
  /** Bytes ocupados por las fotos grandes. */
  usedBytes: number;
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

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function imageUrl(id: string) {
  return `/api/images/${id}`;
}
