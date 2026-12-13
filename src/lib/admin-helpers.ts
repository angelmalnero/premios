import "server-only";
import { sql } from "drizzle-orm";
import { type Database, schema } from "./db";

// Ayudas para las acciones del admin. Viven aquí y no en un archivo
// "use server" para que no se puedan llamar desde el navegador.

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Borra las imágenes indicadas (y subidas abandonadas de hace más de un día) si nadie las usa. */
export async function deleteUnusedImages(tx: Tx | Database, candidates: string[]) {
  const explicit = candidates.length
    ? sql`i.id in (${sql.join(
        candidates.map((id) => sql`${id}::uuid`),
        sql`, `,
      )})`
    : sql`false`;

  await tx.execute(sql`
    delete from images i
    where (${explicit} or i.created_at < now() - interval '1 day')
      and not exists (select 1 from categories c where c.thumbnail_id = i.id)
      and not exists (select 1 from nominees n where n.image_id = i.id)
      and not exists (
        select 1 from photos p where p.image_id = i.id or p.thumb_id = i.id
      )
      and not exists (select 1 from gala_slides g where g.image_id = i.id or i.id = any(g.image_ids))
      and not exists (select 1 from gala_designs d where i.id = any(d.image_ids))
      and not exists (select 1 from editions e where i.id = any(e.image_ids))
      and not exists (
        select 1 from settings s,
          jsonb_array_elements(coalesce(s.credits -> 'blocks', '[]'::jsonb)) b,
          jsonb_array_elements(coalesce(b -> 'logos', '[]'::jsonb)) l
        where l ->> 'imageId' = i.id::text
      )
  `);
}

/** Siguiente posición libre en el orden de la gala (categorías y diapositivas). */
export async function nextGalaPosition(tx: Tx | Database) {
  const { categories, galaSlides } = schema;
  const [[a], [b]] = await Promise.all([
    tx
      .select({
        max: sql<number>`coalesce(max(coalesce(${categories.galaPosition}, ${categories.position})), -1)`.mapWith(Number),
      })
      .from(categories),
    tx
      .select({ max: sql<number>`coalesce(max(${galaSlides.galaPosition}), -1)`.mapWith(Number) })
      .from(galaSlides),
  ]);
  return Math.max(a?.max ?? -1, b?.max ?? -1) + 1;
}
