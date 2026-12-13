import { getCurrentUser } from "@/lib/auth";
import { getCreditStats, getSettings } from "@/lib/data";

/** Cifras de la noche y tomas falsas para los créditos finales. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return Response.json({ error: "Vuelve a entrar." }, { status: 401 });
  const s = await getSettings();
  if (user.role !== "admin" && !s.galaLive && !s.presentationUnlocked) {
    return Response.json({ error: "La gala aún no ha empezado." }, { status: 403 });
  }
  return Response.json(await getCreditStats(), { headers: { "Cache-Control": "no-store" } });
}
