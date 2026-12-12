import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { getAdminOverview, getSettings, isVotingClosed } from "@/lib/data";
import { plural } from "@/lib/format";
import { imageUrl, MAX_USERS } from "@/lib/types";
import {
  CategoryRowActions,
  InviteCodePanel,
  PeoplePanel,
  PresentationPanel,
  SettingsPanel,
} from "./panels";

export const metadata: Metadata = { title: "Creación · Premios" };

export default async function CreationPage() {
  await requireAdmin();
  const [{ categories, people }, settings] = await Promise.all([
    getAdminOverview(),
    getSettings(),
  ]);
  const voters = people.length;

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-20 sm:px-6">
      <section className="max-w-[760px] py-10 sm:py-14">
        <h1 className="font-condensed text-[clamp(44px,7vw,70px)] leading-[0.98] font-bold tracking-[-1.2px]">
          Creación
        </h1>
        <p className="mt-4 max-w-[58ch] text-[18px] leading-snug">
          Prepara las categorías, decide cuándo se cierra la votación y
          desbloquea la presentación cuando empiece la gala.
        </p>
      </section>

      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-labelledby="categorias">
          <div className="flex items-center justify-between gap-4">
            <h2 id="categorias" className="text-heading-xl">
              Categorías
            </h2>
            <Link href="/creacion/categorias/nueva" className="btn btn-primary">
              <Plus size={18} strokeWidth={2.5} aria-hidden />
              Nueva categoría
            </Link>
          </div>

          {categories.length === 0 ? (
            <div className="mt-6 rounded-lg bg-surface-card px-6 py-14 text-center">
              <h3 className="text-heading-lg">Crea la primera categoría</h3>
              <p className="mx-auto mt-2 max-w-[46ch] text-mute">
                Ponle título, una foto de portada y añade a todos los
                nominados con su foto y lo que hicieron.
              </p>
            </div>
          ) : (
            <ol className="mt-6 divide-y divide-hairline-soft rounded-lg bg-surface-card px-4 sm:px-5">
              {categories.map((c, i) => (
                <li key={c.id} className="flex items-center gap-4 py-4">
                  {c.thumbnailId ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imageUrl(c.thumbnailId)}
                      alt=""
                      className="size-16 shrink-0 rounded-sm object-cover"
                    />
                  ) : (
                    <span className="size-16 shrink-0 rounded-sm bg-secondary-bg" />
                  )}
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/creacion/categorias/${c.id}`}
                      className="block truncate text-heading-md hover:underline"
                    >
                      {c.title}
                    </Link>
                    <p className="mt-0.5 text-body-sm text-mute">
                      {plural(c.nomineeCount, "nominado", "nominados")}. Han
                      votado {c.voteCount} de {voters}.
                    </p>
                    <div className="mt-2 h-1.5 max-w-[240px] overflow-hidden rounded-full bg-hairline">
                      <div
                        className="h-full origin-left rounded-full bg-ink"
                        style={{
                          transform: `scaleX(${voters ? c.voteCount / voters : 0})`,
                        }}
                      />
                    </div>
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

        <aside className="space-y-4">
          <PresentationPanel
            unlocked={settings.presentationUnlocked}
            votingClosed={isVotingClosed(settings)}
          />
          <SettingsPanel
            eventName={settings.eventName}
            closesAt={settings.closesAt?.toISOString() ?? null}
          />
          <InviteCodePanel
            code={settings.inviteCode}
            seatsLeft={Math.max(0, MAX_USERS - voters)}
          />
          <PeoplePanel people={people} categoryCount={categories.length} />
        </aside>
      </div>
    </div>
  );
}
