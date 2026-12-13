import type { Metadata } from "next";
import { getAlbumQuota } from "@/lib/album-storage";
import { requireAdmin } from "@/lib/auth";
import { getGalaEditor } from "@/lib/data";
import { GalaEditor } from "./gala-editor";

export const metadata: Metadata = { title: "Orden de la gala · Premios" };

export default async function GalaOrderPage() {
  await requireAdmin();
  const [editor, quota] = await Promise.all([getGalaEditor(), getAlbumQuota()]);
  return (
    <GalaEditor
      items={editor.items}
      folders={editor.folders}
      songs={editor.songs}
      people={editor.people}
      lobbySongId={editor.lobbySongId}
      creditsSongId={editor.creditsSongId}
      designs={editor.designs}
      usedBytes={quota.usedBytes}
      songBytes={quota.songBytes}
    />
  );
}
