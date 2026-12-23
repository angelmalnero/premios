// Dibujo de un personaje de cintura para arriba, con micrófono. Todo es SVG:
// se ve nítido a cualquier tamaño y no ocupa sitio en el almacén.
import { useId } from "react";
import type { CharacterLook, Extra, Piece } from "@/lib/characters";
import { imageUrl } from "@/lib/types";
import type { Mouth } from "@/lib/speech";

const INK = "#17120f";

/** Aclara (k > 0) u oscurece (k < 0) un color. */
function shade(hex: string, k: number) {
  const n = Number.parseInt(hex.slice(1), 16);
  const mix = (c: number) => Math.round(k >= 0 ? c + (255 - c) * k : c * (1 + k));
  return `rgb(${mix((n >> 16) & 255)} ${mix((n >> 8) & 255)} ${mix(n & 255)})`;
}

const HEADS: Record<CharacterLook["species"], string> = {
  human: "M118 175 C118 105 150 84 200 84 C250 84 282 105 282 175 C282 245 246 290 200 290 C154 290 118 245 118 175 Z",
  robot: "M132 92 H268 Q286 92 286 110 V262 Q286 282 266 282 H134 Q114 282 114 262 V110 Q114 92 132 92 Z",
  alien: "M104 160 C104 92 150 70 200 70 C250 70 296 92 296 160 C296 228 236 296 200 296 C164 296 104 228 104 160 Z",
  cat: "M112 188 C112 120 152 98 200 98 C248 98 288 120 288 188 C288 250 246 286 200 286 C154 286 112 250 112 188 Z",
  dog: "M116 178 C116 112 152 90 200 90 C248 90 284 112 284 178 C284 246 250 290 200 290 C150 290 116 246 116 178 Z",
  bear: "M108 190 C108 118 150 92 200 92 C250 92 292 118 292 190 C292 254 250 290 200 290 C150 290 108 254 108 190 Z",
  bunny: "M120 188 C120 120 154 96 200 96 C246 96 280 120 280 188 C284 250 246 288 200 288 C154 288 116 250 120 188 Z",
  pig: "M110 186 C110 118 152 94 200 94 C248 94 290 118 290 186 C294 252 250 288 200 288 C150 288 106 252 110 186 Z",
  frog: "M96 206 C96 142 144 118 200 118 C256 118 304 142 304 206 C304 262 256 290 200 290 C144 290 96 262 96 206 Z",
  monster: "M110 270 L112 150 L128 116 L140 130 L156 92 L174 112 L200 76 L226 112 L244 92 L260 130 L272 116 L288 150 L290 270 L268 286 L246 274 L222 294 L200 280 L178 294 L154 274 L132 286 Z",
  pumpkin: "M200 104 C228 84 262 98 272 116 C308 128 308 252 272 270 C254 290 224 292 200 282 C176 292 146 290 128 270 C92 252 92 128 128 116 C138 98 172 84 200 104 Z",
  skull: "M116 170 C116 104 150 82 200 82 C250 82 284 104 284 170 C284 206 270 222 254 232 L250 280 Q200 298 150 280 L146 232 C130 222 116 206 116 170 Z",
};

/** Forma de la cara de una persona: cambia de los ojos para abajo. */
const JAWS: Record<CharacterLook["jaw"], string> = {
  oval: HEADS.human,
  round: "M116 178 C116 106 150 84 200 84 C250 84 284 106 284 178 C290 246 250 288 200 288 C150 288 110 246 116 178 Z",
  square: "M118 175 C118 105 150 84 200 84 C250 84 282 105 282 175 L279 246 Q276 272 252 284 Q200 296 148 284 Q124 272 121 246 Z",
  heart: "M114 172 C112 104 150 84 200 84 C250 84 288 104 286 172 C286 224 252 266 222 288 Q200 302 178 288 C148 266 114 224 114 172 Z",
  long: "M122 175 C122 105 150 84 200 84 C250 84 278 105 278 175 C280 250 246 310 200 310 C154 310 120 250 122 175 Z",
  chubby: "M118 172 C118 104 150 84 200 84 C250 84 282 104 282 172 C308 226 276 292 200 292 C124 292 92 226 118 172 Z",
};

const SHORT = "M112 182 C100 92 154 64 204 66 C256 68 298 96 288 182 C282 146 266 126 236 122 C204 128 162 126 140 120 C124 136 116 158 112 182 Z";
const FRINGE = "M112 190 C106 108 150 68 200 68 C250 68 294 108 288 190 C276 152 240 134 212 100 C190 134 138 142 112 190 Z";

function HairBack({ look }: { look: CharacterLook }) {
  const fill = shade(look.hairColor, -0.22);
  switch (look.hair) {
    case "long":
      return <path fill={fill} d="M102 190 C92 82 150 56 200 56 C250 56 308 82 298 190 C300 250 316 300 320 356 C286 380 114 380 80 356 C84 300 100 250 102 190 Z" />;
    case "bob":
      return <path fill={fill} d="M102 190 C94 80 150 58 200 58 C250 58 306 80 298 190 L304 262 C286 288 262 286 252 262 H148 C138 286 114 288 96 262 Z" />;
    case "afro":
      return <circle cx="200" cy="146" r="122" fill={fill} />;
    case "curly":
      return (
        <g fill={fill}>
          {[[108, 176], [104, 214], [292, 176], [296, 214], [116, 134], [284, 134]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="27" />
          ))}
        </g>
      );
    case "bun":
      return <circle cx="200" cy="48" r="36" fill={fill} />;
    case "pigtails":
      return (
        <g fill={fill}>
          <path d="M116 150 C52 120 34 190 58 262 C70 286 88 270 92 246 C98 214 104 190 122 178 Z" />
          <path d="M284 150 C348 120 366 190 342 262 C330 286 312 270 308 246 C302 214 296 190 278 178 Z" />
        </g>
      );
    case "braids":
      return (
        <g fill={fill}>
          {[206, 244, 282, 320, 354].map((y, i) => (
            <g key={y}>
              <ellipse cx="102" cy={y} rx={21 - i * 2} ry="23" />
              <ellipse cx="298" cy={y} rx={21 - i * 2} ry="23" />
            </g>
          ))}
          <circle cx="102" cy="370" r="9" fill={look.accentColor} />
          <circle cx="298" cy="370" r="9" fill={look.accentColor} />
        </g>
      );
    default:
      return null;
  }
}

function HairFront({ look }: { look: CharacterLook }) {
  const fill = look.hairColor;
  switch (look.hair) {
    case "side":
      return <path fill={fill} d="M112 196 C96 96 146 54 208 58 C268 62 300 104 288 186 C284 160 276 142 262 128 C222 146 168 146 140 126 C134 152 124 176 112 196 Z" />;
    case "short":
    case "bun":
      return <path fill={fill} d={SHORT} />;
    case "afro":
      return <path fill={fill} d="M108 176 C98 90 154 60 200 60 C246 60 302 90 292 176 C280 140 250 122 200 122 C150 122 120 140 108 176 Z" />;
    case "quiff":
      return (
        <g>
          <path fill={fill} d="M112 184 C98 104 122 54 206 44 C268 36 306 78 288 184 C284 148 270 130 244 122 C206 134 162 128 138 118 C124 138 116 160 112 184 Z" />
          <path fill="none" stroke={shade(fill, 0.25)} strokeWidth="6" strokeLinecap="round" d="M146 96 C170 66 214 58 250 74" />
        </g>
      );
    case "long":
    case "bob":
    case "braids":
    case "pigtails":
      return <path fill={fill} d={FRINGE} />;
    case "curly":
      return (
        <g fill={fill}>
          {[[132, 108], [160, 84], [196, 74], [232, 82], [264, 106], [178, 108], [222, 108]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="27" />
          ))}
        </g>
      );
    case "spiky":
      return (
        <path
          fill={fill}
          strokeLinejoin="round"
          stroke={fill}
          strokeWidth="6"
          d="M114 178 L98 122 L134 124 L126 72 L166 96 L184 40 L208 88 L242 46 L248 98 L290 78 L276 126 L304 128 L287 178 C276 144 250 126 200 126 C150 126 124 144 114 178 Z"
        />
      );
    case "mohawk":
      return <path fill={fill} stroke={shade(fill, -0.25)} strokeWidth="4" d="M172 116 C156 62 170 12 206 0 C244 18 246 66 228 116 C210 106 190 106 172 116 Z" />;
    default:
      return null;
  }
}

function Ears({ look }: { look: CharacterLook }) {
  const skin = look.skin;
  const dark = shade(skin, -0.2);
  switch (look.species) {
    case "human":
      return (
        <g fill={skin} stroke={dark} strokeWidth="4">
          <ellipse cx="117" cy="194" rx="15" ry="23" />
          <ellipse cx="283" cy="194" rx="15" ry="23" />
        </g>
      );
    case "robot":
      return (
        <g>
          <rect x="94" y="164" width="24" height="52" rx="7" fill={dark} />
          <rect x="282" y="164" width="24" height="52" rx="7" fill={dark} />
          <path d="M200 94 V52" stroke={dark} strokeWidth="8" />
          <circle cx="200" cy="44" r="13" fill={look.accentColor} />
        </g>
      );
    case "alien":
      return (
        <g stroke={skin} strokeWidth="8" strokeLinecap="round" fill="none">
          <path d="M160 82 C150 50 138 38 122 32" />
          <path d="M240 82 C250 50 262 38 278 32" />
          <circle cx="120" cy="30" r="9" fill={look.accentColor} stroke="none" />
          <circle cx="280" cy="30" r="9" fill={look.accentColor} stroke="none" />
        </g>
      );
    case "cat":
      return (
        <g strokeLinejoin="round">
          <path d="M120 150 L116 54 L186 104 Z" fill={skin} stroke={skin} strokeWidth="8" />
          <path d="M280 150 L284 54 L214 104 Z" fill={skin} stroke={skin} strokeWidth="8" />
          <path d="M132 122 L130 78 L164 104 Z" fill="#f0a9a0" />
          <path d="M268 122 L270 78 L236 104 Z" fill="#f0a9a0" />
        </g>
      );
    case "dog":
      return (
        <g fill={dark}>
          <path d="M136 108 C92 96 74 150 86 214 C92 244 118 240 124 212 C128 180 132 150 152 122 Z" />
          <path d="M264 108 C308 96 326 150 314 214 C308 244 282 240 276 212 C272 180 268 150 248 122 Z" />
        </g>
      );
    case "bear":
      return (
        <g>
          {[126, 274].map((x) => (
            <g key={x}>
              <circle cx={x} cy="106" r="30" fill={skin} />
              <circle cx={x} cy="108" r="16" fill={dark} />
            </g>
          ))}
        </g>
      );
    case "bunny":
      return (
        <g>
          <path d="M150 118 C118 60 118 -30 144 -40 C172 -36 182 50 184 108 Z M250 118 C282 60 282 -30 256 -40 C228 -36 218 50 216 108 Z" fill={skin} />
          <path d="M154 96 C136 50 136 -8 146 -16 C160 -8 168 50 170 96 Z M246 96 C264 50 264 -8 254 -16 C240 -8 232 50 230 96 Z" fill="#f0a9a0" />
        </g>
      );
    case "pig":
      return <path d="M122 140 L98 84 Q142 76 172 106 Z M278 140 L302 84 Q258 76 228 106 Z" fill={dark} stroke={dark} strokeWidth="8" strokeLinejoin="round" />;
    case "frog":
      return (
        <g fill={skin}>
          <circle cx={162 - look.eyeGap} cy="142" r="38" />
          <circle cx={238 + look.eyeGap} cy="142" r="38" />
        </g>
      );
    case "monster":
      return <path d="M130 132 C96 118 90 82 100 58 C116 78 138 90 156 100 Z M270 132 C304 118 310 82 300 58 C284 78 262 90 244 100 Z" fill="#f3ead2" stroke="#c9b48c" strokeWidth="4" strokeLinejoin="round" />;
    case "pumpkin":
      return <path d="M190 104 C194 82 184 70 172 62 L190 50 C206 62 212 82 212 104 Z" fill="#5c7a3a" stroke="#3f5728" strokeWidth="4" strokeLinejoin="round" />;
    default:
      return null;
  }
}

