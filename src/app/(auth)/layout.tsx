import { redirect } from "next/navigation";
import { BrandMark } from "@/components/brand-mark";
import { getCurrentUser } from "@/lib/auth";
import { countVoters, getSettings, isVotingClosed } from "@/lib/data";
import { formatDateTime } from "@/lib/format";
import { MAX_USERS } from "@/lib/types";

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "admin" ? "/creacion" : "/votar");

  const [settings, taken] = await Promise.all([getSettings(), countVoters()]);
  const closed = isVotingClosed(settings);

  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <aside className="flex flex-col gap-10 bg-primary px-6 py-8 text-on-primary sm:px-10 lg:justify-between lg:px-16 lg:py-14">
        <BrandMark inverted />

        <div>
          <h1 className="font-condensed text-[clamp(64px,11vw,176px)] leading-[0.86] font-extrabold tracking-[-0.035em] text-on-primary">
            {settings.eventName}
          </h1>
          <p className="mt-6 max-w-[40ch] text-[18px] leading-snug text-on-dark-mute sm:text-[20px]">
            Un voto por categoría.{" "}
            {settings.closesAt
              ? closed
                ? "La votación ya se cerró."
                : `Puedes votar hasta el ${formatDateTime(settings.closesAt)}.`
              : null}{" "}
            Los ganadores se descubren todos juntos en la gala.
          </p>
        </div>

        <div className="hidden lg:block">
          <ul aria-hidden className="flex flex-wrap gap-2">
            {Array.from({ length: MAX_USERS }, (_, i) => (
              <li
                key={i}
                className={`size-4 rounded-full ${
                  i < taken ? "bg-canvas" : "border-2 border-canvas/40"
                }`}
              />
            ))}
          </ul>
          <p className="mt-3 text-[14px] font-semibold text-on-dark-mute">
            {taken} de {MAX_USERS} plazas ocupadas
          </p>
        </div>
      </aside>

      <main className="flex items-start justify-center px-6 py-10 sm:px-10 lg:items-center lg:py-16">
        {children}
      </main>
    </div>
  );
}
