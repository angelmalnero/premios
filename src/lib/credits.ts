/** Créditos finales: lo que se puede editar a mano. */

export type CreditBlockKind = "lines" | "sponsors" | "joke";
export type CreditPlace = "start" | "middle" | "end" | "after";

/** Un bloque tuyo: una lista, patrocinadores o una coña a pantalla grande. */
export type CreditBlock = {
  id: string;
  kind: CreditBlockKind;
  /** Lo que va encima en pequeño («Catering», «Patrocinado por»…). Puede ir vacío. */
  role: string;
  lines: string[];
  place: CreditPlace;
  /** Patrocinadores: nombre y, si quieres, su foto o logo. */
  logos?: CreditLogo[];
};

export type CreditLogo = { name: string; imageId: string | null };

/** Bloques que se montan solos y se pueden quitar. */
export const AUTO_CREDITS = {
  people: "Con la participación de",
  winners: "Los ganadores",
  facts: "Las cifras de la noche",
  porra: "Pitoniso del año",
  bloopers: "Tomas falsas",
  photo: "Fotografía",
  host: "Organiza",
} as const;
export type AutoCredit = keyof typeof AUTO_CREDITS;

export type CreditsConfig = {
  blocks: CreditBlock[];
  hidden: AutoCredit[];
  thanks: string;
  thanksSub: string;
};

export const DEFAULT_CREDITS: CreditsConfig = {
  blocks: [],
  hidden: [],
  thanks: "Gracias",
  thanksSub: "por un año más.",
};

export const CREDIT_PLACES: Record<CreditPlace, string> = {
  start: "Al principio",
  middle: "Después de los ganadores",
  end: "Al final, antes del «Gracias»",
  after: "Escena post-créditos (después del «Gracias»)",
};

export const CREDIT_KINDS: Record<CreditBlockKind, { label: string; hint: string; role: string; example: string }> = {
  lines: {
    label: "Lista",
    hint: "Como en las películas. Escribe «Puesto: Nombre» y sale a dos columnas.",
    role: "Equipo técnico",
    example: "Catering: La abuela de Pepe\nSeguridad: El perro de Lucía\nPeluquería: Nadie, y se nota",
  },
  sponsors: {
    label: "Patrocinadores",
    hint: "Con su foto o logo; sin foto, el nombre sale como un logo de texto. Cuanto más falso, mejor.",
    role: "Patrocinado por",
    example: "Bar Manolo\nKebab El Sultán\nEl Wi-Fi del vecino",
  },
  joke: {
    label: "Frase a lo grande",
    hint: "Una o dos frases en letra enorme, como un aviso legal o una dedicatoria.",
    role: "",
    example: "Ningún Pepe resultó herido durante la grabación de esta gala.",
  },
};

/** Lo guardado, completado con los valores por defecto (por si falta algo). */
export function creditsOf(raw: Partial<CreditsConfig> | null | undefined): CreditsConfig {
  return { ...DEFAULT_CREDITS, ...(raw ?? {}) };
}