/** Hocico, tripa clara o gajos: lo que va sobre la cabeza y bajo los rasgos. */
function Muzzle({ look }: { look: CharacterLook }) {
  const dark = shade(look.skin, -0.18);
  const light = shade(look.skin, 0.5);
  switch (look.species) {
    case "cat":
      return <ellipse cx="200" cy="246" rx="52" ry="32" fill={light} />;
    case "dog":
      return <path d="M200 96 C188 140 188 180 178 206 C146 212 140 270 200 278 C260 270 254 212 222 206 C212 180 212 140 200 96 Z" fill={light} />;
    case "bear":
      return <ellipse cx="200" cy="242" rx="50" ry="38" fill={light} />;
    case "bunny":
      return <g fill={light}><circle cx="180" cy="240" r="25" /><circle cx="220" cy="240" r="25" /></g>;
    case "frog":
      return <path d="M112 238 C130 282 270 282 288 238 C280 274 246 290 200 290 C154 290 120 274 112 238 Z" fill={light} />;
    case "monster":
      return <g fill={dark}><circle cx="136" cy="158" r="9" /><circle cx="262" cy="150" r="7" /><circle cx="272" cy="232" r="10" /><circle cx="130" cy="240" r="7" /></g>;
    case "pumpkin":
      return <path d="M200 106 V282 M160 104 C132 150 132 236 160 280 M240 104 C268 150 268 236 240 280" fill="none" stroke={dark} strokeWidth="6" strokeLinecap="round" />;
    case "skull":
      return <path d="M134 226 Q146 240 144 256 M266 226 Q254 240 256 256" stroke={dark} strokeWidth="6" fill="none" strokeLinecap="round" />;
    default:
      return null;
  }
}

function star(cx: number, cy: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    return `${(cx + Math.cos(a) * d).toFixed(1)},${(cy + Math.sin(a) * d).toFixed(1)}`;
  }).join(" ");
}

const HEART = "M0 14 C-26 -4 -16 -24 -3 -17 Q0 -14 0 -10 Q0 -14 3 -17 C16 -24 26 -4 0 14 Z";

function Eyes({ look }: { look: CharacterLook }) {
  const c = look.eyeColor;
  const smile = <path d="M-17 6 Q0 -18 17 6" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />;
  const one = (side: -1 | 1) => {
    switch (look.eyes) {
      case "happy":
        return smile;
      case "wink":
        if (side === 1) return <path d="M-17 2 Q0 12 17 -2" fill="none" stroke={INK} strokeWidth="8" strokeLinecap="round" />;
        break;
      case "dots":
        return (
          <g>
            <ellipse rx="10" ry="13" fill={c} />
            <circle cx="3" cy="-5" r="3.5" fill="#fff" />
          </g>
        );
      case "heart":
        return <path d={HEART} transform="scale(1.35) translate(0 3)" fill="#e2445c" stroke="#8f1d33" strokeWidth="2" />;
      case "star":
        return <polygon points={star(0, 0, 23)} fill={look.accentColor} stroke={INK} strokeWidth="3" strokeLinejoin="round" />;
      case "glow":
        return (
          <g>
            <circle r="23" fill={INK} />
            <circle r="19" fill={c} opacity="0.35" />
            <circle r="13" fill={c} />
            <circle cx="4" cy="-5" r="3.5" fill="#fff" />
          </g>
        );
      case "sleepy":
        return (
          <g>
            <ellipse cy="2" rx="18" ry="15" fill="#fff" />
            <circle cy="7" r="9" fill={c} />
            <path d="M-20 2 Q0 -22 20 2 Z" fill={shade(look.skin, -0.18)} />
          </g>
        );
    }
    // Los ojos del alien van enteros del color elegido.
    if (look.species === "alien") {
      return (
        <g transform={`rotate(${side * -24})`}>
          <ellipse rx="19" ry="30" fill={c} />
          <ellipse cx="-6" cy="-13" rx="6" ry="8" fill="#fff" opacity="0.85" />
        </g>
      );
    }
    return (
      <g>
        <ellipse rx="19" ry="21" fill="#fff" />
        <circle cy="1" r="12.5" fill={c} />
        <circle cy="1" r="6.5" fill={INK} />
        <circle cx="5" cy="-5" r="4.2" fill="#fff" />
        <circle cx="-4" cy="6" r="2" fill="#fff" opacity="0.8" />
        {look.eyes === "lashes" && (
          <g transform={`scale(${side} 1)`} fill="none" stroke={INK} strokeLinecap="round">
            <path d="M-20 -6 Q-2 -29 20 -7" strokeWidth="6" />
            <path d="M19 -8 L30 -17 M13 -16 L21 -27 M4 -21 L8 -32" strokeWidth="4.5" />
          </g>
        )}
      </g>
    );
  };
  const x = 38 + look.eyeGap;
  const y = look.species === "frog" ? 146 : 190;
  return (
    <g className="puppet-eyes">
      <g transform={`translate(${200 - x} ${y}) scale(${look.eyeSize})`}>{one(-1)}</g>
      <g transform={`translate(${200 + x} ${y}) scale(${look.eyeSize})`}>{one(1)}</g>
    </g>
  );
}

function Brows({ look }: { look: CharacterLook }) {
  // Altura por fuera, en medio y por dentro de cada ceja.
  const y = { none: null, flat: [158, 152, 156], raised: [154, 124, 144], angry: [146, 154, 168], worried: [166, 150, 146] }[look.brows];
  if (!y) return null;
  const [out, mid, inner] = y;
  return (
    <g
      stroke={look.hair === "none" ? shade(look.skin, -0.55) : shade(look.hairColor, -0.15)}
      strokeWidth="9"
      strokeLinecap="round"
      className="puppet-brows"
    >
      <path d={`M140 ${out} Q162 ${mid} 182 ${inner}`} fill="none" />
      <path d={`M260 ${out} Q238 ${mid} 218 ${inner}`} fill="none" />
    </g>
  );
}

function Nose({ look }: { look: CharacterLook }) {
  const dark = shade(look.skin, -0.25);
  if (look.species === "cat") {
    return (
      <g>
        <path d="M188 214 H212 L200 228 Z" fill="#e58a86" stroke="#e58a86" strokeWidth="4" strokeLinejoin="round" />
        <g stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity="0.8">
          <path d="M150 226 L92 216 M150 236 L94 242 M250 226 L308 216 M250 236 L306 242" />
        </g>
      </g>
    );
  }
  if (look.species === "dog" || look.species === "bear") return <path d="M178 212 Q200 198 222 212 Q218 230 200 234 Q182 230 178 212 Z" fill={INK} />;
  if (look.species === "bunny") return <path d="M190 212 H210 L200 224 Z" fill="#e58a86" stroke="#e58a86" strokeWidth="5" strokeLinejoin="round" />;
  if (look.species === "pig") {
    return (
      <g>
        <ellipse cx="200" cy="218" rx="32" ry="20" fill={shade(look.skin, -0.12)} stroke={dark} strokeWidth="4" />
        <ellipse cx="189" cy="218" rx="5" ry="8" fill={dark} />
        <ellipse cx="211" cy="218" rx="5" ry="8" fill={dark} />
      </g>
    );
  }
  if (look.species === "frog") return <path d="M190 212 v3 M210 212 v3" stroke={dark} strokeWidth="6" strokeLinecap="round" />;
  if (look.species === "pumpkin") return <path d="M200 206 L186 230 H214 Z" fill={INK} />;
  if (look.species === "skull") return <path d="M200 208 L188 232 L200 227 L212 232 Z" fill={INK} />;
  if (look.species === "alien") return <path d="M194 222 v4 M206 222 v4" stroke={dark} strokeWidth="5" strokeLinecap="round" />;
  if (look.species === "robot") return <path d="M200 212 L191 228 H209 Z" fill={dark} />;
  const line = { fill: "none", stroke: dark, strokeWidth: 6, strokeLinecap: "round" } as const;
  if (look.nose === "small") return <path d="M193 222 Q200 229 207 222" {...line} />;
  if (look.nose === "big") return <ellipse cx="200" cy="216" rx="17" ry="15" fill={shade(look.skin, -0.1)} stroke={dark} strokeWidth="4" />;
  if (look.nose === "pointy") return <path d="M200 192 L184 226 L206 224" strokeLinejoin="round" {...line} />;
  return <path d="M200 196 C196 212 188 220 194 226 C198 230 206 229 210 225" fill="none" stroke={dark} strokeWidth="6" strokeLinecap="round" />;
}

const OPEN: Record<Exclude<Mouth, 0>, [number, number]> = { 1: [20, 7], 2: [23, 13], 3: [25, 20], 4: [13, 16] };

function MouthShape({ look, mouth, clip }: { look: CharacterLook; mouth: Mouth; clip: string }) {
  if (look.species === "robot") {
    const h = [6, 14, 22, 30, 26][mouth];
    return (
      <g>
        <rect x="156" y="238" width="88" height="34" rx="8" fill={INK} />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const tall = Math.max(4, h * (i % 2 ? 1 : 0.65));
          return <rect key={i} x={163 + i * 13} y={255 - tall / 2} width="8" height={tall} rx="2" fill={look.eyeColor} />;
        })}
      </g>
    );
  }
  if (mouth === 0) {
    return look.species === "skull" ? (
      <path d="M160 256 H240 M174 247 V265 M192 247 V265 M210 247 V265 M228 247 V265" stroke={INK} strokeWidth="5" strokeLinecap="round" />
    ) : look.extras.includes("lips") ? (
      <g>
        <path d="M170 250 Q186 238 200 245 Q214 238 230 250 Q200 278 170 250 Z" fill="#c9304a" />
        <path d="M174 250 Q200 258 226 250" fill="none" stroke="#7a1528" strokeWidth="3" strokeLinecap="round" />
      </g>
    ) : (
      <path d="M174 248 Q200 266 226 248" fill="none" stroke={INK} strokeWidth="7" strokeLinecap="round" />
    );
  }
  const [rx, ry] = OPEN[mouth];
  return (
    <g>
      <clipPath id={clip}>
        <ellipse cx="200" cy="255" rx={rx} ry={ry} />
      </clipPath>
      <ellipse cx="200" cy="255" rx={rx + 2} ry={ry + 2} fill="#4a1218" stroke={look.extras.includes("lips") ? "#c9304a" : "none"} strokeWidth="6" />
      <g clipPath={`url(#${clip})`}>
        <rect x="170" y={255 - ry - 2} width="60" height="8" fill="#fff" />
        <ellipse cx="200" cy={255 + ry} rx={rx * 0.75} ry={ry * 0.55} fill="#e0676a" />
        {look.species === "skull" && <rect x="170" y={255 + ry - 7} width="60" height="10" fill="#fff" />}
      </g>
    </g>
  );
}

