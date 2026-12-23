"use client";

import { Radio } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export const SECTIONS = [
  { href: "/creacion", label: "Resumen" },
  { href: "/creacion/categorias", label: "Categorías" },
  { href: "/creacion/gala", label: "Gala" },
  { href: "/creacion/personajes", label: "Personajes" },
  { href: "/creacion/personas", label: "Personas" },
  { href: "/creacion/ajustes", label: "Ajustes" },
] as const;

/**
 * Pestañas de Creación en la banda naranja. Solo en las seis portadas: al
 * editar una categoría o una diapositiva, esa página pone su propia banda
 * con el botón de volver.
 */
export function CreationTabs({ proposals, live }: { proposals: number; live: boolean }) {
  const pathname = usePathname();
  const navRef = useRef<HTMLElement>(null);
  // En el móvil las pestañas no caben: la activa se pone a la vista.
  useEffect(() => {
    navRef.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);
  if (!SECTIONS.some((s) => s.href === pathname)) return null;
  return (
    <div className="sticky top-[72px] z-30 bg-primary text-on-primary md:top-[88px]">
      <nav
        ref={navRef}
        aria-label="Secciones de Creación"
        className="tabs-fade no-scrollbar mx-auto flex max-w-[1440px] gap-1 overflow-x-auto overscroll-x-contain px-2 sm:px-4 md:px-[60px]"
      >
        {SECTIONS.map((s) => {
          const active = pathname === s.href;
          return (
            <Link
              key={s.href}
              href={s.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex min-h-[52px] shrink-0 items-center gap-2 px-3 text-[15px] font-extrabold whitespace-nowrap uppercase transition-opacity duration-150 [-webkit-tap-highlight-color:transparent] md:min-h-[60px] md:text-[17px] ${
                active ? "" : "opacity-75 hover:opacity-100"
              }`}
            >
              {s.label === "Gala" && live && <Radio size={16} strokeWidth={2.5} aria-label="(en directo)" />}
              {s.label}
              {s.label === "Categorías" && proposals > 0 && (
                <span
                  className="grid h-5 min-w-5 place-items-center rounded-full bg-on-primary px-1.5 text-[12px] leading-none text-primary tabular"
                  aria-label={`(${proposals} ${proposals === 1 ? "propuesta pendiente" : "propuestas pendientes"})`}
                >
                  {proposals}
                </span>
              )}
              <span
                aria-hidden
                className={`absolute inset-x-3 bottom-0 h-[4px] rounded-t-full bg-on-primary transition-transform duration-200 ease-(--ease-out) ${
                  active ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** Cabecera de cada sección: título en serif, una frase y, si hace falta, la acción principal. */
export function SectionHead({
  title,
  intro,
  action,
}: {
  title: string;
  intro: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-10 pb-10 md:pt-16 md:pb-12">
      <div className="max-w-[62ch]">
        <h1 className="title-serif text-[clamp(40px,6vw,64.5px)] leading-[1.05]">{title}</h1>
        <p className="mt-4 text-[18px] leading-relaxed text-fg-mute">{intro}</p>
      </div>
      {action}
    </header>
  );
}
