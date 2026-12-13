import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SubBand } from "@/components/sub-band";
import { requireAdmin } from "@/lib/auth";
import { creditsOf } from "@/lib/credits";
import { getSettings } from "@/lib/data";
import { CreditsEditor } from "./credits-editor";

export const metadata: Metadata = { title: "Créditos finales · Creación" };

export default async function CreditsPage() {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <>
      <SubBand
        left={
          <Link href="/creacion/gala" className="inline-flex items-center gap-2 hover:underline hover:underline-offset-4">
            <ArrowLeft size={18} strokeWidth={2.5} aria-hidden />
            Gala
          </Link>
        }
      />
      <CreditsEditor initial={creditsOf(settings.credits)} />
    </>
  );
}
