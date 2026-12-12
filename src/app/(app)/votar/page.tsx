import { Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AvatarStack } from "@/components/avatar";
import { requireUser } from "@/lib/auth";
import { getSettings, getVotingOverview, isVotingClosed } from "@/lib/data";
import { formatDateTime, plural } from "@/lib/format";
import { type CategoryCardView, imageUrl } from "@/lib/types";

export const metadata: Metadata = { title: "Votar · Premios" };

export default async function VotePage() {
  const user = await requireUser();
  const [cats, settings] = await Promise.all([
    getVotingOverview(user.id),
    getSettings(),
  ]);

  const isAdmin = user.role === "admin";
  const closed = isVotingClosed(settings);
  const voted = cats.filter((c) => c.votedNomineeId).length;
  const deadline = settings.closesAt
    ? `hasta el ${formatDateTime(settings.closesAt)}`
    : "hasta que se cierre la votación";

  let title: string;
  let intro: string;
  if (isAdmin) {
    title = "Así lo ven los votantes";
    intro =
      "Tú no votas en esta edición. Para crear o cambiar categorías, ve a Creación.";
  } else if (closed) {
    title = "La votación está cerrada";
    intro = `Votaste en ${voted} de ${plural(cats.length, "categoría", "categorías")}. Los ganadores se descubren en la presentación.`;
  } else if (cats.length > 0 && voted === cats.length) {
    title = "Ya has votado en todo";
    intro = `Puedes cambiar cualquier voto ${deadline}. Los ganadores se descubren en la gala.`;
  } else {
    title = "Elige a tus favoritos";
    intro = `Entra en cada categoría y vota a un nominado. Puedes cambiar tu voto ${deadline}.`;
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6">
      <section className="max-w-[760px] py-10 sm:py-14">
        <h1 className="font-condensed text-[clamp(44px,7vw,70px)] leading-[0.98] font-bold tracking-[-1.2px]">
          {title}
        </h1>
        <p className="mt-4 max-w-[58ch] text-[18px] leading-snug">{intro}</p>

        {!isAdmin && cats.length > 0 && (
          <div className="mt-8 max-w-[420px]">
            <div className="flex justify-between text-[14px] font-semibold text-ink">
              <span>
                Has votado en {voted} de {cats.length}
              </span>
              {voted === cats.length && (
                <span className="text-success-deep">Completo</span>
              )}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-hairline-soft">
              <div
                className="h-full origin-left rounded-full bg-ink transition-transform duration-300 ease-(--ease-out)"
                style={{ transform: `scaleX(${voted / cats.length})` }}
              />
            </div>
          </div>
        )}
      </section>

      {cats.length === 0 ? (
        <div className="rounded-lg bg-surface-card px-6 py-16 text-center">
          <h2 className="text-heading-lg">Todavía no hay categorías</h2>
          <p className="mx-auto mt-2 max-w-[44ch] text-mute">
            {isAdmin
              ? "Crea la primera en Creación y aparecerá aquí."
              : "Cuando el admin publique la primera, aparecerá aquí."}
          </p>
          {isAdmin && (
            <Link
              href="/creacion/categorias/nueva"
              className="btn btn-primary mt-6"
            >
              Crear categoría
            </Link>
          )}
        </div>
      ) : (
        <ul className="columns-2 gap-2 sm:columns-3 sm:gap-4 lg:columns-4 2xl:columns-5">
          {cats.map((c) => (
            <CategoryCard key={c.id} category={c} />
          ))}
        </ul>
      )}
    </div>
  );
}

function CategoryCard({ category: c }: { category: CategoryCardView }) {
  const votedFor = c.nominees.find((n) => n.id === c.votedNomineeId);

  return (
    <li className="mb-2 break-inside-avoid sm:mb-4">
      <Link href={`/votar/${c.id}`} className="group block rounded-md">
        <div className="relative overflow-hidden rounded-md bg-surface-card">
          {c.thumbnailId ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl(c.thumbnailId)}
              alt=""
              loading="lazy"
              decoding="async"
              className="block h-auto w-full"
            />
          ) : (
            <div className="flex aspect-[4/5] items-end p-4">
              <span className="font-condensed text-[clamp(28px,4vw,44px)] leading-[0.9] font-extrabold tracking-[-0.02em] text-ink">
                {c.title}
              </span>
            </div>
          )}
          <span className="absolute inset-0 bg-ink/0 transition-colors duration-150 group-hover:bg-ink/10" />
          {votedFor && (
            <span className="chip absolute top-3 left-3 bg-success-pale text-success-deep">
              <Check size={14} strokeWidth={3} aria-hidden />
              Votado
            </span>
          )}
        </div>

        <div className="px-1 pt-2.5 pb-1">
          <h2 className="text-heading-md">{c.title}</h2>
          <p className="mt-1.5 flex items-center gap-2 text-body-sm text-mute">
            <AvatarStack people={c.nominees} />
            {plural(c.nominees.length, "nominado", "nominados")}
          </p>
          {votedFor && (
            <p className="mt-1 text-body-sm text-mute">
              Tu voto: <span className="font-semibold text-ink">{votedFor.name}</span>
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}
