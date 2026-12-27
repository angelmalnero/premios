// Las piezas del sobre dibujadas una a una (papel petróleo, canto dorado,
// forro de oro y lacre de cobre). Todas comparten el mismo lienzo de 800 × 500
// para poder apilarse; el movimiento está en globals.css, «El sobre».

const W = 800;
const H = 500;

/** Contorno del lacre: cera aplastada, nunca un círculo perfecto. */
const WAX = (() => {
  const points: [number, number][] = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 66 + 4.5 * Math.sin(i * 2.1) + 3.5 * Math.cos(i * 3.7) + (i === 6 ? 9 : 0) + (i === 15 ? 6 : 0);
    points.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const mid = (a: [number, number], b: [number, number]) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
  let d = `M${mid(points[n - 1], points[0])}`;
  points.forEach((p, i) => {
    d += `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${mid(p, points[(i + 1) % n])}`;
  });
  return `${d}Z`;
})();

/** Por dónde se parte el lacre. */
const BREAK = "L-6 -46 L9 -24 L-8 -6 L7 14 L-9 34 L4 54 L-3 90";
const CRACKS = ["M-3 -72 L-6 -46 L9 -24", "M9 -24 L-8 -6 L7 14 L30 22 M-8 -6 L-34 -14", "M7 14 L-9 34 L4 54 L0 74 M-9 34 L-36 44 M9 -24 L38 -38"];

const TROPHY =
  "M6 9H4.5a2.5 2.5 0 0 1 0-5H6 M18 9h1.5a2.5 2.5 0 0 0 0-5H18 M4 22h16 M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22 M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22 M18 2H6v7a6 6 0 0 0 12 0V2Z";

const POCKET_LEFT = "M0 0 L372 262 Q398 281 372 300 L0 500Z";
const POCKET_RIGHT = "M800 0 L428 262 Q402 281 428 300 L800 500Z";
const POCKET_BOTTOM = "M0 500 L364 244 Q400 219 436 244 L800 500Z";
const FLAP = "M0 0 H800 L440 296 Q400 328 360 296Z";

function Piece({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className={`envelope-piece ${className}`}>
      {children}
    </svg>
  );
}

