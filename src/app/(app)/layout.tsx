import { LogOut } from "lucide-react";
import Link from "next/link";
import { logout } from "@/app/actions/auth";
import { BrandMark, Wordmark } from "@/components/brand-mark";
import { BottomNav, NavLinks } from "@/components/nav-links";
import { requireUser } from "@/lib/auth";
import { galaMode, getSettings } from "@/lib/data";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const settings = await getSettings();
  const { isAdmin } = user;
  // Un participante con permisos de admin vota y además gestiona.
  const votes = user.role === "user";
  const mode = galaMode(settings);
  const nav = {
    isAdmin,
    votes,
    galaMode: mode,
    proposalsOpen: settings.proposalsOpen,
  };

  return (
    <>
      <a
        href="#contenido"
        className="sr-only z-50 bg-primary px-4 py-2 font-bold text-on-primary focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Saltar al contenido
      </a>

      <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-surface/95 backdrop-blur-[30px]">
        <div className="relative mx-auto flex h-[72px] max-w-[1440px] items-center gap-6 px-4 sm:px-6 md:h-[88px] md:px-8">
          <Link href="/" className="flex min-w-0 items-center gap-3" aria-label={`${settings.eventName}, inicio`}>
            <BrandMark size={40} />
          </Link>

          <NavLinks {...nav} className="hidden lg:flex" />

          <div className="ml-auto flex items-center gap-2">
            <span className="inline-flex max-w-[50vw] items-center gap-2.5 rounded-full bg-white/[0.04] py-1 pr-3 pl-1 lg:max-w-none">
              <span
                aria-hidden
                className="grid size-8 shrink-0 place-items-center rounded-full bg-primary font-serif text-[16px] text-on-primary uppercase"
              >
                {user.displayName.trim().charAt(0) || "?"}
              </span>
              <span className="truncate text-[14px] font-bold text-fg uppercase lg:text-[15px]">{user.displayName}</span>
              {isAdmin && <span className="chip min-h-5 shrink-0 bg-surface-deep px-1.5 text-[10px] text-primary">Admin</span>}
            </span>
            <form action={logout}>
              <button
                type="submit"
                className="btn btn-ghost btn-icon"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut size={22} aria-hidden />
              </button>
            </form>
          </div>
        </div>
      </header>

      <main id="contenido" className="flex-1">
        {children}
      </main>

      <footer className="mt-20 border-t border-white/[0.06] bg-surface pb-[calc(64px+env(safe-area-inset-bottom))] lg:pb-0">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-10 px-6 py-16 md:flex-row md:items-end md:justify-between md:px-[100px] md:py-24">
          <div>
            <Wordmark name={settings.eventName} />
            <nav aria-label="Pie" className="mt-10 flex flex-wrap gap-x-9 gap-y-3 text-[16px] font-bold text-fg uppercase">
              {isAdmin && <Link href="/creacion" className="transition-colors duration-150 hover:text-primary">Creación</Link>}
              <Link href="/votar" className="transition-colors duration-150 hover:text-primary">{votes ? "Votar" : "Votación"}</Link>
              {settings.proposalsOpen && votes && (
                <Link href="/proponer" className="transition-colors duration-150 hover:text-primary">Proponer</Link>
              )}
              <Link href="/presentacion" className="transition-colors duration-150 hover:text-primary">Gala</Link>
              <Link href="/album" className="transition-colors duration-150 hover:text-primary">Álbum</Link>
              <Link href="/ganadores" className="transition-colors duration-150 hover:text-primary">Ganadores</Link>
              {isAdmin && <Link href="/cartas" className="transition-colors duration-150 hover:text-primary">Cartas</Link>}
              <Link href="/recuerdo" className="transition-colors duration-150 hover:text-primary">Recuerdo</Link>
            </nav>
          </div>
          <p className="text-[14px] text-fg-mute">
            © {settings.eventName}. Votación privada entre amigos.
          </p>
        </div>
      </footer>

      <BottomNav {...nav} />
    </>
  );
}