function Beard({ look, back }: { look: CharacterLook; back: boolean }) {
  const fill = look.hair === "none" ? shade(look.skin, -0.6) : look.hairColor;
  if (back) {
    if (look.beard === "full") {
      return <path fill={fill} d="M119 206 C132 226 150 230 172 230 C190 226 210 226 228 230 C250 230 268 226 281 206 C282 270 246 316 200 316 C154 316 118 270 119 206 Z" />;
    }
    if (look.beard === "goatee") return <path fill={fill} d="M176 270 C188 282 212 282 224 270 C224 300 212 318 200 318 C188 318 176 300 176 270 Z" />;
    return null;
  }
  if (look.beard === "moustache") return <path fill={fill} d="M200 230 C186 224 166 230 156 242 C172 244 190 242 200 238 C210 242 228 244 244 242 C234 230 214 224 200 230 Z" />;
  if (look.beard === "handlebar") {
    return <path fill={fill} d="M200 230 C178 222 156 240 146 238 C136 236 136 222 144 218 C126 216 122 240 138 250 C160 260 188 246 200 240 C212 246 240 260 262 250 C278 240 274 216 256 218 C264 222 264 236 254 238 C244 240 222 222 200 230 Z" />;
  }
  return null;
}

function Glasses({ look }: { look: CharacterLook }) {
  const c = look.accentColor;
  switch (look.glasses) {
    case "round":
      return (
        <g fill="#ffffff22" stroke={c} strokeWidth="7">
          <circle cx="162" cy="190" r="31" />
          <circle cx="238" cy="190" r="31" />
          <path d="M193 188 Q200 182 207 188 M131 186 L116 180 M269 186 L284 180" fill="none" />
        </g>
      );
    case "square":
      return (
        <g fill="#ffffff22" stroke={c} strokeWidth="7">
          <rect x="130" y="166" width="62" height="48" rx="8" />
          <rect x="208" y="166" width="62" height="48" rx="8" />
          <path d="M192 186 H208 M130 184 L116 180 M270 184 L284 180" fill="none" />
        </g>
      );
    case "sun":
      return (
        <g>
          <path d="M126 166 H194 L190 204 Q160 224 134 204 Z M206 166 H274 L266 204 Q240 224 210 204 Z" fill="#11161a" stroke={c} strokeWidth="5" strokeLinejoin="round" />
          <path d="M192 174 H208 M126 172 L114 178 M274 172 L286 178" stroke={c} strokeWidth="6" />
          <path d="M142 176 L158 200 M222 176 L238 200" stroke="#fff" strokeWidth="6" opacity="0.35" strokeLinecap="round" />
        </g>
      );
    case "heart":
      return (
        <g fill="#e2445c" fillOpacity="0.75" stroke={c} strokeWidth="3">
          <path d={HEART} transform="translate(162 194) scale(2)" />
          <path d={HEART} transform="translate(238 194) scale(2)" />
          <path d="M192 180 H208" strokeWidth="7" />
        </g>
      );
    case "monocle":
      return (
        <g fill="none" stroke={c}>
          <circle cx="238" cy="190" r="32" fill="#ffffff22" strokeWidth="7" />
          <path d="M264 210 C292 250 276 300 268 340" strokeWidth="3" />
        </g>
      );
    case "patch":
      return (
        <g>
          <path d="M116 138 L286 196" stroke={INK} strokeWidth="7" />
          <path d="M210 168 Q240 156 268 176 Q266 218 238 220 Q210 216 210 168 Z" fill={INK} />
        </g>
      );
    default:
      return null;
  }
}

function Hat({ look }: { look: CharacterLook }) {
  const c = look.hatColor;
  const dark = shade(c, -0.25);
  const trim = look.accentColor;
  switch (look.hat) {
    case "top":
      return (
        <g>
          <path d="M146 98 L138 -8 H262 L254 98 Z" fill={c} />
          <path d="M144 72 H256 L254 98 H146 Z" fill={trim} />
          <ellipse cx="200" cy="102" rx="100" ry="16" fill={c} />
        </g>
      );
    case "crown":
      return (
        <g>
          <path d="M132 108 L122 34 L160 70 L200 16 L240 70 L278 34 L268 108 Z" fill={c} stroke={dark} strokeWidth="5" strokeLinejoin="round" />
          <circle cx="200" cy="82" r="9" fill="#d8434e" />
          <circle cx="160" cy="88" r="6" fill="#4aa3c7" />
          <circle cx="240" cy="88" r="6" fill="#4aa3c7" />
        </g>
      );
    case "cap":
      return (
        <g>
          <path d="M116 122 C116 62 154 46 200 46 C246 46 284 62 284 122 Z" fill={c} />
          <path d="M196 110 C240 104 312 108 336 128 C310 138 240 132 196 126 Z" fill={dark} />
          <circle cx="200" cy="46" r="7" fill={dark} />
        </g>
      );
    case "party":
      return (
        <g>
          <path d="M150 104 L200 -8 L250 104 Q200 118 150 104 Z" fill={c} />
          <path d="M184 28 L214 24 M168 64 L230 56 M156 92 L246 84" stroke="#fff" strokeWidth="8" opacity="0.8" />
          <circle cx="200" cy="-6" r="13" fill="#fff" />
        </g>
      );
    case "halo":
      return <ellipse cx="200" cy="34" rx="66" ry="16" fill="none" stroke="#ffdf80" strokeWidth="11" />;
    case "horns":
      return (
        <g fill={c}>
          <path d="M136 116 C108 92 104 54 118 28 C124 62 146 78 168 92 Z" />
          <path d="M264 116 C292 92 296 54 282 28 C276 62 254 78 232 92 Z" />
        </g>
      );
    case "santa":
      return (
        <g>
          <path d="M122 104 C130 30 190 0 250 14 C300 26 318 74 316 116 C296 92 280 82 268 104 Z" fill={c} />
          <circle cx="316" cy="124" r="18" fill="#fff" />
          <rect x="106" y="92" width="188" height="32" rx="16" fill="#fff" />
        </g>
      );
    case "tiara":
      return (
        <g>
          <path d="M126 126 Q200 66 274 126 L262 104 L248 74 L228 86 L200 38 L172 86 L152 74 L138 104 Z" fill={c} stroke={dark} strokeWidth="4" strokeLinejoin="round" />
          <circle cx="200" cy="72" r="9" fill={trim} />
          <circle cx="164" cy="92" r="5.5" fill="#fff" />
          <circle cx="236" cy="92" r="5.5" fill="#fff" />
        </g>
      );
    case "cowboy":
      return (
        <g>
          <path d="M138 104 C134 40 156 14 184 26 Q200 36 216 26 C244 14 266 40 262 104 Z" fill={c} />
          <path d="M138 88 H262 V106 H138 Z" fill={trim} />
          <path d="M58 88 C84 118 316 118 342 88 C332 130 262 132 200 132 C138 132 68 130 58 88 Z" fill={dark} />
        </g>
      );
    case "beret":
      return (
        <g>
          <path d="M112 118 C78 86 110 40 190 40 C274 36 330 66 304 100 C292 116 250 112 200 112 C160 112 130 114 112 118 Z" fill={c} />
          <path d="M196 42 L202 24" stroke={dark} strokeWidth="8" strokeLinecap="round" />
        </g>
      );
    case "wizard":
      return (
        <g>
          <path d="M136 108 C158 50 170 10 226 -44 C222 6 246 60 264 108 Z" fill={c} />
          <ellipse cx="200" cy="112" rx="112" ry="19" fill={dark} />
          <polygon points={star(190, 74, 14)} fill={trim} />
          <polygon points={star(224, 38, 9)} fill={trim} />
        </g>
      );
    case "chef":
      return (
        <g fill="#fff" stroke="#d5dadd" strokeWidth="4">
          <path d="M140 74 C92 66 104 2 154 18 C168 -20 232 -20 246 18 C296 2 308 66 260 74 Z" />
          <path d="M138 70 H262 V116 H138 Z" />
        </g>
      );
    case "grad":
      return (
        <g>
          <path d="M136 66 H264 V112 Q200 128 136 112 Z" fill={dark} />
          <path d="M200 16 L322 58 L200 100 L78 58 Z" fill={c} />
          <path d="M200 58 L300 74 V120" fill="none" stroke={trim} strokeWidth="5" />
          <circle cx="300" cy="126" r="9" fill={trim} />
        </g>
      );
    case "viking":
      return (
        <g>
          <path d="M126 96 C74 92 56 52 64 14 C82 48 104 58 134 64 Z M274 96 C326 92 344 52 336 14 C318 48 296 58 266 64 Z" fill="#f3ead2" />
          <path d="M118 118 C118 58 154 40 200 40 C246 40 282 58 282 118 Z" fill={c} />
          <path d="M114 104 H286 V124 H114 Z M190 40 H210 V124 H190 Z" fill={trim} />
        </g>
      );
    case "laurel":
      return (
        <g fill={c}>
          {[0, 1, 2, 3, 4].flatMap((i) =>
            [-1, 1].map((side) => {
              const x = 200 + side * (92 - i * 19);
              const y = 146 - i * 17 + i * i * 0.6;
              return <ellipse key={`${i}${side}`} cx={x} cy={y} rx="9" ry="19" transform={`rotate(${side * (-24 - i * 15)} ${x} ${y})`} />;
            }),
          )}
        </g>
      );
    case "pirate":
      return (
        <g>
          <path d="M84 116 C92 60 140 20 200 14 C260 20 308 60 316 116 C280 92 240 88 200 88 C160 88 120 92 84 116 Z" fill={c} stroke={trim} strokeWidth="6" strokeLinejoin="round" />
          <circle cx="200" cy="50" r="15" fill="#fff" />
          <path d="M192 62 h16 v9 h-16 Z" fill="#fff" />
          <circle cx="194" cy="50" r="4" fill={INK} />
          <circle cx="206" cy="50" r="4" fill={INK} />
        </g>
      );
    case "sombrero":
      return (
        <g>
          <path d="M150 104 C152 40 176 -6 200 -6 C224 -6 248 40 250 104 Z" fill={c} />
          <path d="M150 88 L164 74 L178 88 L192 74 L206 88 L220 74 L234 88 L248 76" fill="none" stroke={trim} strokeWidth="7" strokeLinejoin="round" />
          <path d="M30 74 C50 112 130 110 200 110 C270 110 350 112 370 74 C376 124 290 142 200 142 C110 142 24 124 30 74 Z" fill={dark} />
          <path d="M44 100 C100 134 300 134 356 100" fill="none" stroke={trim} strokeWidth="6" strokeDasharray="4 13" strokeLinecap="round" />
        </g>
      );
    case "bucket":
      return (
        <g>
          <path d="M136 106 L150 46 Q200 34 250 46 L264 106 Z" fill={c} />
          <path d="M134 102 H266 L302 140 Q200 122 98 140 Z" fill={dark} />
        </g>
      );
    case "helmet":
      return (
        <g>
          <path d="M116 120 C116 58 154 34 200 34 C246 34 284 58 284 120 Z" fill={c} />
          <path d="M184 34 H216 V116 H184 Z" fill={shade(c, 0.3)} />
          <rect x="98" y="110" width="204" height="18" rx="9" fill={dark} />
        </g>
      );
    case "detective":
      return (
        <g>
          <path d="M122 114 C118 54 160 32 200 32 C240 32 282 54 278 114 Z" fill={c} />
          <path d="M160 36 V112 M200 32 V112 M240 36 V112 M124 82 H276" stroke={dark} strokeWidth="5" opacity="0.7" />
          <path d="M122 106 C90 108 76 126 74 140 C110 136 140 128 164 118 Z M278 106 C310 108 324 126 326 140 C290 136 260 128 236 118 Z" fill={dark} />
          <circle cx="200" cy="32" r="8" fill={trim} />
        </g>
      );
    case "flowers":
      return (
        <g>
          <path d="M118 134 C140 92 260 92 282 134" fill="none" stroke="#4d8a4a" strokeWidth="10" />
          {[[120, 132], [144, 108], [172, 94], [200, 90], [228, 94], [256, 108], [280, 132]].map(([x, y], i) => (
            <g key={x}>
              {[0, 72, 144, 216, 288].map((r) => (
                <circle key={r} cx={x} cy={y - 10} r="9" fill={[c, "#fff4ea", trim][i % 3]} transform={`rotate(${r} ${x} ${y})`} />
              ))}
              <circle cx={x} cy={y} r="6" fill="#ffd84d" />
            </g>
          ))}
        </g>
      );
    case "unicorn":
      return (
        <g>
          <path d="M178 92 L206 -44 L226 92 Q202 102 178 92 Z" fill="#fbf0c8" stroke="#d9b75a" strokeWidth="4" strokeLinejoin="round" />
          <path d="M184 66 L222 54 M189 40 L217 28 M195 14 L212 4" stroke="#d9b75a" strokeWidth="6" strokeLinecap="round" />
          <path d="M146 104 C132 84 134 62 140 50 C156 62 168 78 170 96 Z M254 104 C268 84 266 62 260 50 C244 62 232 78 230 96 Z" fill={c} />
        </g>
      );
    case "bunnyears":
      return (
        <g>
          <path d="M154 100 C126 50 126 -34 148 -42 C174 -36 182 40 184 92 Z M246 100 C274 50 274 -34 252 -42 C226 -36 218 40 216 92 Z" fill="#fff" stroke="#d5dadd" strokeWidth="3" />
          <path d="M158 80 C142 40 142 -10 150 -18 C162 -10 168 40 170 80 Z M242 80 C258 40 258 -10 250 -18 C238 -10 232 40 230 80 Z" fill="#f3a9b4" />
          <path d="M116 150 C122 74 278 74 284 150" fill="none" stroke={c} strokeWidth="10" />
        </g>
      );
    case "antlers":
      return (
        <g>
          <path d="M160 94 C144 60 122 44 104 14 M134 54 C112 56 98 50 86 40 M148 72 C154 46 150 30 146 10 M240 94 C256 60 278 44 296 14 M266 54 C288 56 302 50 314 40 M252 72 C246 46 250 30 254 10" fill="none" stroke="#8a5a34" strokeWidth="13" strokeLinecap="round" />
          <path d="M116 150 C122 74 278 74 284 150" fill="none" stroke={c} strokeWidth="10" />
        </g>
      );
    case "propeller":
      return (
        <g>
          <path d="M116 122 C116 62 154 46 200 46 C246 46 284 62 284 122 Z" fill={c} />
          <path d="M168 122 C164 80 180 50 200 46 C220 50 236 80 232 122 Z" fill={trim} />
          <path d="M200 46 V22" stroke={INK} strokeWidth="6" />
          <path d="M200 22 C176 0 144 6 138 18 C150 32 180 30 200 22 C224 44 256 38 262 26 C250 12 220 14 200 22 Z" fill="#4aa3c7" />
          <path d="M112 114 H288 V128 H112 Z" fill={dark} />
        </g>
      );
    default:
      return null;
  }
}

