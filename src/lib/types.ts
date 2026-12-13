// Tipos que viajan del servidor a los componentes de cliente.

export const MAX_USERS = 17;

/** Tope de fotos del álbum (cabe en el 1 GB gratis de Vercel Blob). */
export const MAX_PHOTOS = 3000;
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
};

export type CategoryCardView = {
  id: string;
  title: string;
  description: string;
  thumbnailId: string | null;
  nominees: NomineeView[];
  votedNomineeId: string | null;
};

// Presentación: las imágenes ya llegan como URL (reales o de ejemplo).
export type ShowNominee = {
  id: string;
  name: string;
  achievement: string;
  image: string | null;
  votes: number;
};

export type ShowCategory = {
  id: string;
  title: string;
  description: string;
  image: string | null;
  totalVotes: number;
  /** En el orden en que los creó el admin (no por votos). */
  nominees: ShowNominee[];
};

export type ShowData = {
  eventName: string;
  voterCount: number;
  categories: ShowCategory[];
  /** Miniaturas del álbum para el muro de fotos de la gala. */
  photos: string[];
};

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
  /** Fotos que se pueden subir ahora (lo que queda del total o del mes). */
  left: number;
  /** Fotos en el álbum. */
  count: number;
  /** Si el tope que manda es el mensual, cuándo se libera la siguiente. */
  monthlyUntil: string | null;
};

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function imageUrl(id: string) {
  return `/api/images/${id}`;
}
