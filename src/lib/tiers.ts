/** Grupos de premios: los principales salen arriba en la votación. */
export const AWARD_TIERS = ["main", "other", "minor"] as const;
export type AwardTier = (typeof AWARD_TIERS)[number];

export const TIER_INFO: Record<AwardTier, { name: string; plural: string; hint: string }> = {
  main: {
    name: "Premio principal",
    plural: "Premios principales",
    hint: "Los gordos de la noche. Salen los primeros, en grande.",
  },
  other: {
    name: "Otro premio",
    plural: "Otros premios",
    hint: "El grupo de siempre. Es el que se pone si no eliges nada.",
  },
  minor: {
    name: "Premio menor",
    plural: "Premios menores",
    hint: "Los de broma o de relleno. Salen los últimos.",
  },
};

export function tierRank(tier: string | undefined) {
  const i = AWARD_TIERS.indexOf(tier as AwardTier);
  return i < 0 ? 1 : i;
}

/** Ordena por grupo sin romper el orden de dentro de cada grupo. */
export function byTier<T extends { tier?: string }>(list: T[]): T[] {
  return list
    .map((item, i) => ({ item, i }))
    .sort((a, b) => tierRank(a.item.tier) - tierRank(b.item.tier) || a.i - b.i)
    .map((x) => x.item);
}
