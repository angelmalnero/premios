import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getCategoryForVoting, getSettings, isVotingClosed } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { imageUrl } from "@/lib/types";
import { VoteForm } from "./vote-form";

export const metadata: Metadata = { title: "Votar · Premios" };

export default async function CategoryVotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const user = await requireUser();
  const [data, settings] = await Promise.all([
    getCategoryForVoting(id, user.id),
    getSettings(),
  ]);
  if (!data) notFound();

  const { category: c, position, total, nextId } = data;
  const closed = isVotingClosed(settings);

  return (
    <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
      <Link href="/votar" className="btn btn-ghost btn-sm mt-4 -ml-2 text-[14px]">
        <ChevronLeft size={18} aria-hidden />
        Todas las categorías
      </Link>

      <header className="grid items-end gap-6 pt-4 pb-8 sm:grid-cols-[minmax(0,200px)_1fr] lg:grid-cols-[minmax(0,280px)_1fr] lg:gap-10">
        {c.thumbnailId && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl(c.thumbnailId)}
            alt=""
            className="aspect-[4/5] w-40 rounded-lg object-cover sm:w-full"
          />
        )}
        <div className={c.thumbnailId ? "" : "sm:col-span-2"}>
          <p className="text-[14px] font-semibold text-mute">
            Categoría {position} de {total}
          </p>
          <h1 className="mt-1 font-condensed text-[clamp(44px,8vw,96px)] leading-[0.92] font-extrabold tracking-[-0.025em]">
            {c.title}
          </h1>
          {c.description && (
            <p className="mt-4 max-w-[62ch] text-[18px] leading-snug whitespace-pre-line">
              {c.description}
            </p>
          )}
          {closed && settings.closesAt && (
            <p className="chip mt-5 bg-ink text-canvas">
              La votación se cerró el {formatDateTime(settings.closesAt)}
            </p>
          )}
        </div>
      </header>

      <VoteForm
        categoryId={c.id}
        nominees={c.nominees}
        savedNomineeId={c.votedNomineeId}
        closed={closed}
        isAdmin={user.role === "admin"}
        nextId={nextId}
      />
    </div>
  );
}