const BUILDS: Record<CharacterLook["build"], string> = {
  normal: "M48 500 C48 384 112 340 168 326 Q200 346 232 326 C288 340 352 384 352 500 Z",
  slim: "M82 500 C80 400 122 342 168 326 Q200 346 232 326 C278 342 320 400 318 500 Z",
  strong: "M62 500 C28 440 22 364 92 344 C124 338 150 332 168 326 Q200 346 232 326 C250 332 276 338 308 344 C378 364 372 440 338 500 Z",
  curvy: "M60 500 C88 470 82 446 74 414 C74 366 124 342 168 326 Q200 346 232 326 C276 342 326 366 326 414 C318 446 312 470 340 500 Z",
  round: "M18 500 C4 404 94 346 168 326 Q200 346 232 326 C306 346 396 404 382 500 Z",
  pear: "M20 500 C56 450 104 350 168 326 Q200 346 232 326 C296 350 344 450 380 500 Z",
};
const SPARKLES = [[96, 440], [128, 392], [150, 450], [176, 400], [204, 446], [236, 404], [262, 456], [286, 400], [318, 446], [112, 480], [186, 486], [246, 486], [300, 484]];

/** Dibujo que se repite en la tela. */
function Fabric({ id, look }: { id: string; look: CharacterLook }) {
  const c = look.patternColor;
  const tile = (w: number, h: number, art: React.ReactNode) => (
    <pattern id={id} width={w} height={h} patternUnits="userSpaceOnUse">
      {art}
    </pattern>
  );
  switch (look.pattern) {
    case "stripes":
      return tile(44, 44, <rect width="44" height="22" fill={c} />);
    case "pin":
      return tile(20, 20, <rect x="8" width="3" height="20" fill={c} />);
    case "dots":
      return tile(40, 40, <g fill={c}><circle cx="10" cy="10" r="7" /><circle cx="30" cy="30" r="7" /></g>);
    case "checks":
      return tile(48, 48, <g fill={c}><rect width="24" height="48" opacity="0.5" /><rect width="48" height="24" opacity="0.5" /></g>);
    case "stars":
      return tile(54, 54, <g fill={c}><polygon points={star(14, 15, 10)} /><polygon points={star(41, 41, 10)} /></g>);
    case "hearts":
      return tile(50, 50, <g fill={c}><path d={HEART} transform="translate(13 15) scale(0.6)" /><path d={HEART} transform="translate(38 40) scale(0.6)" /></g>);
    case "zigzag":
      return tile(40, 34, <path d="M0 22 L10 8 L20 22 L30 8 L40 22" fill="none" stroke={c} strokeWidth="7" />);
    case "leopard":
      return tile(64, 60, <g fill="none" stroke={c} strokeWidth="7" strokeLinecap="round"><path d="M12 22 A10 10 0 1 1 26 26" /><path d="M44 50 A9 9 0 1 1 56 40" /><path d="M50 14 h5 M10 50 h4" /></g>);
    case "camo":
      return tile(90, 80, <g fill={c}><path d="M6 14 C24 -2 44 10 40 26 C32 40 12 34 6 14 Z" /><path d="M54 46 C72 34 92 46 80 62 C68 76 46 66 54 46 Z" /><path d="M20 58 C30 50 40 60 32 68 C24 74 12 68 20 58 Z" opacity="0.6" /></g>);
    default:
      return null;
  }
}

/** Texto, emoji, foto o logo estampado en la ropa. */
function Print({ look, uid }: { look: CharacterLook; uid: string }) {
  // En prendas abiertas, pequeño y a un lado; en las demás, en el pecho.
  const side = ["suit", "tuxedo", "shirt", "leather", "kimono", "chef", "robe", "mariachi", "tracksuit", "puffer"].includes(look.outfit);
  const x = side ? 108 : 200;
  const y = side ? 436 : 430;
  const size = side ? 44 : 92;
  if (look.printImage) {
    return (
      <g>
        <clipPath id={`logo-${uid}`}>
          <rect x={x - size / 2} y={y - size / 2} width={size} height={size} rx={size * 0.16} />
        </clipPath>
        <image
          href={imageUrl(look.printImage)}
          x={x - size / 2}
          y={y - size / 2}
          width={size}
          height={size}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#logo-${uid})`}
        />
      </g>
    );
  }
  const text = look.printText.trim();
  if (!text) return null;
  const letters = [...text].length;
  const font = Math.min(size * 0.8, (size * 2) / (letters * 0.68));
  return (
    <text
      x={x}
      y={y}
      textAnchor="middle"
      dominantBaseline="central"
      fontSize={font}
      fontWeight="800"
      fontFamily="system-ui, sans-serif"
      fill={look.accentColor}
      stroke={shade(look.outfitColor, -0.45)}
      strokeWidth={font * 0.1}
      paintOrder="stroke"
    >
      {text}
    </text>
  );
}

