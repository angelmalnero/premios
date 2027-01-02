"use client";

import {
  Clapperboard,
  GalleryVerticalEnd,
  Images,
  Lightbulb,
  Lock,
  type LucideIcon,
  Radio,
  Trophy,
  Vote,
  WandSparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NavProps = {
  isAdmin: boolean;
  /** Participa: vota y propone. Puede ser también admin. */
  votes: boolean;
  galaMode: "closed" | "live" | "open";
  proposalsOpen: boolean;
};

type NavLink = { href: string; label: string; icon: LucideIcon; locked?: boolean; live?: boolean; /** En el móvil no cabe: se entra desde Ganadores o desde el pie. */ wide?: boolean };

const CARDS: NavLink = { href: "/cartas", label: "Cartas", icon: GalleryVerticalEnd, wide: true };

function useLinks({ isAdmin, votes, galaMode, proposalsOpen }: NavProps): NavLink[] {
  const gala: NavLink = {
    href: "/presentacion",
    label: galaMode === "live" ? "Gala en directo" : "Gala",
    icon: Clapperboard,
    locked: galaMode === "closed" && !isAdmin,
    live: galaMode === "live",
  };
  // La cuenta de admin no vota: su sitio es Creación, y la votación la ve como vista previa.
  if (!votes) {
    return [
      { href: "/creacion", label: "Creación", icon: WandSparkles },
      gala,
      { href: "/votar", label: "Votación", icon: Vote },
      { href: "/album", label: "Álbum", icon: Images },
      { href: "/ganadores", label: "Ganadores", icon: Trophy },
      CARDS,
    ];
  }
  return [
    { href: "/votar", label: "Votar", icon: Vote },
    ...(proposalsOpen ? [{ href: "/proponer", label: "Proponer", icon: Lightbulb, wide: isAdmin }] : []),
    gala,
    { href: "/album", label: "Álbum", icon: Images },
    { href: "/ganadores", label: "Ganadores", icon: Trophy },
    ...(isAdmin ? [{ href: "/creacion", label: "Creación", icon: WandSparkles }, CARDS] : []),
  ];
}

function LiveDot() {
  return (
    <span className="relative grid size-4 place-items-center text-primary" aria-label="(en directo)">
      <Radio size={16} strokeWidth={2.5} aria-hidden />
    </span>
  );
}

/** Enlaces del menú de escritorio: mayúsculas, subrayado naranja el activo. */
export function NavLinks(props: NavProps & { className?: string }) {
  const pathname = usePathname();
  const links = useLinks(props);

  return (
    <nav aria-label="Secciones" className={`flex gap-6 xl:gap-8 ${props.className ?? ""}`}>
      {links.map((link) => {
        const active = pathname.startsWith(link.href);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className="group relative inline-flex items-center gap-1.5 py-2 text-[17px] font-bold whitespace-nowrap text-fg uppercase xl:text-[18px]"
          >
            {link.live && <LiveDot />}
            {link.label}
            {link.locked && (
              <Lock size={14} strokeWidth={2.5} aria-label="(bloqueada)" className="opacity-60" />
            )}
            <span
              aria-hidden
              className={`absolute inset-x-0 -bottom-0.5 h-[3px] origin-left bg-primary transition-transform duration-200 ease-(--ease-out) ${
                active ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );
}

/** Pantallas con su propia barra de guardar abajo: ahí la barra de secciones estorba. */
const OWN_BOTTOM_BAR = [/^\/creacion\/categorias\/[^/]+/, /^\/creacion\/gala\/creditos/];

/**
 * Barra de secciones del móvil, abajo, a mano del pulgar. Sustituye al menú
 * hamburguesa: todas las secciones a un toque y siempre a la vista.
 */
export function BottomNav(props: NavProps) {
  const pathname = usePathname();
  const links = useLinks(props).filter((l) => !l.wide);
  if (OWN_BOTTOM_BAR.some((re) => re.test(pathname))) return null;

  return (
    <nav
      aria-label="Secciones"
      className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-slate bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-[30px] lg:hidden"
    >
      <ul className="mx-auto flex max-w-[640px]">
        {links.map((link) => {
          const active = pathname.startsWith(link.href);
          const Icon = link.icon;
          return (
            <li key={link.href} className="min-w-0 flex-1">
              <Link
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`bottom-nav-link relative flex h-16 flex-col items-center justify-center gap-1 px-1 text-[11px] leading-none font-extrabold tracking-[0.04em] uppercase transition-colors duration-150 ${
                  active ? "text-primary" : "text-fg-mute"
                }`}
              >
                <span
                  aria-hidden
                  className={`absolute inset-x-[22%] top-0 h-[3px] rounded-b-full bg-primary transition-transform duration-200 ease-(--ease-out) ${
                    active ? "scale-x-100" : "scale-x-0"
                  }`}
                />
                <span className="relative">
                  <Icon size={22} strokeWidth={active ? 2.5 : 2} aria-hidden />
                  {link.live && (
                    <span className="absolute -top-0.5 -right-1.5 size-2.5 rounded-full border-2 border-surface bg-primary" />
                  )}
                  {link.locked && (
                    <Lock
                      size={11}
                      strokeWidth={3}
                      className="absolute -right-2 -bottom-0.5 rounded-full bg-surface p-px"
                      aria-label="(bloqueada)"
                    />
                  )}
                </span>
                <span className="max-w-full truncate">{link.label === "Gala en directo" ? "En directo" : link.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
