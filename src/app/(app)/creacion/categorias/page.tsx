import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AwardImage } from "@/components/award-image";
import { requireAdmin } from "@/lib/auth";
import { getAdminOverview, getPendingProposals, getSettings } from "@/lib/data";
import { plural } from "@/lib/format";
import { imageUrl } from "@/lib/types";
import { CategoryRowActions, ProposalsPanel } from "../panels";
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
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-[72px]">
      <SectionHead
        title="Categorías"
        intro="Los premios que se votan, en el orden en que salen en la zona de votación. El orden de la gala se decide aparte, en Gala."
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
            <ol className="panel divide-y divide-slate px-4 sm:px-6">
              {categories.map((c, i) => (
                <li key={c.id} className="flex items-center gap-4 py-5">
                  <span className="award-media relative block size-16 shrink-0 overflow-hidden rounded-sm sm:size-20">
                    <AwardImage src={c.thumbnailId ? imageUrl(c.thumbnailId) : null} name={c.title} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/creacion/categorias/${c.id}`}
                      className="block truncate text-[20px] leading-tight font-extrabold text-fg uppercase hover:text-primary"
                    >
                      {c.title}
                    </Link>
                    <p className="mt-1 text-[15px] text-fg-mute">
                      {c.nomineeCount === 0 ? (
                        <span className="font-bold text-error">Sin nominados: no sale en la votación.</span>
                      ) : (
                        <>
                          {plural(c.nomineeCount, "nominado", "nominados")}.{" "}
                          {c.liveVote ? "Se vota en directo en la gala." : `Han votado ${c.voteCount} de ${voters}.`}
                        </>
                      )}
                    </p>
                    {(c.liveVote || c.hideVotes || c.revealStyle !== "eliminate") && (
                      <p className="mt-1.5 flex flex-wrap gap-1.5">
                        {c.liveVote && <span className="chip bg-primary text-on-primary">En directo</span>}
                        {c.hideVotes && <span className="chip bg-surface-deep text-fg">Votos ocultos</span>}
                        {c.revealStyle === "direct" && <span className="chip bg-surface-deep text-fg">Ganador directo</span>}
                        {c.revealStyle === "podium" && <span className="chip bg-surface-deep text-fg">Podio</span>}
                      </p>
                    )}
                    {!c.liveVote && c.nomineeCount > 0 && (
                      <div className="mt-2.5 h-1.5 max-w-[260px] overflow-hidden rounded-full bg-slate">
                        <div
                          className="h-full origin-left rounded-full bg-primary"
                          style={{ transform: `scaleX(${voters ? c.voteCount / voters : 0})` }}
                        />
                      </div>
                    )}
                  </div>
                  <CategoryRowActions
                    id={c.id}
                    title={c.title}
                    isFirst={i === 0}
                    isLast={i === categories.length - 1}
                    hasVotes={c.voteCount > 0}
                  />
                </li>
              ))}
            </ol>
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
