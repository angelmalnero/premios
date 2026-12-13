"use client";

/** Botón de filtro o de etiqueta, naranja cuando está activo. */
export function Chip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`chip min-h-10 shrink-0 px-4 text-[14px] transition-colors duration-150 ${
        on ? "bg-primary text-on-primary" : "hover:bg-teal/40"
      }`}
    >
      {children}
    </button>
  );
}
