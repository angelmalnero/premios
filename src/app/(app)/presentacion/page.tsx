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
      <div className="stage-warm border-b border-primary/60">
        <div className="mx-auto flex max-w-[720px] flex-col items-center px-6 py-24 text-center md:py-32">
          <span className="grid size-16 place-items-center rounded-md border-2 border-primary text-primary">
            <Lock size={26} aria-hidden />
          </span>
          <h1 className="title-serif mt-8 text-[clamp(40px,7vw,75px)] leading-[1.05]">
            La gala aún no ha empezado
          </h1>
          <p className="mt-5 max-w-[44ch] text-[18px] leading-snug text-fg md:text-[20px]">
            Aquí se descubrirán los ganadores de cada categoría cuando se
            desbloquee la presentación.
          </p>
          <Link href="/votar" className="btn btn-primary btn-lg mt-10">
            Volver a votar
          </Link>
        </div>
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
