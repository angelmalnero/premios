import "server-only";
import { eq, sql } from "drizzle-orm";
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
      and not exists (select 1 from cards k where k.image_id = i.id)
      and not exists (select 1 from gala_characters c where strpos(c.look::text, i.id::text) > 0)
      and not exists (
        select 1 from settings s,
          jsonb_array_elements(coalesce(s.credits -> 'blocks', '[]'::jsonb)) b,
          jsonb_array_elements(coalesce(b -> 'logos', '[]'::jsonb)) l
        where l ->> 'imageId' = i.id::text
      )
  `);
}

export type GalaKey = { type: "category" | "slide"; id: string };

/** El orden entero de la gala, de la primera a la última. */
export async function readGalaOrder(tx: Tx | Database): Promise<GalaKey[]> {
  const { categories, galaSlides } = schema;
  const [cats, extra] = await Promise.all([
    tx
      .select({
        id: categories.id,
        pos: sql<number>`coalesce(${categories.galaPosition}, ${categories.position})`.mapWith(Number),
        createdAt: categories.createdAt,
      })
      .from(categories),
    tx.select({ id: galaSlides.id, pos: galaSlides.galaPosition, createdAt: galaSlides.createdAt }).from(galaSlides),
  ]);
  return [
    ...cats.map((c) => ({ type: "category" as const, ...c })),
    ...extra.map((x) => ({ type: "slide" as const, ...x })),
  ]
    .sort((a, b) => a.pos - b.pos || a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ type, id }) => ({ type, id }));
}

/** Guarda el orden: cada elemento, en su puesto. */
export async function writeGalaOrder(tx: Tx | Database, list: GalaKey[]) {
  const { categories, galaSlides } = schema;
  for (const [position, x] of list.entries()) {
    if (x.type === "category") {
      await tx.update(categories).set({ galaPosition: position }).where(eq(categories.id, x.id));
    } else {
      await tx.update(galaSlides).set({ galaPosition: position }).where(eq(galaSlides.id, x.id));
    }
  }
}

/** Pone un elemento en el puesto `index` (0 = el primero) y corre el resto. */
export async function placeGalaItem(tx: Tx | Database, item: GalaKey, index: number) {
  const list = (await readGalaOrder(tx)).filter((x) => !(x.type === item.type && x.id === item.id));
  list.splice(Math.max(0, Math.min(index, list.length)), 0, item);
  await writeGalaOrder(tx, list);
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
