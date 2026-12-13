import type { Metadata } from "next";
import { SubBand } from "@/components/sub-band";
import { requireUser } from "@/lib/auth";
import { getAlbumQuota } from "@/lib/album-storage";
import { getAlbum } from "@/lib/data";
import { ALBUM_BYTES, formatBytes } from "@/lib/types";
import { AlbumView } from "./album-view";

export const metadata: Metadata = { title: "Álbum · Premios" };

export default async function AlbumPage() {
  const user = await requireUser();
  const [{ photos, folders, people }, quota] = await Promise.all([
    getAlbum(user.id),
    getAlbumQuota(),
  ]);

  return (
    <>
      <SubBand
        left={<span>Álbum compartido</span>}
        right={
          <span className="flex items-baseline gap-3 whitespace-nowrap">
            <span className="hidden sm:inline">Espacio</span>
            <span className="font-serif text-[22px] leading-none font-normal tabular md:text-[28px]">
              {formatBytes(quota.usedBytes)}/{formatBytes(ALBUM_BYTES)}
            </span>
          </span>
        }
      />
      <AlbumView
        photos={photos}
        folders={folders}
        people={people}
        me={user.id}
        isAdmin={user.role === "admin"}
        quota={quota}
      />
    </>
  );
}
