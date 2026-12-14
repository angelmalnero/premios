/**
 * Mientras llega una página: la forma de lo que va a salir, para que el toque
 * se note al momento. Aparece con un pequeño retraso, así en las cargas
 * rápidas no parpadea.
 */
export default function Loading() {
  return (
    <div
      className="page-loading mx-auto max-w-[1440px] px-4 pt-12 pb-16 sm:px-6 md:px-[72px] md:pt-20"
      role="status"
      aria-label="Cargando"
    >
      <div className="skeleton h-[clamp(44px,6vw,64px)] w-[min(520px,80%)]" />
      <div className="skeleton mt-4 h-5 w-[min(640px,95%)]" />
      <div className="skeleton mt-2 h-5 w-[min(420px,70%)]" />
      <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skeleton aspect-[4/3]" />
        ))}
      </div>
    </div>
  );
}
