import { initials } from "@/lib/format";
import { imageUrl } from "@/lib/types";

export function Avatar({
  name,
  imageId,
  size = 32,
  className = "",
}: {
  name: string;
  imageId: string | null;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size, fontSize: Math.round(size * 0.38) };
  if (imageId) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={imageUrl(imageId)}
        alt=""
        loading="lazy"
        decoding="async"
        style={style}
        className={`shrink-0 rounded-full bg-surface-card object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden
      style={style}
      className={`grid shrink-0 place-items-center rounded-full bg-secondary-bg font-bold text-ink ${className}`}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({
  people,
  max = 4,
}: {
  people: { id: string; name: string; imageId: string | null }[];
  max?: number;
}) {
  return (
    <span className="flex">
      {people.slice(0, max).map((p, i) => (
        <Avatar
          key={p.id}
          name={p.name}
          imageId={p.imageId}
          size={24}
          className={`ring-2 ring-canvas ${i > 0 ? "-ml-2" : ""}`}
        />
      ))}
    </span>
  );
}