function Outfit({ look, uid }: { look: CharacterLook; uid: string }) {
  const c = look.outfitColor;
  const a = look.accentColor;
  const dark = shade(c, -0.25);
  const cloth = `tela-${uid}`;
  const own = look.printText.trim() !== "" || look.printImage !== null;
  const torso = BUILDS[look.build];
  const clip = `url(#torso-${uid})`;
  const body = (d = torso) => (
    <g>
      <defs>
        <clipPath id={`torso-${uid}`}>
          <path d={torso} />
        </clipPath>
        <Fabric id={cloth} look={look} />
      </defs>
      <path d={d} fill={c} />
      {look.pattern !== "none" && <path d={d} fill={`url(#${cloth})`} />}
      {/* Pliegues de las mangas: dan volumen. */}
      <path d="M106 500 C104 462 108 436 118 416 M294 500 C296 462 292 436 282 416" fill="none" stroke={dark} strokeWidth="5" strokeLinecap="round" opacity="0.7" />
    </g>
  );
  const print = <Print look={look} uid={uid} />;
  const buttons = (ys: number[], x = 200) => ys.map((y) => <circle key={y} cx={x} cy={y} r="5" fill={a} />);
  switch (look.outfit) {
    case "suit":
    case "tuxedo":
      return (
        <g>
          {body()}
          <path d="M164 326 L200 474 L236 326 Q200 350 164 326 Z" fill="#fff" />
          {look.outfit === "suit" ? (
            <path d="M190 348 H210 L216 440 L200 464 L184 440 Z" fill={a} />
          ) : (
            <g>
              <path d="M200 350 L166 334 V368 Z M200 350 L234 334 V368 Z" fill={a} stroke={a} strokeWidth="5" strokeLinejoin="round" />
              <circle cx="200" cy="351" r="8" fill={shade(a, -0.25)} />
              <circle cx="200" cy="396" r="4" fill={INK} />
              <circle cx="200" cy="424" r="4" fill={INK} />
            </g>
          )}
          <path d="M164 324 L132 368 L152 384 L200 480 Z M236 324 L268 368 L248 384 L200 480 Z" fill={look.outfit === "tuxedo" ? shade(c, 0.18) : dark} />
          {print}
        </g>
      );
    case "shirt":
      return (
        <g>
          {body()}
          <path d="M200 350 V500" stroke={dark} strokeWidth="4" />
          <path d="M166 322 L150 356 L186 372 L200 348 L214 372 L250 356 L234 322 Q200 348 166 322 Z" fill={shade(c, 0.3)} stroke={dark} strokeWidth="4" strokeLinejoin="round" />
          {buttons([392, 428, 464])}
          {print}
        </g>
      );
    case "tee":
      return (
        <g>
          {body()}
          <path d="M160 330 Q200 372 240 330 Q200 350 160 330 Z" fill={look.skin} />
          <path d="M160 330 Q200 374 240 330" fill="none" stroke={a} strokeWidth="9" strokeLinecap="round" />
          {own ? print : <polygon points={star(200, 432, 38)} fill={a} />}
        </g>
      );
    case "jersey":
      return (
        <g>
          {body()}
          <path d="M82 384 C62 410 52 446 50 500 H76 C78 450 88 416 106 392 Z M318 384 C338 410 348 446 350 500 H324 C322 450 312 416 294 392 Z" fill={a} clipPath={clip} />
          <path d="M160 328 L200 376 L240 328 Q200 348 160 328 Z" fill={look.skin} stroke={a} strokeWidth="9" strokeLinejoin="round" />
          {own ? print : <text x="200" y="434" textAnchor="middle" dominantBaseline="central" fontSize="84" fontWeight="800" fontFamily="system-ui, sans-serif" fill={a}>10</text>}
        </g>
      );
    case "hoodie":
      return (
        <g>
          <path d="M126 350 C116 292 284 292 274 350 C254 378 146 378 126 350 Z" fill={dark} />
          {body()}
          <path d="M156 330 Q200 382 244 330" fill="none" stroke={dark} strokeWidth="14" strokeLinecap="round" />
          <path d="M182 360 V408 M218 360 V400" stroke={a} strokeWidth="6" strokeLinecap="round" />
          {print}
        </g>
      );
    case "sweater":
      return (
        <g>
          {body()}
          <path d="M154 336 Q200 372 246 336 L240 312 Q200 338 160 312 Z" fill={shade(c, 0.14)} stroke={dark} strokeWidth="4" />
          <path d="M26 412 L46 396 L66 412 L86 396 L106 412 L126 396 L146 412 L166 396 L186 412 L206 396 L226 412 L246 396 L266 412 L286 396 L306 412 L326 396 L346 412 L366 396" fill="none" stroke={a} strokeWidth="7" strokeLinejoin="round" clipPath={clip} />
          {own ? print : <path d="M16 470 H384" stroke={a} strokeWidth="7" strokeDasharray="3 13" strokeLinecap="round" clipPath={clip} />}
        </g>
      );
    case "gown":
      return (
        <g>
          <path d={torso} fill={look.skin} />
          {body("M92 500 C96 452 108 424 124 404 Q164 372 200 414 Q236 372 276 404 C292 424 304 452 308 500 Z")}
          <path d="M124 404 Q164 372 200 414 Q236 372 276 404" fill="none" stroke={a} strokeWidth="8" strokeLinecap="round" />
          <path d="M126 402 L146 336 M274 402 L254 336" stroke={c} strokeWidth="10" strokeLinecap="round" />
          {print}
        </g>
      );
    case "sequins":
      return (
        <g>
          {body()}
          <path d="M156 330 Q200 396 244 330 Q200 350 156 330 Z" fill={look.skin} />
          {SPARKLES.map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 3 ? 6 : 9} fill={i % 2 ? a : shade(c, 0.45)} className="puppet-sparkle" style={{ animationDelay: `${(i % 5) * -0.4}s` }} />
          ))}
          {print}
        </g>
      );
    case "leather":
      return (
        <g>
          {body()}
          <path d="M162 326 L196 500 H226 L238 326 Q200 350 162 326 Z" fill="#f4f1ec" />
          <path d="M162 322 L112 372 L150 402 L142 420 L196 500 Z M238 322 L288 372 L250 402 L258 420 L226 500 Z" fill={shade(c, 0.12)} stroke={shade(c, 0.4)} strokeWidth="3" strokeLinejoin="round" />
          <path d="M92 430 L124 450" stroke="#c8ced2" strokeWidth="6" strokeLinecap="round" />
          {print}
        </g>
      );
    case "kimono":
      return (
        <g>
          {body()}
          <path d="M158 324 L236 480 L256 470 L176 322 Z" fill="#fff" opacity="0.95" />
          <path d="M242 322 L150 480 L128 470 L222 324 Z" fill={a} />
          <path d="M10 474 H390 V500 H10 Z" fill={a} clipPath={clip} />
          {print}
        </g>
      );
    case "chef":
      return (
        <g>
          {body()}
          <path d="M156 326 Q200 356 244 326 L238 306 Q200 330 162 306 Z" fill={shade(c, 0.2)} stroke={dark} strokeWidth="4" />
          <path d="M150 352 L166 500 M250 352 L234 500" stroke={dark} strokeWidth="4" />
          {buttons([384, 420, 456], 172)}
          {buttons([384, 420, 456], 228)}
          {print}
        </g>
      );
    case "armor":
      return (
        <g>
          {body()}
          <path d="M160 338 Q200 366 240 338 L276 372 Q288 440 200 492 Q112 440 124 372 Z" fill={shade(c, 0.28)} stroke={dark} strokeWidth="6" strokeLinejoin="round" />
          <path d="M44 458 C40 392 84 352 130 356 C132 402 96 440 44 458 Z M356 458 C360 392 316 352 270 356 C268 402 304 440 356 458 Z" fill={shade(c, 0.4)} stroke={dark} strokeWidth="6" strokeLinejoin="round" />
          {own ? print : <circle cx="200" cy="416" r="21" fill={a} stroke={dark} strokeWidth="6" />}
          {[[72, 424], [104, 380], [328, 424], [296, 380]].map(([x, y]) => (
            <circle key={x} cx={x} cy={y} r="5" fill={dark} />
          ))}
        </g>
      );
    case "hero":
      return (
        <g>
          <path d="M150 326 C70 350 30 420 14 500 H386 C370 420 330 350 250 326 Z" fill={shade(a, -0.15)} />
          {body()}
          <path d="M148 398 H252 L200 482 Z" fill={a} stroke={shade(a, -0.35)} strokeWidth="6" strokeLinejoin="round" />
          {own ? (
            <g transform="translate(200 426) scale(0.62) translate(-200 -430)">{print}</g>
          ) : (
            <polygon points={star(200, 426, 18)} fill={c} />
          )}
          <path d="M140 338 Q200 382 260 338" fill="none" stroke={shade(a, -0.15)} strokeWidth="14" strokeLinecap="round" />
        </g>
      );
    case "puffer":
      return (
        <g>
          {body()}
          <path d="M10 392 Q200 412 390 392 M10 430 Q200 450 390 430 M10 468 Q200 488 390 468" fill="none" stroke={dark} strokeWidth="7" clipPath={clip} />
          <path d="M148 338 Q200 376 252 338 L246 300 Q200 330 154 300 Z" fill={shade(c, 0.18)} stroke={dark} strokeWidth="5" strokeLinejoin="round" />
          <path d="M200 356 V500" stroke={a} strokeWidth="6" />
          {print}
        </g>
      );
    case "robe":
      return (
        <g>
          {body()}
          <path d="M168 326 L200 440 L232 326 Q200 346 168 326 Z" fill={look.skin} />
          <path d="M160 322 L120 376 L190 500 H226 L200 440 Z M240 322 L280 376 L214 500 H194 L200 440 Z" fill={shade(c, 0.22)} stroke={dark} strokeWidth="4" strokeLinejoin="round" />
          <path d="M10 468 H390 V488 H10 Z" fill={a} clipPath={clip} />
          {print}
        </g>
      );
    case "astronaut":
      return (
        <g>
          {body()}
          <ellipse cx="200" cy="336" rx="70" ry="24" fill={shade(c, 0.4)} stroke={dark} strokeWidth="6" />
          <ellipse cx="200" cy="331" rx="50" ry="14" fill={dark} />
          <rect x="142" y="392" width="116" height="72" rx="12" fill={shade(c, 0.4)} stroke={dark} strokeWidth="5" />
          {own ? (
            <g transform="translate(200 428) scale(0.68) translate(-200 -430)">{print}</g>
          ) : (
            <g>
              <circle cx="166" cy="412" r="8" fill="#d8434e" />
              <circle cx="190" cy="412" r="8" fill="#ffd84d" />
              <circle cx="214" cy="412" r="8" fill="#5fb26a" />
              <path d="M160 442 H240" stroke={a} strokeWidth="9" strokeLinecap="round" />
            </g>
          )}
          <path d="M10 480 H390" stroke={a} strokeWidth="12" clipPath={clip} />
        </g>
      );
    case "mariachi":
      return (
        <g>
          {body()}
          <path d="M164 326 L186 500 H214 L236 326 Q200 350 164 326 Z" fill="#fff" />
          <path d="M200 356 L158 338 L166 386 Z M200 356 L242 338 L234 386 Z" fill="#c4392f" stroke="#8f1d1d" strokeWidth="4" strokeLinejoin="round" />
          <path d="M200 356 L180 420 L198 408 Z M200 356 L220 420 L202 408 Z" fill="#c4392f" />
          <path d="M148 336 C124 380 136 440 160 500 M252 336 C276 380 264 440 240 500" fill="none" stroke={a} strokeWidth="7" strokeDasharray="1 14" strokeLinecap="round" />
          <path d="M84 420 q14 -16 28 0 q-14 16 -28 0 M288 420 q14 -16 28 0 q-14 16 -28 0" fill="none" stroke={a} strokeWidth="5" />
          {print}
        </g>
      );
    case "overalls":
      return (
        <g>
          <path d={torso} fill="#f4f1ec" />
          <path d="M10 392 H390 M10 424 H390 M10 456 H390" stroke={a} strokeWidth="12" clipPath={clip} />
          {body("M136 396 H264 V452 C292 458 314 474 324 500 H76 C86 474 108 458 136 452 Z")}
          <path d="M146 404 L132 338 M254 404 L268 338" stroke={c} strokeWidth="18" />
          <circle cx="148" cy="410" r="8" fill={a} />
          <circle cx="252" cy="410" r="8" fill={a} />
          {own ? (
            <g transform="translate(200 440) scale(0.68) translate(-200 -430)">{print}</g>
          ) : (
            <rect x="170" y="426" width="60" height="42" rx="6" fill={dark} />
          )}
        </g>
      );
    case "tracksuit":
      return (
        <g>
          {body()}
          <path d="M104 350 C76 390 66 440 66 500 M118 344 C90 390 82 440 82 500 M296 350 C324 390 334 440 334 500 M282 344 C310 390 318 440 318 500" fill="none" stroke={a} strokeWidth="7" clipPath={clip} />
          <path d="M156 334 Q200 368 244 334 L240 306 Q200 332 160 306 Z" fill={shade(c, 0.12)} stroke={a} strokeWidth="6" strokeLinejoin="round" />
          <path d="M200 356 V500" stroke={dark} strokeWidth="6" />
          <path d="M200 372 v16" stroke={a} strokeWidth="8" strokeLinecap="round" />
          {print}
        </g>
      );
  }
}

