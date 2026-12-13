import type { Metadata } from "next";
import Link from "next/link";
import { AwardImage } from "@/components/award-image";
import { requireUser } from "@/lib/auth";
import { galaMode, getKeepsake, getSettings } from "@/lib/data";
import { plural } from "@/lib/format";
import { ShareButton } from "./share-button";

export const metadata: Metadata = { title: "Recuerdo de la gala · Premios" };

/** La noche resumida para compartir al día siguiente. */
export default async function KeepsakePage() {
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const mode = galaMode(await getSettings());

  if (mode !== "open" && !isAdmin) {
    return (
      <div className="mx-auto max-w-[900px] px-4 pt-12 pb-10 sm:px-6 md:pt-20">
        <h1 className="title-serif text-[clamp(40px,7vw,75px)] leading-[1.05]">Recuerdo de la gala</h1>
        <p className="mt-5 text-[18px] text-fg md:text-[20px]">
          Cuando acabe la gala, aquí quedará la noche resumida: ganadores, frases, momentos y fotos.
        </p>
      </div>
    );
  }

  const k = await getKeepsake();
  const facts = [
    plural(k.voters, "persona votó", "personas votaron"),
    plural(k.votes, "voto", "votos"),
    k.reactions > 0 ? plural(k.reactions, "reacción en directo", "reacciones en directo") : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-[1100px] px-4 pb-16 sm:px-6 md:px-10">
      <header className="pt-12 pb-10 md:pt-20 md:pb-14">
        {isAdmin && mode !== "open" && (
          <p className="chip mb-5 bg-primary text-on-primary">Solo lo ves tú hasta que abras la gala a todos</p>
        )}
        <h1 className="title-serif text-[clamp(44px,8vw,96px)] leading-[1]">Así fue {k.eventName}</h1>
        <p className="mt-5 max-w-[50ch] text-[18px] text-fg md:text-[21px]">{facts.join(", ")}.</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ShareButton eventName={k.eventName} />
          <Link href="/ganadores" className="btn btn-outline">
            Imágenes de cada ganador
          </Link>
        </div>
      </header>

      {k.winners.length > 0 && (
        <section aria-labelledby="palmares">
          <h2 id="palmares" className="text-[28px] leading-none font-extrabold uppercase md:text-[32px]">
            Palmarés
          </h2>
          {k.porra && (
            <p className="mt-3 text-[18px] text-fg">
              Pitoniso del año: <b className="text-primary">{k.porra}</b>
            </p>
          )}
          {k.quiz && (
            <p className="mt-1 text-[18px] text-fg">
              Campeón del quiz: <b className="text-primary">{k.quiz.name}</b> ({k.quiz.points} puntos)
            </p>
          )}
          <ul className="mt-6 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            {k.winners.map((w) => (
              <li key={w.key} className="flex items-center gap-4">
                <div className="size-16 shrink-0 overflow-hidden rounded-md">
                  <AwardImage src={w.image} name={w.winner} />
                </div>
                <div className="min-w-0">
                  <p className="text-[14px] text-fg-mute">
                    {w.category}
                    {w.special && " (premio especial)"}
                  </p>
                  <p className="text-[19px] leading-tight font-extrabold text-fg uppercase">{w.winner}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {k.quotes.length > 0 && (
        <section className="mt-20" aria-labelledby="frases">
          <h2 id="frases" className="text-[28px] leading-none font-extrabold uppercase md:text-[32px]">
            Lo que se dijo
          </h2>
          <p className="mt-3 text-[16px] text-fg-mute">Por qué votaron a los ganadores. Sin nombres.</p>
          <div className="mt-8 grid gap-10 md:grid-cols-2">
            {k.quotes.map((q, i) => (
              <figure key={i}>
                <blockquote className="font-serif text-[clamp(24px,3vw,32px)] leading-[1.2] text-fg">
                  «{q.text}»
                </blockquote>
                <figcaption className="mt-3 text-[15px] text-fg-mute">
                  Sobre <b className="text-primary">{q.winner}</b>, {q.category}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {k.messages.length > 0 && (
        <section className="mt-20" aria-labelledby="muro">
          <h2 id="muro" className="text-[28px] leading-none font-extrabold uppercase md:text-[32px]">
            Lo que salió en la pantalla
          </h2>
          <ul className="mt-6 flex flex-wrap gap-2">
            {k.messages.map((m, i) => (
              <li key={i} className="rounded-full bg-surface px-4 py-2 text-[16px]">
                <b className="text-primary">{m.name}</b> {m.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      {k.moments.length > 0 && (
        <section className="mt-20" aria-labelledby="momentos">
          <h2 id="momentos" className="text-[28px] leading-none font-extrabold uppercase md:text-[32px]">
            Los momentos de la noche
          </h2>
          <p className="mt-3 text-[16px] text-fg-mute">Lo que más reacciones arrancó desde los móviles.</p>
          <ol className="mt-6 space-y-3">
            {k.moments.map((m, i) => (
              <li key={m.key} className="flex items-center gap-4 rounded-md bg-surface px-5 py-4">
                <span className="w-6 text-right font-serif text-[28px] leading-none text-primary tabular">{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[18px] font-bold text-fg">{m.label}</span>
                  <span className="text-[14px] text-fg-mute">{plural(m.total, "reacción", "reacciones")}</span>
                </span>
                <span className="flex gap-3 text-[22px]" aria-label="Reacciones más usadas">
                  {m.emojis.map((e) => (
                    <span key={e.emoji} className="flex items-baseline gap-1">
                      {e.emoji}
                      <span className="text-[14px] text-fg-mute tabular">{e.n}</span>
                    </span>
                  ))}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {k.photos.length > 0 && (
        <section className="mt-20" aria-labelledby="fotos">
          <h2 id="fotos" className="text-[28px] leading-none font-extrabold uppercase md:text-[32px]">
            Las fotos más queridas
          </h2>
          <p className="mt-3 text-[16px] text-fg-mute">
            Las que más reacciones tienen en el <Link href="/album" className="underline">álbum</Link>.
          </p>
          <div className="mt-6 columns-2 gap-3 md:columns-3">
            {k.photos.map((p) => (
              <a
                key={p.id}
                href={p.full}
                target="_blank"
                rel="noreferrer"
                className="relative mb-3 block break-inside-avoid overflow-hidden rounded-md"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.thumb}
                  alt=""
                  width={p.width}
                  height={p.height}
                  loading="lazy"
                  className="h-auto w-full"
                />
                <span className="absolute right-2 bottom-2 rounded-full bg-[rgb(0_0_0/0.6)] px-2 py-0.5 text-[13px] text-white">
                  ❤️ {p.loves}
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
