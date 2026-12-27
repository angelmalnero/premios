"use client";

// La sala de espera es el patio de butacas: cada persona tiene la suya, con
// su tarjeta, y se ilumina cuando entra con el móvil. Detrás, el telón
// cerrado: el mismo que se abre en la intro.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { QrCode } from "@/components/qr-code";
import { initials } from "@/lib/format";
import { applause, spotOn, tick } from "@/lib/sound";
import type { Selfie, ShowData } from "@/lib/types";
import { bigText } from "./ceremony";
import { RedCarpet, SelfieButton } from "./red-carpet";
import { FadeIn, useOrigin } from "./stage";
import { LitTitle, StageCurtain } from "./theater";

type Vars = React.CSSProperties & Record<`--${string}`, string | number>;

const subscribeSecond = (onChange: () => void) => {
  const id = window.setInterval(onChange, 1000);
  return () => window.clearInterval(id);
};
const getSecond = () => Math.floor(Date.now() / 1000) * 1000;
const getServerSecond = () => null;

/** Segundos que faltan; null si ya ha pasado o no hay hora. */
function useSecondsLeft(iso: string | null) {
  const now = useSyncExternalStore(subscribeSecond, getSecond, getServerSecond);
  if (!iso || now === null) return null;
  const left = Math.floor((Date.parse(iso) - now) / 1000);
  return left > 0 ? left : null;
}

/** "12:05" o "1:02:05". */
function clock(left: number) {
  const h = Math.floor(left / 3600);
  const pad = (n: number) => String(n).padStart(2, "0");
  const rest = `${pad(Math.floor((left % 3600) / 60))}:${pad(left % 60)}`;
  return h > 0 ? `${h}:${rest}` : rest;
}

/** En el ejemplo, la gente va «entrando» sola para ver cómo queda. */
function useDemoArrivals(names: string[], active: boolean) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setCount((n) => (n >= names.length ? n : n + 1)), 900);
    return () => window.clearInterval(id);
  }, [active, names.length]);
  return names.slice(0, count);
}

/** Reparte las butacas en filas; las de delante llevan las que sobran. */
export function seatRows(names: string[]) {
  const n = names.length;
  const count = n <= 7 ? 1 : n <= 18 ? 2 : n <= 42 ? 3 : 4;
  const rows: string[][] = [];
  let from = 0;
  for (let r = 0; r < count; r++) {
    const size = Math.floor((n + r) / count);
    rows.push(names.slice(from, from + size));
    from += size;
  }
  return rows;
}

/** Alto disponible para cada butaca según cuántas filas haya, en vh. */
const SEAT_VH = [0, 28, 17.5, 12.5, 9.5];

