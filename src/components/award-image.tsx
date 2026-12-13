import { initials } from "@/lib/format";

/** Foto cuadrada de una tarjeta; sin foto, iniciales en serif. */
export function AwardImage({
  src,
  name,
  eager = false,
}: {
  src: string | null;
  name: string;
  eager?: boolean;
}) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        draggable={false}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    );
  }
  return (
    <span className="absolute inset-0 grid place-items-center bg-surface-deep font-serif text-[clamp(40px,8vw,96px)] text-teal">
      {initials(name)}
    </span>
  );
}