/** Colores y texturas; va una vez por sobre. */
export function EnvelopeDefs() {
  return (
    <defs>
      <linearGradient id="sobre-papel" x1="0" y1="0" x2="0.35" y2="1">
        <stop offset="0" stopColor="#1f5163" />
        <stop offset="0.5" stopColor="#143c4c" />
        <stop offset="1" stopColor="#0c2936" />
      </linearGradient>
      <linearGradient id="sobre-lado" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#113544" />
        <stop offset="1" stopColor="#1a4757" />
      </linearGradient>
      <linearGradient id="sobre-lado-b" x1="1" y1="0" x2="0" y2="0">
        <stop offset="0" stopColor="#0f303e" />
        <stop offset="1" stopColor="#174252" />
      </linearGradient>
      <linearGradient id="sobre-bajo" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#235768" />
        <stop offset="1" stopColor="#10303d" />
      </linearGradient>
      <linearGradient id="sobre-solapa" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#17414f" />
        <stop offset="1" stopColor="#2a6274" />
      </linearGradient>
      <linearGradient id="sobre-oro" x1="0" y1="0" x2="1" y2="0.6">
        <stop offset="0" stopColor="#b67a33" />
        <stop offset="0.28" stopColor="#f3cf8c" />
        <stop offset="0.5" stopColor="#d69c50" />
        <stop offset="0.72" stopColor="#f7dca6" />
        <stop offset="1" stopColor="#a96b28" />
      </linearGradient>
      {/* Forro: abanicos dorados, como el papel de un teatro antiguo. */}
      <pattern id="sobre-forro" width="56" height="28" patternUnits="userSpaceOnUse">
        <rect width="56" height="28" fill="#c98f45" />
        <g fill="none" stroke="#7d4a18" strokeWidth="1.6" opacity="0.75">
          <path d="M0 28a28 28 0 0 1 56 0M9 28a19 19 0 0 1 38 0M18 28a10 10 0 0 1 20 0" />
          <path d="M-28 14a28 28 0 0 1 56 0M-19 14a19 19 0 0 1 38 0M28 14a28 28 0 0 1 56 0M37 14a19 19 0 0 1 38 0" opacity="0.5" />
        </g>
      </pattern>
      <linearGradient id="sobre-forro-sombra" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#2a1503" stopOpacity="0.62" />
        <stop offset="0.45" stopColor="#2a1503" stopOpacity="0.12" />
        <stop offset="1" stopColor="#2a1503" stopOpacity="0.5" />
      </linearGradient>
      <radialGradient id="lacre-cera" cx="0.36" cy="0.28" r="0.85">
        <stop offset="0" stopColor="#ffc18c" />
        <stop offset="0.35" stopColor="#ee7f3c" />
        <stop offset="0.75" stopColor="#b84d1c" />
        <stop offset="1" stopColor="#7c2c0c" />
      </radialGradient>
      <radialGradient id="lacre-hueco" cx="0.6" cy="0.7" r="0.8">
        <stop offset="0" stopColor="#f08c4a" />
        <stop offset="0.7" stopColor="#c75a24" />
        <stop offset="1" stopColor="#97390f" />
      </radialGradient>
      <filter id="sobre-sombra" x="-20%" y="-20%" width="140%" height="150%">
        <feDropShadow dx="0" dy="5" stdDeviation="7" floodColor="#020a0e" floodOpacity="0.6" />
      </filter>
      <filter id="lacre-sombra" x="-40%" y="-40%" width="180%" height="190%">
        <feOffset dy="6" />
        <feGaussianBlur stdDeviation="6" />
      </filter>
      <clipPath id="sobre-borde">
        <rect width={W} height={H} rx="12" />
      </clipPath>
      <clipPath id="lacre-izq">
        <path d={`M-3 -90 ${BREAK} L-120 90 L-120 -90Z`} />
      </clipPath>
      <clipPath id="lacre-der">
        <path d={`M-3 -90 ${BREAK} L120 90 L120 -90Z`} />
      </clipPath>
    </defs>
  );
}

/** Cara delantera: papel, filete dorado y el trofeo en seco. El título va encima, en HTML. */
export function FrontArt() {
  return (
    <>
      <rect width={W} height={H} rx="12" fill="url(#sobre-papel)" />
      <rect x="20" y="20" width={W - 40} height={H - 40} rx="5" fill="none" stroke="url(#sobre-oro)" strokeWidth="3" />
      <rect x="30" y="30" width={W - 60} height={H - 60} rx="2" fill="none" stroke="url(#sobre-oro)" strokeWidth="1" opacity="0.65" />
      <g transform="translate(400 88) scale(2.5) translate(-12 -12)" fill="none" stroke="url(#sobre-oro)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={TROPHY} />
      </g>
      <rect x="0.75" y="0.75" width={W - 1.5} height={H - 1.5} rx="11.5" fill="none" stroke="#6fa3b1" strokeOpacity="0.35" strokeWidth="1.5" />
    </>
  );
}

/** El interior, con su forro. */
export function LinerArt() {
  return (
    <>
      <rect width={W} height={H} rx="12" fill="url(#sobre-forro)" />
      <rect width={W} height={H} rx="12" fill="url(#sobre-forro-sombra)" />
    </>
  );
}

/** El bolsillo: las tres solapas pegadas, por delante de la tarjeta. */
export function PocketArt() {
  return (
    <g clipPath="url(#sobre-borde)">
      <path d={POCKET_LEFT} fill="url(#sobre-lado)" />
      <path d={POCKET_RIGHT} fill="url(#sobre-lado-b)" />
      <path d="M0 0 L372 262M800 0 L428 262" fill="none" stroke="url(#sobre-oro)" strokeWidth="3" />
      <g filter="url(#sobre-sombra)">
        <path d={POCKET_BOTTOM} fill="url(#sobre-bajo)" />
      </g>
      <path d="M0 500 L364 244 Q400 219 436 244 L800 500" fill="none" stroke="#8fc0cc" strokeOpacity="0.4" strokeWidth="1.5" />
    </g>
  );
}