/** Lo que va detrás del cuerpo: alas y capa. */
function BehindBody({ look }: { look: CharacterLook }) {
  const a = look.accentColor;
  const mirror = "translate(400 0) scale(-1 1)";
  const wing = (
    <g fill="#fbf7ee" stroke="#cfd6da" strokeWidth="4" strokeLinejoin="round">
      <path d="M150 400 C96 420 30 392 -8 300 C36 326 60 326 84 322 C40 306 8 268 0 214 C46 264 96 272 134 300 C160 326 166 372 150 400 Z" />
      <path d="M112 366 C76 360 52 346 36 330 M124 330 C96 322 70 306 54 288" fill="none" />
    </g>
  );
  const fairy = (
    <g fill={a} fillOpacity="0.45" stroke={shade(a, 0.4)} strokeWidth="4">
      <path d="M160 380 C70 370 -30 290 12 202 C74 176 150 280 160 380 Z" />
      <path d="M156 392 C90 388 14 424 34 480 C80 502 140 452 156 392 Z" />
    </g>
  );
  return (
    <g>
      {look.extras.includes("rays") && (
        <g fill={shade(a, 0.35)} opacity="0.5">
          {[-75, -50, -25, 0, 25, 50, 75].map((r) => (
            <path key={r} d="M200 330 L182 -50 H218 Z" transform={`rotate(${r} 200 330)`} />
          ))}
        </g>
      )}
      {look.extras.includes("flames") && (
        <g strokeLinejoin="round">
          <path d="M20 500 C-20 420 30 380 30 310 C60 340 66 370 70 390 C84 340 70 290 100 250 C120 290 126 310 130 340 H270 C274 310 280 290 300 250 C330 290 316 340 330 390 C334 370 340 340 370 310 C370 380 420 420 380 500 Z" fill="#e2502f" />
          <path d="M50 500 C30 440 58 410 60 370 C84 400 90 430 96 450 H304 C310 430 316 400 340 370 C342 410 370 440 350 500 Z" fill="#ffb52e" />
        </g>
      )}
      {look.extras.includes("jetpack") && (
        <g strokeLinejoin="round">
          {[70, 290].map((x) => (
            <g key={x}>
              <path d={`M${x} 330 Q${x + 20} 262 ${x + 40} 330 V500 H${x} Z`} fill="#aeb9c0" stroke="#66737b" strokeWidth="5" />
              <path d={`M${x} 336 H${x + 40}`} stroke={a} strokeWidth="12" />
            </g>
          ))}
        </g>
      )}
      {look.extras.includes("backpack") && <path d="M84 500 V360 C84 306 130 296 200 296 C270 296 316 306 316 360 V500 Z" fill={shade(a, -0.1)} stroke={shade(a, -0.4)} strokeWidth="5" />}
      {look.extras.includes("foxtail") && (
        <g>
          <path d="M80 500 C-30 470 -30 340 30 260 C34 310 60 330 84 360 C120 410 110 460 120 500 Z" fill="#e0813a" />
          <path d="M30 260 C6 294 -4 322 -6 350 C20 336 44 340 66 340 C48 320 34 300 30 260 Z" fill="#fff4e6" />
        </g>
      )}
      {look.extras.includes("cape") && <path d="M148 326 C70 352 24 424 4 500 H396 C376 424 330 352 252 326 Z" fill={shade(a, -0.2)} stroke={shade(a, -0.4)} strokeWidth="4" />}
      {look.extras.includes("wings") && <g>{wing}<g transform={mirror}>{wing}</g></g>}
      {look.extras.includes("fairy") && <g>{fairy}<g transform={mirror}>{fairy}</g></g>}
    </g>
  );
}

