import type { Metadata } from "next";
import { getAlbumQuota } from "@/lib/album-storage";
import { requireAdmin } from "@/lib/auth";
import { galaMode, getGalaEditor, getSettings, isVotingClosed } from "@/lib/data";
import { GalaPanel } from "../panels";
import { SectionHead } from "../tabs";
import { GalaEditor } from "./gala-editor";

export const metadata: Metadata = { title: "Gala · Creación" };

export default async function GalaPage() {
  await requireAdmin();
  const [editor, quota, settings] = await Promise.all([getGalaEditor(), getAlbumQuota(), getSettings()]);
  return (
    <div className="mx-auto max-w-[1440px] px-4 pb-16 sm:px-6 md:px-[72px]">
      <SectionHead
        title="Gala"
        intro="Prepara el guion de la noche y, cuando llegue la hora, llévala en directo desde aquí o desde el mando."
      />
      <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-12">
        <aside className="lg:order-2">
          <GalaPanel
            mode={galaMode(settings)}
            votingClosed={isVotingClosed(settings)}
            startsAt={settings.galaStartsAt?.toISOString() ?? null}
          />
        </aside>
        <div className="min-w-0 lg:order-1">
          <GalaEditor
            items={editor.items}
            folders={editor.folders}
            songs={editor.songs}
            people={editor.people}
            lobbySongId={editor.lobbySongId}
            creditsSongId={editor.creditsSongId}
            mix={editor.mix}
            designs={editor.designs}
            usedBytes={quota.usedBytes}
            songBytes={quota.songBytes}
          />
        </div>
      </div>
    </div>
  );
}
