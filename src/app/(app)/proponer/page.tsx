import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getMyProposals, getProposableCategories, getSettings } from "@/lib/data";
import { ProposalForm } from "./proposal-form";

export const metadata: Metadata = { title: "Proponer · Premios" };

export default async function ProposePage() {
  const user = await requireUser();
  if (user.role === "admin") redirect("/creacion");
  const [settings, cats, mine] = await Promise.all([
    getSettings(),
    getProposableCategories(),
    getMyProposals(user.id),
  ]);

  return (
    <div className="mx-auto max-w-[900px] px-4 pb-10 sm:px-6">
      <h1 className="title-serif mt-12 text-[clamp(40px,7vw,75px)] leading-[1.05] md:mt-20">
        Proponer
      </h1>
      <p className="mt-5 max-w-[56ch] text-[18px] leading-snug text-fg md:text-[20px]">
        ¿Falta alguien en una categoría, o se te ocurre un premio nuevo?
        Propónlo y el admin decide si entra.
      </p>
      <ProposalForm
        open={settings.proposalsOpen}
        categories={cats}
        mine={mine}
      />
    </div>
  );
}
