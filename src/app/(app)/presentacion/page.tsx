import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getPresentationData, getSettings } from "@/lib/data";
import { Presentation } from "./presentation";

export const metadata: Metadata = { title: "Presentación · Premios" };

export default async function PresentationPage() {
  const user = await requireUser();
  const settings = await getSettings();
  const isAdmin = user.role === "admin";

  if (!settings.presentationUnlocked && !isAdmin) {
    return (
      <div className="mx-auto flex max-w-[640px] flex-col items-center px-6 py-24 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-secondary-bg text-ink">
          <Lock size={26} aria-hidden />
        </span>
        <h1 className="mt-6 font-condensed text-[clamp(40px,7vw,64px)] leading-[0.98] font-bold tracking-[-1.2px]">
          La gala aún no ha empezado
        </h1>
        <p className="mt-4 max-w-[44ch] text-[18px] leading-snug">
          Aquí se descubrirán los ganadores de cada categoría cuando se
          desbloquee la presentación.
        </p>
        <Link href="/votar" className="btn btn-dark btn-lg mt-8">
          Volver a votar
        </Link>
      </div>
    );
  }

  const data = await getPresentationData();

  return (
    <Presentation
      data={data}
      preview={!settings.presentationUnlocked}
      exitHref={isAdmin ? "/creacion" : "/votar"}
    />
  );
}
