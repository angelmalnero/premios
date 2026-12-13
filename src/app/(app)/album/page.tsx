import type { Metadata } from "next";
import { Counter, SubBand } from "@/components/sub-band";
import { requireUser } from "@/lib/auth";
import { getAlbumQuota } from "@/lib/album-storage";
import { getAlbum } from "@/lib/data";
import { MAX_PHOTOS } from "@/lib/types";
import { AlbumView } from "./album-view";

export const metadata: Metadata = { title: "Álbum · Premios" };

export default async function AlbumPage() {
  const user = await requireUser();
  const [{ photos, folders, people }, quota] = await Promise.all([
    getAlbum(),
    getAlbumQuota(),
  ]);

  return (
    <>
      <SubBand
        left={<span>Álbum compartido</span>}
        right={<Counter label="Fotos" done={photos.length} total={MAX_PHOTOS} />}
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
