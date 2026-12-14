import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/data";
import { EditionPanel, SettingsPanel } from "../panels";
import { SectionHead } from "../tabs";

export const metadata: Metadata = { title: "Ajustes · Creación" };

export default async function SettingsPage() {
  await requireAdmin();
  const settings = await getSettings();
  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 md:px-[72px]">
      <SectionHead title="Ajustes" intro="El nombre de los premios y las fechas de la votación." />
      <div className="max-w-[640px] space-y-12">
        <SettingsPanel
          eventName={settings.eventName}
          opensAt={settings.opensAt?.toISOString() ?? null}
          closesAt={settings.closesAt?.toISOString() ?? null}
        />
        <section aria-labelledby="zona-peligro" className="border-t-2 border-error/40 pt-8">
          <h2 id="zona-peligro" className="text-[15px] font-extrabold text-error uppercase">
            Cuando acabe la gala
          </h2>
          <p className="mt-2 mb-5 text-[15px] text-fg-mute">
            Esto borra los votos de este año y no se puede deshacer. Hazlo solo después de la gala.
          </p>
          <EditionPanel eventName={settings.eventName} />
        </section>
      </div>
    </div>
  );
}
