// Tipos que viajan del servidor a los componentes de cliente.

export const MAX_USERS = 17;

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
};

export type ActionResult<T = object> =
  | ({ ok: true } & T)
  | { ok: false; error: string };

export function imageUrl(id: string) {
  return `/api/images/${id}`;
}
