import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AwardImage } from "@/components/award-image";
import { BrandMark } from "@/components/brand-mark";
import { BigCountdown, Countdown, type Phase } from "@/components/countdown";
import { SubBand, VoteCounter } from "@/components/sub-band";
import { requireUser } from "@/lib/auth";
import {
  getSettings,
  getVotingOverview,
  isVotingClosed,
  isVotingNotOpen,
} from "@/lib/data";
import { formatDateTime, plural } from "@/lib/format";
import { AWARD_TIERS, TIER_INFO } from "@/lib/tiers";
import { type CategoryCardView, imageUrl } from "@/lib/types";

export const metadata: Metadata = { title: "Votar · Premios" };

export default async function VotePage() {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const [all, settings] = await Promise.all([
    getVotingOverview(user.id, { includeLive: isAdmin }),
    getSettings(),
  ]);
  // Las de directo solo las ve el admin (con su aviso); no cuentan como votos.
  const cats = all.filter((c) => !c.liveVote);
  const galaStarted = settings.galaLive || settings.presentationUnlocked;
  const guessed = cats.filter((c) => c.predictedNomineeId).length;
  const closed = isVotingClosed(settings);
  const notOpen = !closed && isVotingNotOpen(settings);
  const phase: Phase = closed ? "closed" : notOpen ? "before" : "open";
  const opensAt = settings.opensAt?.toISOString() ?? null;
  const closesAt = settings.closesAt?.toISOString() ?? null;
  const voted = cats.filter((c) => c.votedNomineeId).length;
  // Grupos de premios (ya llegan ordenados: principales, otros y menores).
  const groups = AWARD_TIERS.map((tier) => ({
    tier,
    items: all.filter((c) => (AWARD_TIERS.includes(c.tier as never) ? c.tier : "other") === tier),
  })).filter((g) => g.items.length > 0);
  const deadline = settings.closesAt
    ? `hasta el ${formatDateTime(settings.closesAt)}`
    : "hasta que se cierre la votación";

  let title: string;
  let intro: string;
  if (isAdmin) {
    title = "Así lo ven los votantes";
    intro =
      "Tú no votas en esta edición. Para crear o cambiar categorías, ve a Creación.";
  } else if (notOpen && settings.opensAt) {
    title = "La votación abre pronto";
    intro = `Ya puedes ver las categorías y sus nominados. Podrás votar a partir del ${formatDateTime(settings.opensAt)}.`;
  } else if (closed && galaStarted) {
    title = settings.galaLive ? "¡La gala está en directo!" : "Ya hay ganadores";
    intro = settings.galaLive
      ? "La votación se ha cerrado. Entra en la gala y síguela desde el móvil."
      : "La votación se ha cerrado y la gala ya se puede ver entera.";
  } else if (closed) {
    title = "Votación cerrada";
    intro = `Votaste en ${voted} de ${plural(cats.length, "categoría", "categorías")}. Los ganadores se descubren en la gala.`;
  } else if (cats.length > 0 && voted === cats.length) {
    title = "Ya has votado en todo";
    intro = `Puedes cambiar cualquier voto ${deadline}. Los ganadores se descubren en la gala.`;
  } else {
    title = "Elige a tus favoritos";
    intro = `Entra en cada categoría y vota a un nominado. Puedes cambiar tu voto ${deadline}.`;
  }
  if (!isAdmin && !closed && !notOpen && voted > 0) {
    intro += ` Y juega a la porra: adivina quién gana. Llevas ${guessed} de ${cats.length}.`;
  }

  return (
    <>
      <SubBand
        left={
          isAdmin ? (
            <span>Vista de votante</span>
          ) : (
            <Countdown opensAt={opensAt} closesAt={closesAt} />
          )
        }
        right={
          isAdmin ? (
            <span>{plural(cats.length, "categoría", "categorías")}</span>
          ) : (
            <VoteCounter done={voted} total={cats.length} />
          )
        }
      />

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-[72px]">
        <section className="flex flex-wrap items-end justify-between gap-x-16 gap-y-10 pt-12 pb-10 md:pt-20 md:pb-14">
          <div className="max-w-[760px]">
            <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">
              {title}
            </h1>
            <p className="mt-5 text-[18px] leading-snug text-fg md:text-[20px]">
              {intro}
            </p>
            {galaStarted && (
              <Link href={settings.galaLive ? "/presentacion" : "/ganadores"} className="btn btn-primary btn-lg mt-7">
                {settings.galaLive ? "Seguir la gala en directo" : "Ver los ganadores"}
              </Link>
            )}
          </div>
          <BigCountdown
            opensAt={opensAt}
            closesAt={closesAt}
            opensLabel={settings.opensAt ? formatDateTime(settings.opensAt) : null}
            closesLabel={settings.closesAt ? formatDateTime(settings.closesAt) : null}
            serverPhase={phase}
          />
        </section>
      </div>

      <div className="tagline-band" aria-hidden>
        <p className="mx-auto flex max-w-[1440px] items-center justify-center gap-6 px-4 py-5 text-center text-[13px] font-medium tracking-[0.3em] text-fg uppercase sm:text-[16px] md:py-7 md:text-[20px]">
          <span>Un voto por categoría</span>
          <BrandMark size={28} tone="primary" />
          <span className="hidden sm:inline">Ganadores en la gala</span>
        </p>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 pt-14 sm:px-6 md:px-[72px] md:pt-20">
        {cats.length === 0 && all.length === 0 ? (
          <div className="panel px-6 py-16 text-center">
            <h2 className="text-[24px] font-extrabold uppercase">
              Todavía no hay categorías
            </h2>
            <p className="mx-auto mt-3 max-w-[44ch] text-fg-mute">
              {isAdmin
                ? "Crea la primera en Creación y aparecerá aquí."
                : "Cuando se publique la primera, aparecerá aquí."}
            </p>
            {isAdmin && (
              <Link href="/creacion/categorias/nueva" className="btn btn-primary mt-7">
                Crear categoría
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-16 md:space-y-24">
            {groups.map((group, g) => (
              <section key={group.tier} aria-labelledby={groups.length > 1 ? `grupo-${group.tier}` : undefined}>
                {groups.length > 1 && (
                  <header className="mb-8 flex items-end justify-between gap-4 border-b border-slate pb-4 md:mb-10">
                    <h2
                      id={`grupo-${group.tier}`}
                      className={
                        group.tier === "main"
                          ? "title-serif text-[clamp(32px,5vw,52px)] leading-none text-primary"
                          : "text-[24px] leading-none font-extrabold uppercase md:text-[32px]"
                      }
                    >
                      {TIER_INFO[group.tier].plural}
                    </h2>
                    {!isAdmin && (
                      <p className="shrink-0 font-serif text-[20px] text-fg-mute tabular md:text-[24px]">
                        {group.items.filter((c) => c.votedNomineeId).length}/
                        {group.items.filter((c) => !c.liveVote).length}
                      </p>
                    )}
                  </header>
                )}
                <ul
                  className={
                    group.tier === "main" && groups.length > 1
                      ? "grid grid-cols-2 gap-x-3 gap-y-10 sm:gap-x-6 lg:grid-cols-3 lg:gap-x-10 lg:gap-y-14"
                      : group.tier === "minor" && groups.length > 1
                        ? "grid grid-cols-3 gap-x-3 gap-y-8 sm:grid-cols-4 sm:gap-x-5 lg:grid-cols-6 lg:gap-x-6"
                        : "grid grid-cols-2 gap-x-3 gap-y-10 sm:grid-cols-3 sm:gap-x-6 lg:grid-cols-4 lg:gap-x-10 lg:gap-y-14"
                  }
                >
                  {group.items.map((c, i) => (
                    <CategoryCard
                      key={c.id}
                      category={c}
                      closed={closed && !c.liveVote}
                      notOpen={notOpen && !isAdmin}
                      eager={g === 0 && i < 4}
                      size={groups.length > 1 && group.tier === "minor" ? "small" : "normal"}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function CategoryCard({
  category: c,
  closed,
  notOpen,
  eager,
  size = "normal",
}: {
  category: CategoryCardView & { liveVote: boolean };
  closed: boolean;
  notOpen: boolean;
  eager: boolean;
  size?: "normal" | "small";
}) {
  const votedFor = c.nominees.find((n) => n.id === c.votedNomineeId);
  const state = votedFor ? "picked" : closed ? "closed" : "idle";
  const label = c.liveVote
    ? `${c.title}, se vota en directo en la gala`
    : votedFor
    ? `${c.title}, ya votado`
    : closed
      ? `${c.title}, votación cerrada`
      : notOpen
        ? `Ver los nominados de ${c.title}`
        : `Votar en ${c.title}`;

  return (
    <li className="award-card" data-state={state} data-size={size === "small" ? "small" : undefined}>
      <Link href={`/votar/${c.id}`} className="award-frame" aria-label={label}>
        <span className="award-media block">
          <AwardImage
            src={c.thumbnailId ? imageUrl(c.thumbnailId) : null}
            name={c.title}
            eager={eager}
          />
        </span>
        <span className="award-bar">
          {c.liveVote ? (
            "En directo"
          ) : votedFor ? (
            <>
              <Check size={18} strokeWidth={3} aria-hidden />
              Votado
            </>
          ) : closed ? (
            "Votación cerrada"
          ) : notOpen ? (
            "Ver nominados"
          ) : (
            "Votar"
          )}
        </span>
      </Link>
      <h2 className="award-title">{c.title}</h2>
      <p className="award-sub">
        {c.liveVote
          ? "Solo lo ves tú: se vota en la gala"
          : votedFor
            ? `Tu voto: ${votedFor.name}`
            : plural(c.nominees.length, "nominado", "nominados")}
      </p>
    </li>
  );
}
