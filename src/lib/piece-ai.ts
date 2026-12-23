import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { MAX_SHAPES, PIECE_SPOTS, type PieceSpot, type PieceStroke } from "./characters";
import { getDb, schema } from "./db";

// Complementos dibujados con IA. Claude devuelve trazos sueltos (no código):
// se comprueban uno a uno y los pinta la web, así no puede colarse nada raro.

const paint = z.string().regex(/^(none|#[0-9a-f]{6})$/i);

export const strokesSchema = z
  .array(
    z.object({
      d: z.string().max(2000).regex(/^\s*[Mm][MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]*$/),
      fill: paint,
      stroke: paint,
      strokeWidth: z.number().min(0).max(20),
    }),
  )
  .min(1)
  .max(MAX_SHAPES);

/** Lo que se pide a la IA; los límites se comprueban después, al recibirlo. */
const answerSchema = z.object({
  name: z.string().describe("Nombre corto en español, de una a tres palabras"),
  spot: z.enum(Object.keys(PIECE_SPOTS) as [PieceSpot, ...PieceSpot[]]).describe("Dónde se lleva"),
  strokes: z.array(
    z.object({
      d: z.string().describe("Atributo d de un path SVG, en coordenadas de 0 a 100"),
      fill: z.string().describe("#rrggbb o none"),
      stroke: z.string().describe("#rrggbb o none"),
      strokeWidth: z.number(),
    }),
  ),
});

const SYSTEM = `Dibujas complementos para muñecos de una gala de premios entre amigos: sombreros, gafas, objetos para la mano, mascotas, joyas, lo que pidan.

El dibujo es una lista de paths SVG sobre un lienzo de 100 × 100, pintados en orden (el primero queda detrás). Llena el lienzo: el objeto ocupa casi todo el cuadrado y queda centrado.

Estilo de los muñecos: ilustración plana y simpática, formas redondeadas y grandes, colores vivos, un contorno algo más oscuro que el relleno, una sombra y un brillo sencillos. Se ve sobre fondo oscuro y a veces muy pequeño, así que la silueta tiene que reconocerse de un vistazo. Usa entre 6 y 35 paths.

Si llega una foto, inspírate en el objeto que se ve en ella: su forma, colores y detalles característicos. La idea escrita manda sobre la foto. Dibuja solo el complemento, sin muñeco ni fondo.

spot: hat (en la cabeza), face (tapa ojos o cara), neck, chest, hand (lo sujeta), shoulder, back (detrás, como alas), side (al lado, en el suelo).`;

const MEDIA = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;

export const aiReady = () => Boolean(process.env.ANTHROPIC_API_KEY);

export async function drawPiece(
  idea: string,
  imageId: string | null,
): Promise<{ name: string; spot: PieceSpot; strokes: PieceStroke[] }> {
  if (!aiReady()) throw new Error("Falta activar la IA: hay que poner la clave ANTHROPIC_API_KEY en Vercel.");

  const content: Anthropic.Beta.BetaContentBlockParam[] = [];
  if (imageId) {
    const db = await getDb();
    const [photo] = await db.select().from(schema.images).where(eq(schema.images.id, imageId)).limit(1);
    if (!photo) throw new Error("Esa foto ya no existe. Súbela otra vez.");
    const media = MEDIA.find((m) => m === photo.mime);
    if (!media) throw new Error("Ese formato de foto no vale para la IA. Usa JPG, PNG o WebP.");
    content.push({
      type: "image",
      source: { type: "base64", media_type: media, data: Buffer.from(photo.data).toString("base64") },
    });
  }
  content.push({ type: "text", text: idea ? `Dibuja: ${idea}` : "Dibuja el objeto principal de la foto como complemento." });

  const client = new Anthropic({ timeout: 140_000, maxRetries: 1 });
  let message: Anthropic.Beta.BetaMessage;
  try {
    message = await client.beta.messages
      .stream({
        model: "claude-opus-5-6",
        max_tokens: 32_000,
        system: SYSTEM,
        messages: [{ role: "user", content }],
        output_config: { effort: "medium", format: betaZodOutputFormat(answerSchema) },
        // Si el modelo rechaza algo por error, lo intenta otro en la misma llamada.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
      })
      .finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.AuthenticationError) throw new Error("La clave de la IA no es válida. Revísala en Vercel.");
    if (e instanceof Anthropic.RateLimitError) throw new Error("Demasiadas peticiones seguidas. Espera un minuto.");
    if (e instanceof Anthropic.APIConnectionError) throw new Error("La IA no responde. Prueba otra vez.");
    if (e instanceof Anthropic.APIError) {
      console.error("IA de complementos:", e.status, e.message);
      throw new Error("La IA ha dado un error. Mira que la cuenta tenga saldo y prueba otra vez.");
    }
    console.error("IA de complementos:", e);
    throw new Error("El dibujo no ha salido bien. Prueba otra vez.");
  }
  if (message.stop_reason === "refusal") throw new Error("La IA no ha querido dibujar eso. Prueba con otra idea.");
  if (message.stop_reason !== "end_turn") throw new Error("El dibujo no ha salido bien. Prueba otra vez.");

  const text = message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  let answer: z.infer<typeof answerSchema>;
  try {
    answer = answerSchema.parse(JSON.parse(text));
  } catch {
    throw new Error("El dibujo no ha salido bien. Prueba otra vez.");
  }
  // Si algún trazo viene mal, se quita ese y se queda el resto.
  const one = strokesSchema.element;
  const strokes = answer.strokes.flatMap((s) => {
    const ok = one.safeParse(s);
    return ok.success ? [ok.data] : [];
  });
  if (strokes.length === 0) throw new Error("El dibujo no ha salido bien. Prueba otra vez.");
  return { name: answer.name.trim().slice(0, 60) || "Complemento", spot: answer.spot, strokes: strokes.slice(0, MAX_SHAPES) };
}