/** Complementos sobre la ropa, de dentro a fuera. */
function BodyExtras({ look }: { look: CharacterLook }) {
  const has = (e: Extra) => look.extras.includes(e);
  const a = look.accentColor;
  const line = shade(a, -0.3);
  return (
    <g>
      {has("suspenders") && <path d="M138 342 L132 500 M262 342 L268 500" stroke={a} strokeWidth="13" />}
      {has("sash") && (
        <g>
          <path d="M98 356 L128 344 L318 478 L304 500 H284 Z" fill={a} stroke={line} strokeWidth="4" strokeLinejoin="round" />
          <polygon points={star(222, 430, 14)} fill="#fff" />
        </g>
      )}
      {has("tie") && <path d="M186 338 H214 L208 360 L220 446 L200 470 L180 446 L192 360 Z" fill={a} stroke={line} strokeWidth="3" strokeLinejoin="round" />}
      {has("chain") && <path d="M150 336 C156 400 180 420 200 420 C220 420 244 400 250 336" fill="none" stroke="#f0c14b" strokeWidth="9" strokeDasharray="11 5" />}
      {has("pearls") &&
        Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          return <circle key={i} cx={148 + t * 104} cy={334 + Math.sin(t * Math.PI) * 44} r="8.5" fill="#fbf6ee" stroke="#cfc6b8" strokeWidth="2" />;
        })}
      {has("medal") && (
        <g>
          <path d="M152 334 L196 420 L208 414 L172 328 Z M248 334 L204 420 L192 414 L228 328 Z" fill="#3f6fb5" />
          <circle cx="200" cy="438" r="27" fill="#f3bf3e" stroke="#b97f17" strokeWidth="5" />
          <polygon points={star(200, 438, 15)} fill="#fff4cf" />
        </g>
      )}
      {has("bowtie") && (
        <g fill={a} stroke={line} strokeWidth="4" strokeLinejoin="round">
          <path d="M200 346 L156 322 V372 Z M200 346 L244 322 V372 Z" />
          <circle cx="200" cy="347" r="10" />
        </g>
      )}
      {has("scarf") && (
        <g fill={a} stroke={line} strokeWidth="4" strokeLinejoin="round">
          <path d="M222 350 L252 452 L216 462 L198 356 Z" />
          <path d="M146 312 Q200 346 254 312 Q268 336 252 356 Q200 384 148 356 Q132 336 146 312 Z" />
        </g>
      )}
      {has("boa") && (
        <g fill={shade(a, 0.2)}>
          {[[72, 456], [76, 420], [92, 386], [120, 358], [152, 342], [184, 344], [216, 344], [248, 342], [280, 358], [308, 386], [322, 420], [326, 456]].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={i % 2 ? 24 : 27} fill={i % 2 ? a : shade(a, 0.25)} />
          ))}
        </g>
      )}
      {has("backpack") && <path d="M126 342 C112 390 110 440 116 500 M274 342 C288 390 290 440 284 500" fill="none" stroke={shade(a, -0.1)} strokeWidth="16" />}
      {has("bag") && (
        <g strokeLinejoin="round">
          <path d="M254 334 L110 452" stroke={line} strokeWidth="9" />
          <rect x="66" y="436" width="84" height="62" rx="12" fill={a} stroke={line} strokeWidth="4" />
          <path d="M66 456 Q108 482 150 456" fill="none" stroke={line} strokeWidth="4" />
        </g>
      )}
      {has("badge") && (
        <g>
          <path d="M158 330 L200 414 L242 330" fill="none" stroke={a} strokeWidth="7" />
          <rect x="170" y="412" width="60" height="74" rx="8" fill="#fff" stroke="#c4ccd1" strokeWidth="3" />
          <circle cx="200" cy="438" r="11" fill={look.skin} />
          <path d="M184 464 H216 M190 474 H210" stroke="#8b969c" strokeWidth="5" strokeLinecap="round" />
        </g>
      )}
      {has("lei") &&
        Array.from({ length: 11 }, (_, i) => {
          const t = i / 10;
          return <circle key={i} cx={138 + t * 124} cy={336 + Math.sin(t * Math.PI) * 76} r="15" fill={["#e2557f", "#ffd84d", "#fff4ea", a][i % 4]} stroke="#00000022" strokeWidth="3" />;
        })}
      {has("bandana") && (
        <g fill={a} stroke={line} strokeWidth="4" strokeLinejoin="round">
          <path d="M142 326 Q200 366 258 326 L200 422 Z" />
          <path d="M144 316 Q200 348 256 316 L260 334 Q200 372 140 334 Z" />
        </g>
      )}
      {has("chick") && (
        <g transform="translate(84 318)">
          <ellipse cx="0" cy="24" rx="27" ry="23" fill="#ffd84d" />
          <circle cx="4" cy="-8" r="19" fill="#ffd84d" />
          <circle cx="10" cy="-11" r="3.5" fill={INK} />
          <path d="M21 -10 L34 -5 L21 1 Z" fill="#e2853a" />
          <path d="M-14 18 Q-2 34 10 20" fill="none" stroke="#dba82a" strokeWidth="4" strokeLinecap="round" />
          <path d="M-6 46 v10 M6 46 v10" stroke="#e2853a" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {has("rose") && (
        <g>
          <path d="M262 402 L270 432" stroke="#4d8a4a" strokeWidth="6" strokeLinecap="round" />
          <circle cx="260" cy="390" r="16" fill="#cf2f45" />
          <path d="M252 390 Q260 378 268 390 Q260 402 254 394" fill="none" stroke="#8f1d33" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {has("pin") && (
        <g>
          <circle cx="136" cy="400" r="17" fill="#ffd84d" stroke={INK} strokeWidth="3" />
          <path d="M130 396 v2 M142 396 v2 M128 404 Q136 412 144 404" stroke={INK} strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </g>
      )}
      {has("parrot") && (
        <g transform="translate(74 334)">
          <path d="M-4 50 L-24 96 L0 84 Z" fill="#2f7fc1" />
          <ellipse cx="0" cy="24" rx="24" ry="36" fill="#d8392f" />
          <path d="M-20 12 C-30 40 -14 58 4 52 C0 36 -4 22 -20 12 Z" fill="#f0b92e" />
          <circle cx="4" cy="-14" r="21" fill="#d8392f" />
          <circle cx="10" cy="-17" r="8" fill="#fff" />
          <circle cx="12" cy="-17" r="4" fill={INK} />
          <path d="M22 -20 C40 -18 40 0 28 4 C28 -4 24 -6 20 -6 Z" fill="#3a3f45" />
        </g>
      )}
    </g>
  );
}

/** Pintura y marcas de la cara. */
function SkinExtras({ look }: { look: CharacterLook }) {
  const has = (e: Extra) => look.extras.includes(e);
  const strong = has("blush");
  return (
    <g>
      {(strong || look.species === "human") && (
        <g fill="#e2574c" opacity={strong ? 0.42 : 0.16}>
          <ellipse cx="142" cy="230" rx="19" ry="14" />
          <ellipse cx="258" cy="230" rx="19" ry="14" />
        </g>
      )}
      {has("freckles") && (
        <g fill={shade(look.skin, -0.35)}>
          {[[138, 222], [150, 230], [162, 222], [146, 240], [238, 222], [250, 230], [262, 222], [254, 240]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="3" />
          ))}
        </g>
      )}
      {has("tear") && <path d="M262 214 C274 232 274 246 262 246 C250 246 250 232 262 214 Z" fill="#7cc8ee" stroke="#4a9cc7" strokeWidth="3" />}
      {has("scar") && <path d="M252 214 L272 256 M250 228 L264 222 M256 242 L270 235" stroke={shade(look.skin, -0.42)} strokeWidth="4.5" strokeLinecap="round" />}
      {has("glitter") && (
        <g fill="#ffe27a" stroke="#c98f1e" strokeWidth="1.5">
          {[[134, 218, 7], [148, 226, 5], [160, 220, 6], [142, 236, 5], [266, 218, 7], [252, 226, 5], [240, 220, 6], [258, 236, 5]].map(([x, y, r]) => (
            <polygon key={`${x}-${y}`} points={star(x, y, r)} />
          ))}
        </g>
      )}
      {has("mole") && <circle cx="236" cy="240" r="4.5" fill={INK} />}
      {has("warpaint") && <path d="M132 218 L168 226 M132 232 L166 238 M268 218 L232 226 M268 232 L234 238" stroke={shade(look.accentColor, -0.35)} strokeWidth="8" strokeLinecap="round" />}
      {has("plaster") && (
        <g transform="translate(4 92) rotate(-24 254 138)">
          <rect x="230" y="128" width="48" height="19" rx="9" fill="#f3cf9e" stroke="#c99a62" strokeWidth="2.5" />
          <rect x="246" y="130" width="16" height="15" fill="#e3b57c" />
        </g>
      )}
    </g>
  );
}

/** Complementos de la cabeza, por encima del pelo. */
function HeadExtras({ look }: { look: CharacterLook }) {
  const has = (e: Extra) => look.extras.includes(e);
  const a = look.accentColor;
  const line = shade(a, -0.3);
  return (
    <g>
      {has("band") && <path d="M114 158 C120 128 280 128 286 158 L286 134 C268 104 132 104 114 134 Z" fill={a} stroke={line} strokeWidth="3" />}
      {has("earrings") && (
        <g fill={a} stroke={line} strokeWidth="2.5">
          <path d="M114 222 L103 242 L114 262 L125 242 Z M286 222 L275 242 L286 262 L297 242 Z" />
        </g>
      )}
      {has("hoops") && (
        <g fill="none" stroke="#f0c14b" strokeWidth="6">
          <circle cx="112" cy="238" r="19" />
          <circle cx="288" cy="238" r="19" />
        </g>
      )}
      {has("feather") && (
        <g>
          <path d="M282 136 C330 96 338 30 312 -10 C278 26 262 84 276 134 Z" fill={a} stroke={line} strokeWidth="4" strokeLinejoin="round" />
          <path d="M280 134 C296 92 306 50 310 6" fill="none" stroke={line} strokeWidth="4" />
        </g>
      )}
      {has("flower") && (
        <g transform="translate(274 122)">
          {[0, 72, 144, 216, 288].map((r) => (
            <ellipse key={r} cx="0" cy="-18" rx="12" ry="16" fill={a} stroke={line} strokeWidth="2.5" transform={`rotate(${r})`} />
          ))}
          <circle r="10" fill="#ffd84d" />
        </g>
      )}
      {has("bow") && (
        <g transform="translate(128 104) rotate(-18)" fill={a} stroke={line} strokeWidth="4" strokeLinejoin="round">
          <path d="M0 0 C-20 -34 -52 -30 -48 0 C-52 30 -20 34 0 0 Z M0 0 C20 -34 52 -30 48 0 C52 30 20 34 0 0 Z" />
          <circle r="11" />
        </g>
      )}
      {has("headphones") && (
        <g>
          <path d="M108 190 C96 30 304 30 292 190" fill="none" stroke="#2a2d33" strokeWidth="15" />
          <rect x="88" y="160" width="36" height="66" rx="17" fill={a} stroke={line} strokeWidth="4" />
          <rect x="276" y="160" width="36" height="66" rx="17" fill={a} stroke={line} strokeWidth="4" />
        </g>
      )}
      {has("butterfly") && (
        <g transform="translate(126 116) rotate(-20)" stroke={INK} strokeWidth="3">
          <path d="M0 0 C-14 -30 -44 -26 -36 -4 C-34 4 -14 6 0 0 Z M0 0 C14 -30 44 -26 36 -4 C34 4 14 6 0 0 Z" fill={a} />
          <path d="M0 0 C-20 4 -28 22 -14 24 C-6 24 0 12 0 0 Z M0 0 C20 4 28 22 14 24 C6 24 0 12 0 0 Z" fill={shade(a, 0.35)} />
          <path d="M0 -10 V18" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}
      {has("headset") && (
        <g fill="none" stroke="#2a2d33" strokeWidth="7" strokeLinecap="round">
          <path d="M116 200 C116 250 134 268 158 268" />
          <circle cx="116" cy="198" r="10" fill="#2a2d33" />
          <circle cx="162" cy="268" r="8" fill="#2a2d33" />
        </g>
      )}
    </g>
  );
}

/** Brazo y lo que lleva en la mano. */
function Hand({ look }: { look: CharacterLook }) {
  if (look.hand === "none") return null;
  const a = look.accentColor;
  const sleeve = look.outfit === "gown" ? shade(look.skin, -0.08) : shade(look.outfitColor, -0.14);
  const item = {
    mic: (
      <g>
        <path d="M282 396 L262 322" stroke="#2a2d33" strokeWidth="17" strokeLinecap="round" />
        <circle cx="257" cy="306" r="21" fill="#9aa4ab" />
        <path d="M240 300 L272 296 M242 314 L276 308 M252 287 L260 326" stroke="#5e686f" strokeWidth="3" />
      </g>
    ),
    trophy: (
      <g fill="#f3bf3e" stroke="#b97f17" strokeWidth="5" strokeLinejoin="round">
        <path d="M250 282 C222 280 224 324 256 326 M314 282 C342 280 340 324 308 326" fill="none" strokeWidth="8" />
        <path d="M246 266 H318 C320 318 304 342 282 346 C260 342 244 318 246 266 Z" />
        <path d="M274 344 H290 V384 H274 Z M258 384 H306 V402 H258 Z" />
        <polygon points={star(282, 300, 15)} fill="#fff4cf" stroke="none" />
      </g>
    ),
    envelope: (
      <g transform="rotate(-10 276 330)" stroke="#c9b48c" strokeWidth="4" strokeLinejoin="round">
        <rect x="222" y="292" width="108" height="76" rx="6" fill="#f8edd3" />
        <path d="M222 296 L276 338 L330 296" fill="none" />
        <circle cx="276" cy="334" r="13" fill="#c4392f" stroke="#8f1d1d" />
      </g>
    ),
    glass: (
      <g strokeLinejoin="round">
        <path d="M262 262 H302 L296 326 Q282 342 268 326 Z" fill="#ffffff44" stroke="#e8f2f5" strokeWidth="4" />
        <path d="M265 288 H299 L295 324 Q282 338 269 324 Z" fill="#f4cd62" />
        <path d="M282 338 V396" stroke="#e8f2f5" strokeWidth="6" />
        <circle cx="276" cy="304" r="3" fill="#fff" />
        <circle cx="288" cy="296" r="3" fill="#fff" />
      </g>
    ),
    bouquet: (
      <g>
        <path d="M282 410 L244 316 H322 Z" fill="#f3ead2" stroke="#c9b48c" strokeWidth="4" strokeLinejoin="round" />
        {[[252, 304, "#cf2f45"], [282, 288, a], [314, 304, "#d8668a"], [266, 322, "#ffd84d"], [300, 322, "#cf2f45"]].map(([x, y, c]) => (
          <circle key={`${x}`} cx={x} cy={y} r="19" fill={String(c)} stroke="#00000033" strokeWidth="3" />
        ))}
      </g>
    ),
    popcorn: (
      <g strokeLinejoin="round">
        {[[250, 292], [268, 278], [288, 274], [306, 284], [318, 296], [276, 292], [298, 294]].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="15" fill="#fff3c4" stroke="#e0c267" strokeWidth="3" />
        ))}
        <path d="M240 300 H328 L314 400 H254 Z" fill="#fff" stroke="#c4392f" strokeWidth="4" />
        <path d="M254 300 H270 L274 400 H262 Z M292 300 H308 L302 400 H290 Z" fill="#c4392f" />
      </g>
    ),
    beer: (
      <g strokeLinejoin="round">
        <path d="M312 306 C346 302 346 372 310 368" fill="none" stroke="#e8f2f5" strokeWidth="9" />
        <rect x="244" y="290" width="68" height="100" rx="9" fill="#f0b33a" stroke="#e8f2f5" strokeWidth="5" />
        <path d="M262 312 V372 M280 312 V372 M298 312 V372" stroke="#fff" strokeWidth="5" opacity="0.4" strokeLinecap="round" />
        <path d="M240 300 C232 276 254 268 262 278 C268 260 292 262 294 276 C308 266 324 280 314 300 Z" fill="#fff" />
      </g>
    ),
    coffee: (
      <g strokeLinejoin="round">
        <path d="M246 306 H314 L304 400 H256 Z" fill="#fff" stroke="#c4ccd1" strokeWidth="4" />
        <path d="M250 336 H310 L306 372 H254 Z" fill={a} />
        <path d="M240 292 H320 V308 H240 Z" fill="#5b3a26" />
        <path d="M268 276 C260 262 276 256 268 240 M292 276 C284 262 300 256 292 240" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity="0.6" />
      </g>
    ),
    icecream: (
      <g strokeLinejoin="round">
        <path d="M252 318 H312 L282 404 Z" fill="#e0a45c" stroke="#b5793a" strokeWidth="4" />
        <circle cx="266" cy="302" r="23" fill="#f3a9b4" />
        <circle cx="298" cy="302" r="23" fill="#fff4d8" />
        <circle cx="282" cy="274" r="23" fill="#7a4a34" />
        <circle cx="282" cy="250" r="8" fill="#d8434e" />
      </g>
    ),
    lollipop: (
      <g fill="none" strokeLinecap="round">
        <path d="M282 400 L270 300" stroke="#fff" strokeWidth="8" />
        <circle cx="266" cy="276" r="37" fill={a} stroke={shade(a, -0.25)} strokeWidth="4" />
        <path d="M266 276 C274 266 284 280 270 288 C250 294 242 268 260 256 C284 244 304 272 288 294" stroke="#fff" strokeWidth="7" />
      </g>
    ),
    pizza: (
      <g strokeLinejoin="round">
        <path d="M232 290 Q280 262 328 290 L284 400 Z" fill="#ffd36a" />
        <path d="M228 294 Q280 260 332 294" fill="none" stroke="#c98a3e" strokeWidth="16" strokeLinecap="round" />
        <circle cx="264" cy="316" r="10" fill="#c4392f" />
        <circle cx="298" cy="312" r="10" fill="#c4392f" />
        <circle cx="282" cy="346" r="10" fill="#c4392f" />
      </g>
    ),
    phone: (
      <g transform="rotate(-8 280 330)">
        <rect x="248" y="266" width="66" height="124" rx="11" fill="#22262b" />
        <rect x="254" y="276" width="54" height="100" rx="4" fill="#7cc8ee" />
        <path d={HEART} transform="translate(281 328) scale(1.1)" fill="#fff" />
      </g>
    ),
    camera: (
      <g>
        <path d="M252 302 L262 286 H296 L306 302 Z" fill="#3a4046" />
        <rect x="226" y="300" width="108" height="74" rx="11" fill="#2a2e33" />
        <circle cx="280" cy="336" r="28" fill="#9aa4ab" />
        <circle cx="280" cy="336" r="20" fill="#1b2a3a" />
        <circle cx="272" cy="328" r="6" fill="#fff" opacity="0.7" />
        <circle cx="318" cy="314" r="5" fill="#e2352f" />
      </g>
    ),
    guitar: (
      <g strokeLinejoin="round">
        <path d="M206 414 L316 262" stroke="#5b3a26" strokeWidth="13" />
        <path d="M306 254 L328 270 L338 246 L322 236 Z" fill="#3a2418" />
        <path d="M226 378 C250 372 262 396 250 416 C254 446 214 478 178 460 C140 440 152 394 188 398 C196 380 212 374 226 378 Z" fill={a} stroke={shade(a, -0.4)} strokeWidth="5" />
        <circle cx="214" cy="414" r="14" fill="#3a2418" />
        <path d="M184 442 L320 256" stroke="#fff" strokeWidth="2" opacity="0.8" />
      </g>
    ),
    sword: (
      <g strokeLinejoin="round">
        <path d="M270 366 L240 246 L252 222 L272 242 L298 360 Z" fill="#dfe7eb" stroke="#8b969c" strokeWidth="4" />
        <path d="M252 236 L284 362" stroke="#8b969c" strokeWidth="3" />
        <path d="M248 372 L322 354" stroke="#f3bf3e" strokeWidth="13" strokeLinecap="round" />
        <path d="M286 366 L294 412" stroke="#5b3a26" strokeWidth="13" strokeLinecap="round" />
      </g>
    ),
    balloon: (
      <g>
        <path d="M282 392 C262 340 306 280 332 190" fill="none" stroke="#fff" strokeWidth="3" />
        <path d="M334 188 C286 168 286 84 342 80 C398 84 396 168 346 188 L354 200 H328 Z" fill={a} stroke={shade(a, -0.25)} strokeWidth="4" strokeLinejoin="round" />
        <path d="M316 108 Q322 98 332 96" fill="none" stroke="#fff" strokeWidth="7" strokeLinecap="round" opacity="0.7" />
      </g>
    ),
    gift: (
      <g strokeLinejoin="round">
        <path d="M280 296 C256 262 230 284 280 298 C330 284 304 262 280 296 Z" fill="none" stroke="#ffd84d" strokeWidth="8" />
        <rect x="234" y="312" width="92" height="72" fill={a} />
        <rect x="226" y="296" width="108" height="24" rx="4" fill={shade(a, -0.15)} />
        <path d="M280 296 V384" stroke="#ffd84d" strokeWidth="14" />
      </g>
    ),
    megaphone: (
      <g strokeLinejoin="round">
        <path d="M322 342 L216 392 V272 L322 316 Z" fill={a} stroke={shade(a, -0.3)} strokeWidth="5" />
        <ellipse cx="216" cy="332" rx="15" ry="60" fill="#fff" stroke={shade(a, -0.3)} strokeWidth="5" />
        <rect x="318" y="308" width="24" height="42" rx="7" fill="#3a4046" />
        <path d="M288 356 L292 398" stroke="#3a4046" strokeWidth="13" strokeLinecap="round" />
      </g>
    ),
    book: (
      <g transform="rotate(-6 280 330)" strokeLinejoin="round">
        <path d="M280 296 C262 280 232 280 214 290 V376 C232 366 262 366 280 382 C298 366 328 366 346 376 V290 C328 280 298 280 280 296 Z" fill="#fff8ea" stroke={a} strokeWidth="8" />
        <path d="M280 298 V378 M230 308 H264 M230 324 H264 M230 340 H258 M296 308 H330 M296 324 H330 M296 340 H322" stroke="#b9aa90" strokeWidth="4" />
      </g>
    ),
    ball: (
      <g>
        <circle cx="280" cy="326" r="47" fill="#fff" stroke={INK} strokeWidth="4" />
        <path d="M280 306 L299 320 L292 342 H268 L261 320 Z" fill={INK} />
        <path d="M280 306 V282 M299 320 L322 312 M292 342 L306 362 M268 342 L254 362 M261 320 L238 312" stroke={INK} strokeWidth="4" />
      </g>
    ),
    clapper: (
      <g strokeLinejoin="round">
        <rect x="226" y="312" width="112" height="76" rx="5" fill="#2a2e33" />
        <path d="M226 312 L222 288 L330 258 L336 282 Z" fill="#fff" stroke="#2a2e33" strokeWidth="4" />
        <path d="M242 283 L256 303 M272 275 L286 295 M302 267 L316 287" stroke="#2a2e33" strokeWidth="12" />
        <path d="M240 334 H324 M240 352 H290" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </g>
    ),
    wand: (
      <g>
        <path d="M284 400 L262 306" stroke="#2a2d33" strokeWidth="11" strokeLinecap="round" />
        <polygon points={star(257, 286, 30)} fill="#ffd84d" stroke="#b97f17" strokeWidth="4" strokeLinejoin="round" />
      </g>
    ),
  }[look.hand];
  const dark = shade(look.skin, -0.18);
  return (
    <g className="puppet-arm">
      <path d="M338 500 C344 440 318 400 286 384" fill="none" stroke={sleeve} strokeWidth="50" strokeLinecap="round" />
      {item}
      <circle cx="282" cy="390" r="25" fill={look.skin} stroke={dark} strokeWidth="4" />
      <path d="M266 382 L290 374 M264 394 L288 388" stroke={dark} strokeWidth="4" strokeLinecap="round" />
    </g>
  );
}

