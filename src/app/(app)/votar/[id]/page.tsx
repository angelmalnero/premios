import { ArrowLeft, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CharacterView } from "@/components/character/character-view";
import { SubBand, VoteCounter } from "@/components/sub-band";
import { requireUser } from "@/lib/auth";
import {
  getCategoryForVoting,
  getMascot,
  getSettings,
  isVotingClosed,
  isVotingNotOpen,
} from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { VoteForm } from "./vote-form";

export const metadata: Metadata = { title: "Votar · Premios" };

function StepLink({
  id,
  dir,
  className = "",
  children,
}: {
  id: string | null;
  dir: "prev" | "next";
  className?: string;
  children: React.ReactNode;
}) {
  const label = dir === "prev" ? "Categoría anterior" : "Categoría siguiente";
  if (!id) {
    return (
      <span aria-hidden className={`inline-flex items-center gap-2 opacity-35 ${className}`}>
        {children}
      </span>
    );
  }
  return (
    <Link
      href={`/votar/${id}`}
      aria-label={label}
      className={`inline-flex items-center gap-2 hover:underline hover:underline-offset-4 ${className}`}
    >
      {children}
    </Link>
  );
}

export default async function CategoryVotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const isAdmin = user.role === "admin";
  const [data, settings] = await Promise.all([
    getCategoryForVoting(id, user.id, isAdmin),
    getSettings(),
  ]);
  if (!data) notFound();
  const mascot = await getMascot(`cat:${id}`);

  const { category: c, position, total, prevId, nextInOrderId, nextId, votedCount } = data;
  const galaStarted = settings.galaLive || settings.presentationUnlocked;
  const closed = isVotingClosed(settings) || c.liveVote;
  const opensLabel =
    !closed && settings.opensAt && isVotingNotOpen(settings)
      ? formatDateTime(settings.opensAt)
      : null;

  return (
    <>
      <SubBand
        left={
          <>
            <StepLink id={prevId} dir="prev" className="md:hidden">
              <ArrowLeft size={18} strokeWidth={2.5} aria-hidden />
              Ant.
            </StepLink>
            <Link href="/votar" className="hidden items-center gap-2 hover:underline hover:underline-offset-4 md:inline-flex">
              <ArrowLeft size={18} strokeWidth={2.5} aria-hidden />
              Salir de la categoría
            </Link>
          </>
        }
        center={
          <span className="flex items-center gap-8">
            <StepLink id={prevId} dir="prev" className="hidden md:inline-flex">
              <ArrowLeft size={18} strokeWidth={2.5} aria-hidden />
              Anterior
            </StepLink>
            <Link href="/votar" className="text-[18px] font-extrabold hover:underline hover:underline-offset-4 md:text-[20px]">
              Ver todas
            </Link>
            <StepLink id={nextInOrderId} dir="next" className="hidden md:inline-flex">
              Siguiente
              <ArrowRight size={18} strokeWidth={2.5} aria-hidden />
            </StepLink>
          </span>
        }
        right={
          <>
            <StepLink id={nextInOrderId} dir="next" className="md:hidden">
              Sig.
              <ArrowRight size={18} strokeWidth={2.5} aria-hidden />
            </StepLink>
            <span className="hidden md:flex">
              {isAdmin ? (
                <span>
                  {position} de {total}
                </span>
              ) : (
                <VoteCounter done={votedCount} total={total} />
              )}
            </span>
          </>
        }
      />

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 md:px-[72px]">
        <header className="relative pt-12 pb-12 md:pt-16 md:pb-20">
          {mascot && (
            <CharacterView
              look={mascot.look}
              label={mascot.name}
              className="absolute right-0 bottom-0 hidden h-[min(300px,90%)] w-auto lg:block"
            />
          )}
          <div className="max-w-[960px] lg:pr-10">
          <p className="text-[14px] font-bold tracking-[0.06em] text-primary uppercase md:text-[16px]">
            {c.tier === "main" ? "Premio principal" : c.tier === "minor" ? "Premio menor" : "Categoría"} · {position} de {total}
          </p>
          <h1 className="title-serif mt-3 text-[clamp(40px,7vw,75px)] leading-[1.05]">
            {c.title}
          </h1>
          {c.description && (
            <p className="mt-5 text-[18px] leading-snug whitespace-pre-line text-fg md:text-[20px]">
              {c.description}
            </p>
          )}
          {opensLabel && (
            <p className="chip mt-6 bg-surface-deep text-teal">
              La votación abre el {opensLabel}
            </p>
          )}
          {c.liveVote ? (
            <p className="chip mt-6 bg-primary text-on-primary">
              Votación sorpresa: solo la ves tú. Se vota en directo en la gala.
            </p>
          ) : galaStarted ? (
            <p className="chip mt-6 bg-surface-deep text-teal">
              La gala ya ha empezado: la votación está cerrada
            </p>
          ) : (
            closed &&
            settings.closesAt && (
              <p className="chip mt-6 bg-surface-deep text-teal">
                La votación se cerró el {formatDateTime(settings.closesAt)}
              </p>
            )
          )}
          </div>
        </header>

        <VoteForm
          key={c.id}
          categoryId={c.id}
          nominees={c.nominees}
          savedNomineeId={c.votedNomineeId}
          savedReason={c.votedReason}
          predictedNomineeId={c.predictedNomineeId}
          closed={closed}
          opensLabel={opensLabel}
          isAdmin={isAdmin}
          nextId={nextId}
        />
      </div>
    </>
  );
}