export function LobbySlide({
  data,
  present,
  selfies,
  phone,
  live,
  sound,
  demo,
  reduce,
}: {
  data: ShowData;
  /** Quién ha entrado con el móvil; null si no se sabe (vista previa). */
  present: string[] | null;
  selfies: Selfie[];
  /** Se ve en el móvil de alguien que sigue la gala. */
  phone: boolean;
  /** Gala en directo (los selfies solo van en directo). */
  live: boolean;
  sound: boolean;
  demo: boolean;
  reduce: boolean;
}) {
  const faces = new Map(selfies.map((s) => [s.name, s.photo]));
  const origin = useOrigin();
  const left = useSecondsLeft(data.startsAt);
  const simulated = useDemoArrivals(data.people, demo);
  const known = demo || present !== null;
  const here = new Set(demo ? simulated : (present ?? []));
  // Quien entra sin estar en la lista también tiene sitio.
  const names = [...data.people, ...[...here].filter((name) => !data.people.includes(name))];
  const seated = here.size;
  const full = names.length > 1 && seated >= names.length;
  const rows = seatRows(names);
  const widest = Math.max(1, ...rows.map((r) => r.length));

  // Un foco por cada llegada y un aplauso cuando se llena la sala.
  const before = useRef<number | null>(null);
  useEffect(() => {
    if (!known) return;
    const was = before.current;
    before.current = seated;
    if (phone || !sound || was === null || seated <= was) return;
    if (full) applause(4);
    else spotOn();
  }, [known, seated, full, phone, sound]);

  const last = left !== null && left <= 10 && !phone ? left : null;
  useEffect(() => {
    if (last !== null && sound) tick();
  }, [last, sound]);

  return (
    <div className="relative h-full overflow-hidden bg-bg">
      <div className="lobby-curtain">
        <StageCurtain play="closed" valance reduce={reduce} />
      </div>
      <div aria-hidden className="lobby-light" />
      <div className="relative z-[21] flex h-full flex-col overflow-x-hidden overflow-y-auto pt-[15vh] pb-[10vh]">
        <div className="mx-auto w-full px-[6vw] text-center lg:max-w-[70vw] lg:px-0">
          <h1 className="stage-name title-serif text-fg" style={bigText(data.eventName, 62, data.eventName.length > 16 ? 4.6 : 6.5)}>
            <LitTitle text={data.eventName} at={0.2} reduce={reduce} />
          </h1>
          <FadeIn delay={0.7} reduce={reduce}>
            {left !== null ? (
              <p role="timer" className="mt-[1.6vh] text-[clamp(17px,1.7vw,28px)] text-fg">
                Empezamos en{" "}
                <span className="ml-1 font-serif text-[clamp(32px,6vh,76px)] leading-none text-primary tabular">{clock(left)}</span>
              </p>
            ) : (
              <p className="mt-[1.6vh] text-[clamp(18px,1.9vw,32px)] text-fg">Empezamos enseguida</p>
            )}
            <p className="mt-[1vh] text-[clamp(16px,1.35vw,22px)] text-fg-mute" aria-live="polite">
              {!known
                ? "En directo, cada butaca se ilumina cuando esa persona entra con el móvil."
                : full
                  ? "Estamos todos. Ya podemos empezar."
                  : `${seated} de ${names.length} en su butaca`}
            </p>
          </FadeIn>
          {phone && (
            <FadeIn delay={0.8} reduce={reduce} className="mt-6 flex flex-col items-center gap-4">
              {live && !demo && <SelfieButton />}
              <p className="max-w-[34ch] text-[16px] text-fg-mute">Mira la pantalla grande. Abajo tienes los botones para reaccionar.</p>
            </FadeIn>
          )}
        </div>

        <div
          className={`seats ${phone ? "seats-phone" : ""}`}
          data-full={full || undefined}
          style={{ "--w": `min(${SEAT_VH[rows.length]}vh, ${(90 / widest).toFixed(2)}vw)` } as Vars}
        >
          {rows.map((row, r) => (
            <ul key={r} className="seat-row" style={{ zIndex: r }}>
              {row.map((name) => (
                <Seat key={name} name={name} face={faces.get(name) ?? null} here={here.has(name)} />
              ))}
            </ul>
          ))}
        </div>
      </div>

      {!phone && origin && (
        <FadeIn delay={0.9} reduce={reduce} className="lobby-ticket hidden lg:block">
          <QrCode text={`${origin}/presentacion`} size="min(17vh, 170px)" label="Código QR para seguir la gala desde el móvil" />
          <p>Tu entrada: ábrela con el móvil</p>
        </FadeIn>
      )}
      {last !== null && (
        <div className="lobby-last" aria-hidden>
          <span key={last}>{last}</span>
        </div>
      )}
      {!phone && live && <RedCarpet selfies={selfies} sound={sound} reduce={reduce} />}
    </div>
  );
}

/** Butaca con su tarjeta: por un lado, reservada; por el otro, quien ha llegado. */
function Seat({ name, face, here }: { name: string; face: string | null; here: boolean }) {
  return (
    <li className="seat" data-here={here || undefined}>
      <span aria-hidden className="seat-back" />
      <span className="sr-only">
        {name}, {here ? "ya está aquí" : "no ha entrado todavía"}
      </span>
      <span aria-hidden className="seat-card">
        <span className="seat-side">
          <span className="seat-reserved">Reservado</span>
          <span className="seat-name">{name}</span>
        </span>
        <span className="seat-side" data-back="">
          {face ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={face} alt="" />
          ) : (
            <span className="seat-initials">{initials(name)}</span>
          )}
          <span className="seat-name">{name}</span>
        </span>
      </span>
      <span aria-hidden className="seat-cushion" />
    </li>
  );
}
