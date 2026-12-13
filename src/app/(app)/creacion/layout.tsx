import { requireAdmin } from "@/lib/auth";
import { galaMode, getPendingProposals, getSettings } from "@/lib/data";
import { CreationTabs } from "./tabs";

export default async function CreationLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [settings, proposals] = await Promise.all([getSettings(), getPendingProposals()]);
  return (
    <>
      <CreationTabs proposals={proposals.length} live={galaMode(settings) === "live"} />
      {children}
    </>
  );
}
