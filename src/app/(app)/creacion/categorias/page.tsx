import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getAdminOverview, getPendingProposals, getSettings } from "@/lib/data";
import { imageUrl } from "@/lib/types";
import { ProposalsPanel } from "../panels";
import { CategoryList } from "./category-list";
import { SectionHead } from "../tabs";

export const metadata: Metadata = { title: "Categorías · Creación" };

export default async function CategoriesPage() {
  await requireAdmin();
  const [{ categories, people }, settings, proposals] = await Promise.all([
    getAdminOverview(),
    getSettings(),
    getPendingProposals(),
  ]);
  const voters = people.length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 md:px-[72px]">
      <SectionHead
        title="Categorías"
        intro="Los premios que se votan. En la votación salen por grupos (principales, otros y menores) y, dentro de cada grupo, en este orden. El orden de la gala se decide aparte, en Gala."
        action={
          <Link href="/creacion/categorias/nueva" className="btn btn-primary">
            <Plus size={18} strokeWidth={2.5} aria-hidden />
            Nueva categoría
          </Link>
        }
      />

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <section aria-label="Lista de categorías" className="lg:order-1">
          {categories.length === 0 ? (
            <div className="panel px-6 py-14 text-center">
              <h2 className="text-[24px] font-extrabold uppercase">Crea la primera categoría</h2>
              <p className="mx-auto mt-3 max-w-[46ch] text-fg-mute">
                Ponle título, una foto de portada y añade a los nominados con su foto y lo que hicieron.
              </p>
              <Link href="/creacion/categorias/nueva" className="btn btn-primary mt-6">
                <Plus size={18} strokeWidth={2.5} aria-hidden />
                Nueva categoría
              </Link>
            </div>
          ) : (
            <>
              <p className="mb-3 text-[15px] text-fg-mute">
                Arrastra desde el asa para cambiar el orden de la votación.
              </p>
              <CategoryList
                voters={voters}
                rows={categories.map((c) => ({
                  id: c.id,
                  title: c.title,
                  thumb: c.thumbnailId ? imageUrl(c.thumbnailId) : null,
                  nomineeCount: c.nomineeCount,
                  voteCount: c.voteCount,
                  liveVote: c.liveVote,
                  hideVotes: c.hideVotes,
                  revealStyle: c.revealStyle,
                  tier: c.tier,
                }))}
              />
            </>
          )}
        </section>

        {/* Con propuestas por revisar, en el móvil salen arriba del todo. */}
        <aside className={`lg:order-2 ${proposals.length ? "order-first" : ""}`}>
          <ProposalsPanel open={settings.proposalsOpen} pending={proposals} />
        </aside>
      </div>
    </div>
  );
}
