// Título de anime: letra gruesa, inclinada, con contorno, filo, volumen y un
// frente metálico. Outfit es variable y sus letras son piezas superpuestas: un
// trazo sobre letras transparentes enseña cada pieza. Por eso cada palabra son
// varias copias apiladas y la de delante no lleva trazo.
//
// Para animarlo, mueve SIEMPRE un contenedor de fuera: si se le pone aquí un
// transform, se pierde la inclinación.

/** Ancho medio de una mayúscula con su contorno, en em: para `bigText`. */
export const EPIC_WIDE = 0.82;

/** De atrás a delante. El resplandor va aparte para no usar filtros. */
const LAYERS = ["glow", "outline", "edge", "depth", "front"] as const;

export function EpicTitle({ text, tone = "gold" }: { text: string; tone?: "gold" | "blue" }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className="epic-title" data-tone={tone}>
      <span className="sr-only">{text}</span>
      {words.map((word, i) => (
        <span key={i} aria-hidden>
          {/* El espacio de verdad deja que el título salte de línea entre palabras. */}
          {i > 0 && " "}
          <span className="epic-word">
            {LAYERS.map((layer) => (
              <span key={layer} className={`epic-layer epic-${layer}`}>
                {word}
              </span>
            ))}
          </span>
        </span>
      ))}
    </span>
  );
}
