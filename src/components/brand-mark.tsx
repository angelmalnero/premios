import { Trophy } from "lucide-react";

/** Marca propia de los premios: trofeo de trazo grueso. */
export function BrandMark({
  size = 36,
  tone = "light",
}: {
  size?: number;
  tone?: "light" | "primary" | "dark";
}) {
  const color =
    tone === "primary"
      ? "text-primary"
      : tone === "dark"
        ? "text-on-primary"
        : "text-fg";
  return (
    <Trophy
      aria-hidden
      size={size}
      strokeWidth={2.25}
      className={`shrink-0 ${color}`}
    />
  );
}

/** Nombre de los premios apilado, para el pie y la portada. */
export function Wordmark({
  name,
  className = "",
}: {
  name: string;
  className?: string;
}) {
  return (
    <span className={`flex items-center gap-4 ${className}`}>
      <BrandMark size={72} tone="primary" />
      <span className="max-w-[9ch] text-[clamp(32px,4vw,48px)] leading-[0.95] font-extrabold text-primary uppercase">
        {name}
      </span>
    </span>
  );
}
