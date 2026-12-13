import { encode } from "uqr";

/** Código QR en SVG (nítido a cualquier tamaño, también en el proyector). */
export function QrCode({
  text,
  size,
  label,
}: {
  text: string;
  size: number | string;
  label: string;
}) {
  const { data, size: modules } = encode(text, { ecc: "M", border: 2 });
  let path = "";
  data.forEach((row, y) => {
    row.forEach((on, x) => {
      if (on) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return (
    <svg
      viewBox={`0 0 ${modules} ${modules}`}
      width={size}
      height={size}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className="rounded-md bg-white"
    >
      <path d={path} fill="#0a1011" />
    </svg>
  );
}
