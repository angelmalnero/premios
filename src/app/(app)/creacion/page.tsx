import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AwardImage } from "@/components/award-image";
import { Countdown } from "@/components/countdown";
import { Counter, SubBand } from "@/components/sub-band";
import { requireAdmin } from "@/lib/auth";
import {
  galaMode,
  getAdminOverview,
  getPendingProposals,
  getSettings,
  isVotingClosed,
} from "@/lib/data";
import { plural } from "@/lib/format";
import { imageUrl, MAX_USERS } from "@/lib/types";
import {
  CategoryRowActions,
  EditionPanel,
  GalaPanel,
  InviteCodePanel,
  PeoplePanel,
  ProposalsPanel,
  SettingsPanel,
} from "./panels";

export const metadata: Metadata = { title: "Creación · Premios" };

export default async function CreationPage() {
  await requireAdmin();
  const [{ categories, people, votableCount }, settings, proposals] = await Promise.all([
    getAdminOverview(),
    getSettings(),
    getPendingProposals(),
  ]);
  const voters = people.length;

  return (
    <>
      <SubBand
        left={
          <Countdown
            opensAt={settings.opensAt?.toISOString() ?? null}
            closesAt={settings.closesAt?.toISOString() ?? null}
          />
        }
        right={<Counter label="Personas" done={voters} total={MAX_USERS} />}
      />

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-[72px]">
        <section className="max-w-[900px] pt-12 pb-10 md:pt-20 md:pb-14">
          <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">
            Creación
          </h1>
          <p className="mt-5 text-[18px] leading-snug text-fg md:text-[20px]">
            Prepara las categorías, decide cuándo se cierra la votación y
            lleva la gala en directo desde el mando.
          </p>
        </section>

        <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-12">
          <section aria-labelledby="categorias">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <h2 id="categorias" className="text-[32px] leading-none font-extrabold uppercase">
                Categorías
              </h2>
              <Link href="/creacion/categorias/nueva" className="btn btn-primary">
                <Plus size={18} strokeWidth={2.5} aria-hidden />
                Nueva categoría
              </Link>
            </div>

            {categories.length === 0 ? (
              <div className="panel mt-6 px-6 py-14 text-center">
                <h3 className="text-[24px] font-extrabold uppercase">
                  Crea la primera categoría
                </h3>
                <p className="mx-auto mt-3 max-w-[46ch] text-fg-mute">
                  Ponle título, una foto de portada y añade a todos los
                  nominados con su foto y lo que hicieron.
                </p>
              </div>
            ) : (
              <ol className="panel mt-6 divide-y divide-slate px-4 sm:px-6">
                {categories.map((c, i) => (
                  <li key={c.id} className="flex items-center gap-4 py-5">
                    <span className="award-media relative block size-16 shrink-0 overflow-hidden rounded-sm sm:size-20">
                      <AwardImage
                        src={c.thumbnailId ? imageUrl(c.thumbnailId) : null}
                        name={c.title}
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/creacion/categorias/${c.id}`}
                        className="block truncate text-[20px] leading-tight font-extrabold text-fg uppercase hover:text-primary"
                      >
                        {c.title}
                      </Link>
                      <p className="mt-1 text-[15px] text-fg-mute">
                        {plural(c.nomineeCount, "nominado", "nominados")}.{" "}
                        {c.liveVote
                          ? "Se vota en directo en la gala."
                          : `Han votado ${c.voteCount} de ${voters}.`}
                      </p>
                      {(c.liveVote || c.hideVotes || c.revealStyle !== "eliminate") && (
                        <p className="mt-1.5 flex flex-wrap gap-1.5">
                          {c.liveVote && <span className="chip bg-primary text-on-primary">En directo</span>}
                          {c.hideVotes && <span className="chip bg-surface-deep text-fg">Votos ocultos</span>}
                          {c.revealStyle === "direct" && (
                            <span className="chip bg-surface-deep text-fg">Ganador directo</span>
                          )}
                          {c.revealStyle === "podium" && (
                            <span className="chip bg-surface-deep text-fg">Podio</span>
                          )}
                        </p>
                      )}
                      <div className="mt-2.5 h-1.5 max-w-[260px] overflow-hidden rounded-full bg-slate">
                        <div
                          className="h-full origin-left rounded-full bg-primary"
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

          <aside className="space-y-5">
            <GalaPanel
              mode={galaMode(settings)}
              votingClosed={isVotingClosed(settings)}
              startsAt={settings.galaStartsAt?.toISOString() ?? null}
            />
            <ProposalsPanel open={settings.proposalsOpen} pending={proposals} />
            <SettingsPanel
              eventName={settings.eventName}
              opensAt={settings.opensAt?.toISOString() ?? null}
              closesAt={settings.closesAt?.toISOString() ?? null}
            />
            <InviteCodePanel
              code={settings.inviteCode}
              seatsLeft={Math.max(0, MAX_USERS - voters)}
            />
            <PeoplePanel people={people} categoryCount={votableCount} />
            <EditionPanel eventName={settings.eventName} />
          </aside>
        </div>
      </div>
    </>
  );
}
