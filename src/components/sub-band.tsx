/**
 * Banda naranja fija bajo la cabecera: salida a la izquierda, navegación
 * en el centro y el contador de votos a la derecha.
 */
export function SubBand({
  left,
  center,
  right,
}: {
  left?: React.ReactNode;
  center?: React.ReactNode;
  right?: React.ReactNode;
}) {
  return (
    <div className="sticky top-[72px] z-30 bg-primary text-on-primary md:top-[88px]">
      <div className="mx-auto grid min-h-[52px] max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 text-[15px] font-bold uppercase sm:px-6 md:min-h-[60px] md:px-[72px] md:text-[17px]">
        <div className="flex min-w-0 items-center justify-start">{left}</div>
        <div className="flex items-center justify-center">{center}</div>
        <div className="flex min-w-0 items-center justify-end">{right}</div>
      </div>
    </div>
  );
}

/** "Votos 3/8" con el número en serif, como un marcador. */
export function VoteCounter({ done, total }: { done: number; total: number }) {
  return <Counter label="Votos" done={done} total={total} />;
}

export function Counter({
  label,
  done,
  total,
}: {
  label: string;
  done: number;
  total: number;
}) {
  return (
    <span className="flex items-baseline gap-3 whitespace-nowrap">
      <span className="hidden sm:inline">{label}</span>
      <span className="font-serif text-[26px] leading-none font-normal tabular md:text-[30px]">
        {done}/{total}
      </span>
    </span>
  );
}
