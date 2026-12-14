// Fondos animados de las diapositivas libres. Todo es CSS sobre el lienzo de
// 1600×900: en la gala se mueve; en el editor y en las miniaturas se queda
// quieto (mismo dibujo, sin gastar).
import type { BackgroundFx } from "@/lib/design";

/** Número «al azar» pero fijo para cada índice: igual en cada pintado. */
function seeded(i: number, salt: number) {
  const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

const CONFETTI_COLORS = ["#f2a366", "#ffd29a", "#639da7", "#fbf4e6", "#ff8a7a", "#9fd3dc"];

export function BackgroundFxLayer({ fx, live }: { fx: BackgroundFx; live: boolean }) {
  return (
    <div aria-hidden className={`bgfx bgfx-${fx} ${live ? "" : "bgfx-still"}`}>
      {fx === "stars" && (
        <>
          <div className="bgfx-stars-a" />
          <div className="bgfx-stars-b" />
          {Array.from({ length: 4 }, (_, i) => (
            <span
              key={i}
              className="bgfx-shooting"
              style={{
                top: `${8 + seeded(i, 1) * 40}%`,
                left: `${20 + seeded(i, 2) * 70}%`,
                animationDelay: `${i * 3.7 + seeded(i, 3) * 2}s`,
              }}
            />
          ))}
        </>
      )}
      {fx === "aurora" && (
        <>
          <div className="bgfx-blob" style={{ background: "#f2a366", left: "-10%", top: "-20%", animationDelay: "0s" }} />
          <div className="bgfx-blob" style={{ background: "#639da7", left: "40%", top: "-30%", animationDelay: "-6s" }} />
          <div className="bgfx-blob" style={{ background: "#2a6f7a", left: "10%", top: "40%", animationDelay: "-11s" }} />
          <div className="bgfx-blob" style={{ background: "#ff8a7a", left: "60%", top: "35%", animationDelay: "-3s" }} />
        </>
      )}
      {fx === "spotlights" && (
        <>
          <div className="bgfx-beam" style={{ left: "18%", animationDelay: "0s" }} />
          <div className="bgfx-beam bgfx-beam-r" style={{ left: "82%", animationDelay: "-2.5s" }} />
          <div className="bgfx-beam" style={{ left: "50%", animationDelay: "-5s", opacity: 0.6 }} />
          <div className="bgfx-floor" />
        </>
      )}
      {fx === "confetti" &&
        Array.from({ length: 56 }, (_, i) => (
          <span
            key={i}
            className="bgfx-piece"
            style={{
              left: `${seeded(i, 4) * 100}%`,
              width: 10 + seeded(i, 5) * 10,
              height: 16 + seeded(i, 6) * 14,
              background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
              animationDuration: `${5 + seeded(i, 7) * 6}s`,
              animationDelay: `${-seeded(i, 8) * 11}s`,
              borderRadius: i % 3 === 0 ? "50%" : 2,
            }}
          />
        ))}
      {fx === "bokeh" &&
        Array.from({ length: 22 }, (_, i) => {
          const size = 60 + seeded(i, 10) * 200;
          return (
            <span
              key={i}
              className="bgfx-bokeh"
              style={{
                left: `${seeded(i, 11) * 100}%`,
                top: `${seeded(i, 12) * 100}%`,
                width: size,
                height: size,
                background: i % 3 === 0 ? "#639da7" : "#f2a366",
                animationDuration: `${14 + seeded(i, 13) * 16}s`,
                animationDelay: `${-seeded(i, 14) * 20}s`,
              }}
            />
          );
        })}
      {fx === "rays" && <div className="bgfx-rays" />}
    </div>
  );
}
