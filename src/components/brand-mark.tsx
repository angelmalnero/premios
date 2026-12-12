import { Trophy } from "lucide-react";

export function BrandMark({ inverted = false }: { inverted?: boolean }) {
  return (
    <span
      aria-hidden
      className={`grid size-9 shrink-0 place-items-center rounded-full ${
        inverted ? "bg-canvas text-primary" : "bg-primary text-on-primary"
      }`}
    >
      <Trophy size={18} strokeWidth={2.25} />
    </span>
  );
}