/** La solapa por fuera: papel con el canto dorado. */
export function FlapArt() {
  return (
    <>
      <g filter="url(#sobre-sombra)">
        <path d={FLAP} fill="url(#sobre-solapa)" />
      </g>
      <path d="M2 3 L360 296 Q400 328 440 296 L798 3" fill="none" stroke="url(#sobre-oro)" strokeWidth="5" />
      <path d="M44 14 L370 280 Q400 304 430 280 L756 14" fill="none" stroke="url(#sobre-oro)" strokeWidth="1.2" opacity="0.7" />
    </>
  );
}

/** La solapa por dentro: se ve cuando ya ha girado. */
export function FlapInsideArt() {
  return (
    <>
      <path d={FLAP} fill="#17414f" />
      <path d="M40 0 H760 L432 270 Q400 294 368 270Z" fill="url(#sobre-forro)" />
      <path d="M40 0 H760 L432 270 Q400 294 368 270Z" fill="url(#sobre-forro-sombra)" opacity="0.6" />
      <path d="M2 3 L360 296 Q400 328 440 296 L798 3" fill="none" stroke="url(#sobre-oro)" strokeWidth="4" />
    </>
  );
}

function Wax() {
  return (
    <>
      <path d={WAX} fill="url(#lacre-cera)" />
      <path d={WAX} fill="none" stroke="#ffd9b5" strokeOpacity="0.5" strokeWidth="1.5" transform="translate(-0.8 -1) scale(0.975)" />
      <circle r="47" fill="url(#lacre-hueco)" stroke="#8a3410" strokeWidth="2.5" />
      <path d="M-33 -33.5 A47 47 0 0 1 33 -33.5" fill="none" stroke="#5f1f06" strokeOpacity="0.55" strokeWidth="3" />
      <path d="M-33 33.5 A47 47 0 0 0 33 33.5" fill="none" stroke="#ffd0a3" strokeOpacity="0.75" strokeWidth="2.2" />
      <g transform="scale(2.35) translate(-12 -12)" fill="none" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
        <path d={TROPHY} stroke="#73290b" transform="translate(0.5 0.7)" />
        <path d={TROPHY} stroke="#ffc897" />
      </g>
      <ellipse cx="-27" cy="-49" rx="17" ry="5.5" fill="#fff" opacity="0.5" transform="rotate(-29 -27 -49)" />
    </>
  );
}

/** El lacre, en dos mitades que se separan, con sus grietas de luz. */
export function SealArt() {
  return (
    <g transform="translate(400 292) scale(1.12)">
      <path className="seal-shadow" d={WAX} fill="#020a0e" filter="url(#lacre-sombra)" />
      {/* Entero por debajo hasta que se rompe: así no se ve la junta. */}
      <g className="seal-whole">
        <Wax />
      </g>
      <g className="seal-half seal-left">
        <g clipPath="url(#lacre-izq)">
          <Wax />
        </g>
      </g>
      <g className="seal-half seal-right">
        <g clipPath="url(#lacre-der)">
          <Wax />
        </g>
      </g>
      <g className="seal-cracks" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {CRACKS.map((d, i) => (
          <g key={i} className={`seal-crack seal-crack-${i + 1}`}>
            <path d={d} stroke="#ffb45e" strokeOpacity="0.55" strokeWidth="8" pathLength={1} />
            <path d={d} stroke="#fff6dc" strokeWidth="2.6" pathLength={1} />
          </g>
        ))}
      </g>
    </g>
  );
}

/** Tarjeta de cartulina con marco dorado. El texto va encima, en HTML. */
export function CardArt() {
  return (
    <>
      <rect width={W} height={H} rx="8" fill="#fbf4e6" />
      <rect x="18" y="18" width={W - 36} height={H - 36} rx="3" fill="none" stroke="url(#sobre-oro)" strokeWidth="7" />
      <rect x="32" y="32" width={W - 64} height={H - 64} fill="none" stroke="#b67a33" strokeWidth="1.5" />
      <g transform="translate(400 92) scale(2.7) translate(-12 -12)" fill="none" stroke="url(#sobre-oro)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={TROPHY} />
      </g>
    </>
  );
}

export { Piece };