/** Piezas propias de una capa. */
function Pieces({ look, layer, uid }: { look: CharacterLook; layer: Piece["layer"]; uid: string }) {
  return look.pieces
    .filter((p) => p.layer === layer)
    .map((p) => {
      const { size } = p;
      const box = { x: -size / 2, y: -size / 2, width: size, height: size };
      const clip = `pieza-${uid}-${p.id}`;
      return (
        <g key={p.id} transform={`translate(${p.x} ${p.y}) rotate(${p.rotate}) scale(${p.flip ? -1 : 1} 1)`}>
          {p.kind === "drawing" ? (
            <g transform={`scale(${size / 100}) translate(-50 -50)`} strokeLinecap="round" strokeLinejoin="round">
              {p.strokes.map((s, i) => (
                <path key={i} d={s.d} fill={s.fill} stroke={s.stroke} strokeWidth={s.strokeWidth} />
              ))}
            </g>
          ) : (
            <g>
              {p.shape !== "free" && (
                <clipPath id={clip}>
                  <rect {...box} rx={p.shape === "circle" ? size / 2 : size * 0.1} />
                </clipPath>
              )}
              <image
                href={imageUrl(p.image)}
                {...box}
                preserveAspectRatio={p.shape === "free" ? "xMidYMid meet" : "xMidYMid slice"}
                clipPath={p.shape === "free" ? undefined : `url(#${clip})`}
              />
            </g>
          )}
        </g>
      );
    });
}

/** Cosas que flotan alrededor. */
function Floating({ look }: { look: CharacterLook }) {
  const has = (e: Extra) => look.extras.includes(e);
  const spots = [[14, 150, 1.2], [384, 110, 1.4], [36, 262, 0.9], [372, 236, 1], [326, 6, 0.9], [66, 22, 1.1]];
  const float = (art: React.ReactNode, shift: number) =>
    spots.map(([x, y, s], i) => (
      <g key={i} transform={`translate(${x + shift} ${y + shift}) scale(${s})`}>
        <g className="puppet-sparkle" style={{ animationDelay: `${i * -0.35}s` }}>
          {art}
        </g>
      </g>
    ));
  return (
    <g>
      {has("hearts") && float(<path d={HEART} fill="#e2557f" />, 0)}
      {has("notes") && float(<g fill={look.accentColor}><ellipse cx="-7" cy="12" rx="8" ry="6" /><path d="M-2 12 V-16 L14 -20 V-10 L3 -7 V12 Z" /></g>, 10)}
      {has("bubbles") && float(<g fill="#bfe8f7" fillOpacity="0.25" stroke="#d9f3fb" strokeWidth="2.5"><circle r="15" /><path d="M-8 -4 Q-6 -9 -1 -10" fill="none" strokeLinecap="round" /></g>, -10)}
    </g>
  );
}

export function CharacterView({
  look,
  mouth = 0,
  talking = false,
  className = "",
  label,
}: {
  look: CharacterLook;
  mouth?: Mouth;
  talking?: boolean;
  className?: string;
  /** Nombre, si el dibujo tiene que leerse solo. */
  label?: string;
}) {
  const uid = useId().replace(/[^\w-]/g, "");
  const has = (e: Extra) => look.extras.includes(e);
  const headScale = `translate(200 ${292 - look.neck}) scale(${look.headSize * look.headWidth} ${look.headSize}) translate(-200 -292)`;
  const head = (children: React.ReactNode) => <g transform={headScale}>{children}</g>;
  const dark = shade(look.skin, -0.18);
  return (
    <svg
      viewBox="-20 -60 440 560"
      className={`puppet ${talking ? "puppet-talking" : ""} ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g transform={`translate(200 500) scale(${look.stature}) translate(-200 -500)`}>
      <Pieces look={look} layer="back" uid={uid} />
      {/* La melena, por detrás del cuerpo; las trenzas caen por delante. */}
      {look.hair !== "braids" && <g className="puppet-head">{head(<HairBack look={look} />)}</g>}
      <g className="puppet-body">
        <g transform={`translate(200 0) scale(${look.bodyWidth} 1) translate(-200 0)`}>
          <BehindBody look={look} />
          <path d={`M170 ${264 - look.neck} H230 V336 Q200 356 170 336 Z`} fill={dark} />
          <Outfit look={look} uid={uid} />
          <BodyExtras look={look} />
          <Pieces look={look} layer="body" uid={uid} />
        </g>
      </g>
      <g className="puppet-head">
        <g transform={headScale}>
          {look.hair === "braids" && <HairBack look={look} />}
          <Ears look={look} />
          <path d={look.species === "human" ? JAWS[look.jaw] : HEADS[look.species]} fill={look.skin} />
          <Muzzle look={look} />
          <SkinExtras look={look} />
          <Beard look={look} back />
          {has("mask") && <path d="M118 176 C150 150 184 160 200 176 C216 160 250 150 282 176 C286 216 250 232 224 214 Q200 200 176 214 C150 232 114 216 118 176 Z" fill={look.accentColor} stroke={shade(look.accentColor, -0.3)} strokeWidth="4" />}
          <Eyes look={look} />
          {has("clown") ? (
            <g>
              <circle cx="200" cy="217" r="19" fill="#e2352f" />
              <circle cx="194" cy="210" r="5" fill="#fff" opacity="0.7" />
            </g>
          ) : (
            <g transform={`translate(200 218) scale(${look.noseSize}) translate(-200 -218)`}>
              <Nose look={look} />
            </g>
          )}
          <g transform={`translate(200 255) scale(${look.mouthSize}) translate(-200 -255)`}>
            <MouthShape look={look} mouth={mouth} clip={`boca-${uid}`} />
            {has("fangs") && <path d="M182 250 L187 268 L192 251 Z M208 251 L213 268 L218 250 Z" fill="#fff" stroke="#cfd6da" strokeWidth="2" strokeLinejoin="round" />}
          </g>
          <Beard look={look} back={false} />
          <Pieces look={look} layer="face" uid={uid} />
          <HairFront look={look} />
          <Brows look={look} />
          <g transform={look.species === "frog" ? "translate(0 -44)" : undefined}>
            <Glasses look={look} />
          </g>
          <Hat look={look} />
          <HeadExtras look={look} />
          <Pieces look={look} layer="head" uid={uid} />
        </g>
      </g>
      <Hand look={look} />
      <Pieces look={look} layer="front" uid={uid} />
      </g>
      <Floating look={look} />
      {has("sparkles") && (
        <g fill="#ffe3a8">
          {[[30, 120, 15], [372, 80, 18], [58, 268, 10], [350, 236, 12], [330, 0, 10], [70, 8, 13]].map(([x, y, r], i) => (
            <path key={i} d={`M${x} ${y - r} Q${x} ${y} ${x + r} ${y} Q${x} ${y} ${x} ${y + r} Q${x} ${y} ${x - r} ${y} Q${x} ${y} ${x} ${y - r} Z`} className="puppet-sparkle" style={{ animationDelay: `${i * -0.35}s` }} />
          ))}
        </g>
      )}
    </svg>
  );
}
