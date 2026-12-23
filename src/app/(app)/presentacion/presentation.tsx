"use client";

import confetti from "canvas-confetti";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ListVideo,
  LoaderCircle,
  Maximize,
  Minimize,
  Radio,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { castVote } from "@/app/actions/vote";
import { AwardImage } from "@/components/award-image";
import { QrCode } from "@/components/qr-code";
import {
  buildSlides,
  designOf,
  indexOfKey,
  joinNames,
  mergeReveal,
  moveGala,
  type Slide,
  slideLabel,
  songFor,
  winnersOf,
} from "@/lib/gala";
import { fillLine, hasReveal, mascotOf } from "@/lib/characters";
import { loadSong, useGalaMusic } from "@/lib/music";
import { drumroll, fanfare, heartbeat, setSfxVolume, tick, unlockAudio, useSoundSetting } from "@/lib/sound";
import {
  type GalaBets,
  type GalaPoll,
  type GalaQuiz,
  type GalaReveal,
  type PorraEntry,
  REACTIONS,
  type Selfie,
  type ShowCategory,
  type ShowData,
  type ShowNominee,
  type ShowSlide,
} from "@/lib/types";
import { DesignView, FitStage } from "@/components/design/design-view";
import type { DesignDoc, DesignFields, Transition } from "@/lib/design";
import { categoryFields, introFields, outroFields } from "@/lib/design-fields";
import { buzz, DramaLayer, heartbeatTimes, YouWon } from "./drama";
import { TrailerSlide } from "./trailer";
import { CapsuleOpenSlide, CapsuleWriteSlide } from "./capsule";
import { MessageComposer, MessageWall, type WallMessage } from "./message-wall";
import { QuizSlide } from "./quiz";
import { LiveTools } from "./live-tools";
import { loadClip } from "@/lib/voice-clips";
import { CastLayer, type SpokenLine } from "./cast-layer";
import { Beams, LitTitle, SearchSpots, StageCurtain } from "./theater";
import { CreditsSlide, Envelope, LobbySlide, prefetchCredits, YearSlide } from "./extra-slides";
import {
  Backdrop,
  burstFrom,
  CONFETTI,
  CountUp,
  EASE_IN_OUT,
  EASE_OUT,
  Embers,
  FadeIn,
  Kicker,
  MaskedWords,
  PhotoWall,
  Sweep,
  useCelebration,
  useOrigin,
} from "./stage";

const POLL_MS = 2000;

// En la gala las tarjetas cambian de estado despacio, para que se vea.
const SLOW_FRAME = {
  transition:
    "box-shadow 700ms var(--ease-out), transform 700ms var(--ease-out), opacity 700ms var(--ease-out)",
};

/**
 * Cómo se ve la presentación:
 * - local: cada uno a su ritmo (vista previa del admin, o abierta a todos).
 * - control: el admin lleva la gala en directo; todos ven lo mismo.
 * - follow: un móvil que sigue la gala en directo.
 */
export type PresentationMode = "local" | "control" | "follow";

/** Fase dentro de una diapositiva que se destapa: presentar, destapar, destapado. */
type Phase = 0 | 1 | 2;

function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

/* ───────────── Encaje en pantalla ───────────── */

/**
 * Mide un hueco. Con `steady` (móviles) no hace caso de cambios pequeños de
 * alto: la barra del navegador o una línea más de texto no mueven las fotos.
 */
function useElementSize<T extends HTMLElement>(steady = false) {
  const ref = useRef<T>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize((s) =>
        s && Math.abs(s.w - width) < (steady ? 16 : 1) && Math.abs(s.h - height) < (steady ? 120 : 1)
          ? s
          : { w: width, h: height },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [steady]);
  return [ref, size] as const;
}

/** Rejilla para tocar en el móvil: depende solo del ancho, y se desplaza. */
function touchCards(w: number): CardLayout {
  const gapX = 12;
  const cols = w >= 560 ? 3 : 2;
  const size = Math.floor((w - gapX * (cols - 1)) / cols);
  return { cols, size, gapX, gapY: 18, scroll: true, ...cardMetrics(size, "none") };
}

type SubMode = "none" | "auto" | "always";

/** Medidas de barra y textos según el tamaño de la foto. */
function cardMetrics(size: number, sub: SubMode) {
  const big = size >= 260;
  const mid = size >= 170;
  const barH = big ? 56 : mid ? 46 : 36;
  const barFont = big ? 18 : mid ? 15 : 13;
  const nameFont = big ? 26 : mid ? 20 : 16;
  const subFont = big ? 17 : 14;
  const showSub = sub === "always" || (sub === "auto" && size >= 220);
  const nameLines = mid ? 2 : 1;
  const text =
    barH + 12 + nameFont * 1.1 * nameLines + (showSub ? 6 + subFont * 1.35 * (sub === "always" ? 1 : 2) : 0);
  return { barH, barFont, nameFont, subFont, showSub, nameLines, text };
}

type CardLayout = ReturnType<typeof cardMetrics> & {
  cols: number;
  size: number;
  gapX: number;
  gapY: number;
  scroll: boolean;
};

/**
 * Busca cuántas columnas dan las tarjetas más grandes sin salirse de la
 * pantalla. Así caben hasta los 17 votantes de una vez.
 */
function fitCards(n: number, w: number, h: number, sub: SubMode, maxSize: number): CardLayout {
  const gapX = Math.round(Math.min(32, Math.max(12, w * 0.018)));
  const gapY = Math.round(gapX * 1.15);
  let best = { cols: 1, size: 0 };
  for (let cols = 1; cols <= Math.max(1, n); cols++) {
    const rows = Math.ceil(n / cols);
    const byW = Math.floor((w - gapX * (cols - 1)) / cols);
    let lo = 0;
    let hi = Math.max(0, Math.min(byW, Math.floor(maxSize)));
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      const fits = rows * (mid + cardMetrics(mid, sub).text) + gapY * (rows - 1) <= h;
      if (fits) lo = mid;
      else hi = mid - 1;
    }
    if (lo > best.size) best = { cols, size: lo };
  }
  if (best.size < 96) {
    // Pantalla muy pequeña: columnas fijas y se desplaza.
    const cols = w < 700 ? 2 : 3;
    const size = Math.floor((w - gapX * (cols - 1)) / cols);
    return { cols, size, gapX, gapY, scroll: true, ...cardMetrics(size, sub) };
  }
  return { ...best, gapX, gapY, scroll: false, ...cardMetrics(best.size, sub) };
}

/* ───────────── Presentación ───────────── */

type Floating = { id: string; emoji: string; x: number; drift: number };

export function Presentation({
  data,
  mode = "local",
  initialPoll = null,
  preview,
  exitHref,
  demo = false,
  me = null,
}: {
  data: ShowData;
  mode?: PresentationMode;
  /** Quién mira (para el móvil del ganador). */
  me?: string | null;
  /** En directo: dónde va la gala y lo destapado al cargar la página. */
  initialPoll?: GalaPoll | null;
  preview: boolean;
  exitHref: string;
  demo?: boolean;
}) {
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;
  const live = mode !== "local";
  const [sound, setSound] = useSoundSetting(mode !== "follow");

  const [reveal, setReveal] = useState<GalaReveal>(initialPoll?.reveal ?? {});
  const [porra, setPorra] = useState<PorraEntry[] | null>(initialPoll?.porra ?? null);
  const [awards, setAwards] = useState<GalaPoll["awards"]>(initialPoll?.awards ?? {});
  const [liveVote, setLiveVote] = useState<GalaPoll["liveVote"]>(initialPoll?.liveVote ?? null);
  const [bets, setBets] = useState<GalaBets | null>(initialPoll?.bets ?? null);
  const [ranking, setRanking] = useState<GalaPoll["ranking"]>(initialPoll?.ranking ?? []);
  const betting = useRef(0);
  const [quiz, setQuiz] = useState<GalaQuiz | null>(initialPoll?.quiz ?? null);
  const [quizBoard, setQuizBoard] = useState<GalaPoll["quizBoard"]>(initialPoll?.quizBoard ?? []);
  const [capsule, setCapsule] = useState<GalaPoll["capsule"]>(initialPoll?.capsule ?? null);
  const quizJson = useRef(JSON.stringify([initialPoll?.quiz ?? null, initialPoll?.quizBoard ?? [], initialPoll?.capsule ?? null]));
  const lastMessage = useRef(initialPoll?.lastMessage ?? 0);
  const [wall, setWall] = useState<WallMessage[]>([]);
  const betsJson = useRef(JSON.stringify([initialPoll?.bets ?? null, initialPoll?.ranking ?? []]));
  const show = useMemo(
    () => mergeReveal(data, reveal, porra, awards),
    [data, reveal, porra, awards],
  );
  // En directo (y en la vista previa del admin) la gala empieza en la sala de espera.
  const withLobby = live || preview;
  const slides = useMemo(() => buildSlides(show, { lobby: withLobby }), [show, withLobby]);
  const [present, setPresent] = useState<string[] | null>(live ? (initialPoll?.present ?? []) : null);
  const presentJson = useRef(JSON.stringify(initialPoll?.present ?? []));
  const [selfies, setSelfies] = useState<Selfie[]>(initialPoll?.selfies ?? []);
  const selfiesJson = useRef(JSON.stringify(initialPoll?.selfies ?? []));

  const startAt =
    live && initialPoll
      ? { key: initialPoll.key, step: initialPoll.step }
      : { key: withLobby ? "lobby" : "intro", step: 0 };
  const [at, setAt] = useState(startAt);
  const [phase, setPhase] = useState<Phase>(startAt.step >= 1 ? 2 : 0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const atRef = useRef(startAt);
  const versionRef = useRef(initialPoll?.version ?? 0);
  const lastReaction = useRef(initialPoll?.lastReaction ?? 0);
  const revealJson = useRef(JSON.stringify(initialPoll?.reveal ?? {}));
  const porraJson = useRef(JSON.stringify(initialPoll?.porra ?? null));
  const awardsJson = useRef(JSON.stringify(initialPoll?.awards ?? {}));
  const pushing = useRef(0);
  const leaving = useRef(false);

  const [idle, setIdle] = useState(false);
  // Índice para saltar a cualquier diapositiva (quien presenta).
  const [showIndex, setShowIndex] = useState(false);
  // Un personaje está hablando (la música baja) y cuántas veces se le ha pedido repetir.
  const [talking, setTalking] = useState(false);
  const [replay, setReplay] = useState(0);
  // Deslizar con el dedo: dónde empezó y si el toque fue un deslizamiento (entonces no cuenta como clic).
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [floating, setFloating] = useState<Floating[]>([]);
  const idleTimer = useRef<number | undefined>(undefined);
  const reactionSeq = useRef(0);

  const index = indexOfKey(slides, at.key);
  const slide = slides[index];

  // Música: solo en la pantalla grande (o en quien la vea a su ritmo).
  const want = songFor(slide, phase, show.music);
  const upcoming = slides
    .slice(index, index + 4)
    .flatMap((s) => [songFor(s, 0, show.music)?.id, songFor(s, 2, show.music)?.id])
    .filter((id): id is string => Boolean(id));
  // Vídeos de las diapositivas libres que vienen: se descargan antes.
  const upcomingClips = slides
    .slice(index, index + 3)
    .flatMap((s) => (s.kind === "custom" && s.slide.design ? s.slide.design.els : []))
    .flatMap((el) => (el.t === "video" ? [el.media] : []));
  const clipsKey = upcomingClips.map((m) => m.id).join(",");
  // Las cifras de los créditos se piden un poco antes de llegar.
  const creditsSoon = !demo && slides.slice(index, index + 3).some((s) => s.kind === "credits");
  useEffect(() => {
    if (creditsSoon) void prefetchCredits();
  }, [creditsSoon]);
  const labels = useMemo(() => new Map(slides.map((s) => [s.key, slideLabel(s)])), [slides]);
  useEffect(() => {
    if (demo) return;
    for (const m of upcomingClips) loadSong({ id: m.id, title: "", mime: m.mime, parts: m.parts }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipsKey, demo]);

  const music = useGalaMusic({
    want,
    songs: show.music.songs,
    enabled: sound && mode !== "follow" && !demo,
    upcoming,
    mix: show.music.mix,
    duck: talking,
  });

  // Personajes: lo que dicen en esta diapositiva y en este momento. Mientras
  // se destapa el sobre, callan.
  const quizSlide = slide.kind === "custom" && slide.slide.kind === "quiz";
  const moment: 0 | 1 = hasReveal(slide) && (quizSlide ? at.step >= 1 : phase === 2) ? 1 : 0;
  const hush = hasReveal(slide) && !quizSlide && phase === 1;
  const cast = show.cast;
  // El del premio acompaña al presentarlo y cuando ya hay ganador.
  const mascot = hush
    ? null
    : slide.kind === "category" || (slide.kind === "nominees" && moment === 1)
      ? mascotOf(cast, `cat:${slide.category.id}`)
      : slide.kind === "custom" && slide.slide.kind === "award"
        ? mascotOf(cast, slide.key)
        : null;
  // Los personajes no hablan hasta que el telón ha hecho lo suyo.
  let castWait = 0;
  if (!reduce && !designOf(slide)) {
    if (slide.kind === "intro") castWait = 4800;
    else if (slide.kind === "outro") castWait = (callTimes(callersOf(show).length).close + 4.5) * 1000;
    else if (slide.kind === "category" && slide.category.tier === "main") castWait = 1500;
  }
  const spokenLines: SpokenLine[] =
    !cast || hush
      ? []
      : cast.lines.flatMap((l) => {
          if (l.galaKey !== slide.key || l.moment !== moment) return [];
          const character = cast.characters.find((c) => c.id === l.characterId);
          return character ? [{ character, text: fillLine(l.text, slide, moment, show.eventName).trim(), size: l.size }] : [];
        });
  // Si alguien presenta a los nominados, las tarjetas le dejan sitio desde el
  // principio y durante todo el destape, para que nada salte.
  const castRoom =
    slide.kind === "nominees" &&
    Boolean(cast?.lines.some((l) => l.galaKey === slide.key && l.moment === 0 && l.size === "corner"));
  // Voces de personas: las frases de esta diapositiva y la siguiente se
  // preparan antes de que toquen.
  const clipsAhead =
    !cast || !sound || mode === "follow" || demo
      ? []
      : slides.slice(index, index + 2).flatMap((s) =>
          cast.lines.flatMap((l) => {
            const voice = l.galaKey === s.key ? cast.characters.find((c) => c.id === l.characterId)?.voice : null;
            if (!voice?.clone) return [];
            const text = fillLine(l.text, s, l.moment, show.eventName).trim();
            // Aún no se sabe quién gana: se prepara al destaparlo.
            if (/\{(ganador|votos)\}/.test(l.text) && text.includes("…")) return [];
            return [{ voice, text }];
          }),
        );
  const clipsAheadKey = clipsAhead.map((c) => `${c.voice.clone}|${c.voice.rate}|${c.text}`).join("\n");
  useEffect(() => {
    let left = false;
    void (async () => {
      // De una en una, para no saturar el servicio.
      for (const c of clipsAhead) {
        if (left) return;
        await loadClip(c.voice, c.text).catch(() => {});
      }
    })();
    return () => {
      left = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipsAheadKey]);
  useEffect(() => setSfxVolume(show.music.mix.sfx / 100), [show.music.mix.sfx]);

  /** Cambia de diapositiva o de paso, y decide si se anima el destape. */
  function applyPosition(next: { key: string; step: number }) {
    const prev = atRef.current;
    if (prev.key === next.key && prev.step === next.step) return;
    atRef.current = next;
    if (prev.key !== next.key) {
      setDirection(indexOfKey(slides, next.key) >= indexOfKey(slides, prev.key) ? 1 : -1);
      setPhase(next.step >= 1 ? 2 : 0);
    } else {
      setPhase(next.step === 0 ? 0 : prev.step === 0 ? 1 : 2);
    }
    setAt(next);
  }

  async function push(next: { key: string; step: number }) {
    pushing.current += 1;
    try {
      const response = await fetch("/api/gala", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (!response.ok) throw new Error();
      const { version } = (await response.json()) as { version: number };
      versionRef.current = Math.max(versionRef.current, version);
    } catch {
      toast.error("No se pudo mover la gala para todos. Revisa la conexión.");
    } finally {
      pushing.current -= 1;
    }
  }

  function go(delta: 1 | -1) {
    if (mode === "follow") return;
    // Pulsar durante el destape salta directamente al ganador.
    const reveals =
      slide.kind === "nominees" || (slide.kind === "custom" && slide.slide.kind === "award");
    if (delta === 1 && phase === 1 && reveals) {
      setPhase(2);
      return;
    }
    const next = moveGala(slides, atRef.current, delta);
    applyPosition(next);
    if (mode === "control") void push(next);
  }

  /** Salta a una diapositiva del índice. */
  function jump(i: number) {
    const target = slides[i];
    setShowIndex(false);
    if (!target || mode === "follow") return;
    const next = { key: target.key, step: 0 };
    applyPosition(next);
    if (mode === "control") void push(next);
  }

  function addMessage(name: string, text: string, id: string) {
    // Repartidos a distintas alturas para que no se pisen.
    const y = 10 + ((reactionSeq.current * 37 + text.length * 13) % 60);
    reactionSeq.current += 1;
    setWall((list) => [...list.slice(-5), { id, name, text, y }]);
    window.setTimeout(() => setWall((list) => list.filter((m) => m.id !== id)), 14000);
  }

  /** Manda algo al servidor desde el móvil; si falla, lo dice. */
  async function send(url: string, body: unknown, fallback: string) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.ok) return true;
      const { error } = (await response.json().catch(() => ({}))) as { error?: string };
      toast.error(error ?? fallback);
    } catch {
      toast.error(`${fallback} Revisa la conexión.`);
    }
    return false;
  }

  async function sendMessage(text: string) {
    const ok = await send("/api/gala/message", { text }, "No se pudo mandar.");
    if (ok) {
      reactionSeq.current += 1;
      addMessage(me ? "Tú" : "", text, `me-m${reactionSeq.current}`);
    }
    return ok;
  }

  function addFloating(emoji: string, id: string) {
    const item = { id, emoji, ...floatSpot() };
    setFloating((list) => [...list.slice(-30), item]);
    window.setTimeout(() => setFloating((list) => list.filter((f) => f.id !== id)), 3400);
  }

  const onPoll = useEffectEvent((poll: GalaPoll) => {
    if (mode === "follow" && !poll.live) {
      // Se acabó el directo: la página decide qué enseñar ahora.
      if (!leaving.current) {
        leaving.current = true;
        router.refresh();
      }
      return;
    }
    const nextReveal = JSON.stringify(poll.reveal);
    if (nextReveal !== revealJson.current) {
      revealJson.current = nextReveal;
      setReveal(poll.reveal);
    }
    const nextPorra = JSON.stringify(poll.porra);
    if (poll.porra && nextPorra !== porraJson.current) {
      porraJson.current = nextPorra;
      setPorra(poll.porra);
    }
    const nextAwards = JSON.stringify(poll.awards);
    if (nextAwards !== awardsJson.current) {
      awardsJson.current = nextAwards;
      setAwards(poll.awards);
    }
    setLiveVote(poll.liveVote);
    const nextBets = JSON.stringify([poll.bets, poll.ranking]);
    if (nextBets !== betsJson.current && betting.current === 0) {
      betsJson.current = nextBets;
      setBets(poll.bets);
      setRanking(poll.ranking);
    }
    const nextPresent = JSON.stringify(poll.present);
    if (nextPresent !== presentJson.current) {
      presentJson.current = nextPresent;
      setPresent(poll.present);
    }
    const nextSelfies = JSON.stringify(poll.selfies);
    if (nextSelfies !== selfiesJson.current) {
      selfiesJson.current = nextSelfies;
      setSelfies(poll.selfies);
    }
    const nextQuiz = JSON.stringify([poll.quiz, poll.quizBoard, poll.capsule]);
    if (nextQuiz !== quizJson.current) {
      quizJson.current = nextQuiz;
      setQuiz(poll.quiz);
      setQuizBoard(poll.quizBoard);
      setCapsule(poll.capsule);
    }
    for (const m of poll.messages) {
      if (!m.mine && m.id > lastMessage.current) addMessage(m.name, m.text, `m${m.id}`);
    }
    lastMessage.current = Math.max(lastMessage.current, poll.lastMessage);
    for (const r of poll.reactions) {
      if (!r.mine && r.id > lastReaction.current) addFloating(r.emoji, `r${r.id}`);
    }
    lastReaction.current = Math.max(lastReaction.current, poll.lastReaction);
    if (pushing.current === 0 && poll.version > versionRef.current) {
      versionRef.current = poll.version;
      applyPosition({ key: poll.key, step: poll.step });
    }
  });

  // En directo: preguntar cada dos segundos dónde va la gala.
  useEffect(() => {
    if (!live || demo) return;
    let stopped = false;
    let timer: number | undefined;
    async function poll() {
      try {
        const response = await fetch(`/api/gala?since=${lastReaction.current}&m=${lastMessage.current}`, {
          cache: "no-store",
        });
        if (response.ok) onPoll((await response.json()) as GalaPoll);
      } catch {
        // Sin conexión un momento: se vuelve a intentar.
      }
      if (!stopped) timer = window.setTimeout(poll, POLL_MS);
    }
    timer = window.setTimeout(poll, mode === "control" ? 0 : POLL_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [live, demo, mode]);

  function toggleFullscreen() {
    // El navegador solo deja sonar tras un toque: este sirve para la pantalla grande.
    if (sound) unlockAudio();
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (sound) {
      unlockAudio();
      music.resume();
    }
    const onControl =
      event.target instanceof Element && event.target.closest("button, a, input");
    if (
      ["ArrowRight", "PageDown"].includes(event.key) ||
      ((event.key === " " || event.key === "Enter") && !onControl)
    ) {
      if (mode === "follow") return;
      event.preventDefault();
      go(1);
    } else if (["ArrowLeft", "PageUp", "Backspace"].includes(event.key)) {
      if (mode === "follow") return;
      event.preventDefault();
      go(-1);
    } else if (event.key === "f" || event.key === "F") {
      toggleFullscreen();
    } else if ((event.key === "g" || event.key === "G") && mode !== "follow") {
      setShowIndex((v) => !v);
    } else if ((event.key === "p" || event.key === "P") && mode !== "follow") {
      setReplay((n) => n + 1);
    } else if (event.key === "Escape") {
      setShowIndex(false);
    }
  });

  useEffect(() => {
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      document.body.style.overflow = previous;
      window.clearTimeout(idleTimer.current);
      confetti.reset();
    };
  }, []);

  function wake() {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), 2500);
  }

  async function react(emoji: string) {
    reactionSeq.current += 1;
    addFloating(emoji, `me${reactionSeq.current}`);
    try {
      await fetch("/api/gala/react", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emoji }),
      });
    } catch {
      // Una reacción perdida no importa.
    }
  }

  const onRevealEnd = () => setPhase(2);

  async function bet(categoryId: string, nomineeId: string) {
    if (mode !== "follow") return;
    buzz(30);
    const previous = bets;
    setBets((b) => (b && b.categoryId === categoryId ? { ...b, mine: nomineeId } : b));
    betting.current += 1;
    try {
      const response = await fetch("/api/gala/bet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ categoryId, nomineeId }),
      });
      if (!response.ok) {
        const { error } = (await response.json().catch(() => ({}))) as { error?: string };
        setBets(previous);
        toast.error(error ?? "No se pudo apostar.");
      }
    } catch {
      setBets(previous);
      toast.error("No se pudo apostar. Revisa la conexión.");
    } finally {
      betting.current -= 1;
    }
  }

  // Las diapositivas libres eligen cómo entran.
  // Dentro de un mismo premio se pasa de lado; entre escenas, se apaga la luz.
  const inAward = slide.kind === "nominees" || slide.kind === "vote" || slide.kind === "results";
  const transition = designOf(slide)?.transition ?? (inAward ? "slide" : "cue");
  const variants = slideVariants(reduce ? "fade" : transition);

  const hideControls = idle && mode !== "follow";

  return (
    <div
      className={`stage-night fixed inset-0 z-50 overflow-hidden text-fg select-none ${
        hideControls ? "cursor-none" : ""
      }`}
      onClick={() => {
        if (sound) {
          unlockAudio();
          music.resume();
        }
        if (swiped.current) {
          swiped.current = false;
          return;
        }
        go(1);
      }}
      onPointerDown={(e) => {
        swipe.current = e.pointerType === "touch" ? { x: e.clientX, y: e.clientY } : null;
      }}
      onPointerUp={(e) => {
        const start = swipe.current;
        swipe.current = null;
        if (!start || mode === "follow") return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        // Deslizar de lado: a la izquierda avanza, a la derecha vuelve.
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          swiped.current = true;
          go(dx < 0 ? 1 : -1);
        }
      }}
      onMouseMove={wake}
      role="region"
      aria-roledescription="presentación"
      aria-label={show.eventName}
    >
      <AnimatePresence custom={direction}>
        <motion.section
          key={slide.key}
          custom={direction}
          variants={variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: TRANSITION_TIME[reduce ? "fade" : transition] ?? 0.45, ease: EASE_OUT }}
          className="absolute inset-0"
        >
          <SlideView
            castRoom={castRoom}
            slide={slide}
            data={show}
            phase={phase}
            step={at.step}
            mode={mode}
            sound={sound}
            reduce={reduce}
            liveVote={liveVote}
            present={present}
            selfies={selfies}
            demo={demo}
            me={me}
            bets={bets}
            ranking={ranking}
            labels={labels}
            quiz={quiz}
            quizBoard={quizBoard}
            capsule={capsule}
            onAnswer={(slideId, answer) => send("/api/gala/quiz", { slideId, answer }, "No se pudo responder.")}
            onSeal={(text) => send("/api/gala/capsule", { text }, "No se pudo sellar.")}
            onBet={bet}
            onRevealEnd={onRevealEnd}
          />
        </motion.section>
      </AnimatePresence>

      <CastLayer
        lines={spokenLines}
        wait={castWait}
        low={slide.kind === "nominees" && moment === 0}
        mascot={mascot}
        scene={`${slide.key}|${moment}|${replay}`}
        sound={sound && mode !== "follow"}
        reduce={reduce}
        onTalking={setTalking}
      />

      <MessageWall messages={wall} reduce={reduce} />

      <LiveTools active={mode !== "follow"} slideKey={slide.key} sound={sound} reduce={reduce} />

      {/* Reacciones que llegan desde los móviles */}
      <div aria-hidden className="pointer-events-none absolute inset-0 z-[46] overflow-hidden">
        {floating.map((f) => (
          <motion.span
            key={f.id}
            className="absolute bottom-[8vh] text-[clamp(32px,4.5vw,64px)]"
            style={{ left: `${f.x}%` }}
            initial={{ opacity: 0, y: 0, x: 0, scale: 0.6 }}
            animate={{
              opacity: [0, 1, 1, 0],
              y: reduce ? -40 : "-65vh",
              x: reduce ? 0 : f.drift,
              scale: 1,
            }}
            transition={{ duration: reduce ? 1.2 : 3.2, ease: EASE_OUT }}
          >
            {f.emoji}
          </motion.span>
        ))}
      </div>

      {showIndex && mode !== "follow" && (
        <div
          className="absolute inset-0 z-[48] bg-black/40"
          onClick={(e) => {
            e.stopPropagation();
            setShowIndex(false);
          }}
        >
          <nav
            id="gala-index"
            aria-label="Índice de la gala"
            className="gala-index absolute top-0 right-0 bottom-0 flex w-[min(400px,92vw)] flex-col bg-surface/95 shadow-float backdrop-blur-[30px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate px-5 py-4">
              <p className="text-[18px] font-extrabold text-fg uppercase">Ir a…</p>
              <button
                type="button"
                className="btn btn-ghost btn-icon"
                onClick={() => setShowIndex(false)}
                aria-label="Cerrar el índice"
              >
                <X size={20} aria-hidden />
              </button>
            </div>
            <ol className="flex-1 overflow-y-auto overscroll-contain p-2">
              {slides.map((s, i) => (
                <li key={s.key}>
                  <button
                    type="button"
                    ref={i === index ? (el) => el?.scrollIntoView({ block: "center" }) : undefined}
                    className={`flex w-full items-baseline gap-3 rounded-sm px-3 py-2.5 text-left transition-colors duration-150 ${
                      i === index ? "bg-primary text-on-primary" : "text-fg hover:bg-slate"
                    }`}
                    aria-current={i === index ? "step" : undefined}
                    onClick={() => jump(i)}
                  >
                    <span className={`w-7 shrink-0 text-right font-serif text-[18px] tabular ${i === index ? "" : "text-primary"}`}>
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{labels.get(s.key)}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </div>
      )}

      {/* Progreso */}
      <div className="absolute inset-x-0 bottom-0 z-40 h-1 bg-slate">
        <div
          className="h-full origin-left bg-primary transition-transform duration-500 ease-(--ease-out)"
          style={{ transform: `scaleX(${(index + 1) / slides.length})` }}
        />
      </div>

      {/* Controles: se ocultan cuando el ratón no se mueve */}
      <div
        className={`absolute inset-x-0 bottom-1 z-[47] flex flex-wrap items-end justify-between gap-3 p-3 transition-opacity duration-300 sm:p-4 ${
          hideControls ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
          {demo && (
            <span className="chip bg-primary text-on-primary">
              Ejemplo con datos inventados
            </span>
          )}
          {preview && !demo && !live && (
            <span className="chip bg-primary text-on-primary">
              Vista previa: los votantes aún no la ven
            </span>
          )}
          {live && (
            <span className="chip bg-primary text-on-primary">
              <Radio size={14} aria-hidden />
              {mode === "control" ? "En directo: todos ven lo que tú" : "En directo"}
            </span>
          )}
          {music.blocked && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                unlockAudio();
                music.resume();
              }}
            >
              <Volume2 size={16} aria-hidden />
              Activar la música
            </button>
          )}
        </div>

        {mode === "follow" && (
          <div
            className="order-last flex w-full justify-center gap-1.5 sm:order-none sm:w-auto"
            onClick={(e) => e.stopPropagation()}
            role="group"
            aria-label="Reacciones"
          >
            <MessageComposer onSend={sendMessage} />
            {REACTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className="reaction-btn"
                onClick={() => react(emoji)}
                aria-label={`Reaccionar con ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <div
          className="flex items-center gap-1.5 rounded-md bg-surface/90 p-1.5 shadow-float backdrop-blur-[30px]"
          onClick={(e) => e.stopPropagation()}
        >
          {mode !== "follow" && (
            <>
              <button
                type="button"
                className="btn btn-outline btn-icon"
                onClick={() => go(-1)}
                disabled={index === 0}
                aria-label="Anterior"
              >
                <ChevronLeft size={20} aria-hidden />
              </button>
              <button
                type="button"
                className="btn btn-ghost min-w-16 px-2 text-[14px] tabular"
                onClick={() => setShowIndex(!showIndex)}
                aria-expanded={showIndex}
                aria-controls="gala-index"
                title="Ir a otra diapositiva (G)"
              >
                <ListVideo size={16} aria-hidden />
                {index + 1} / {slides.length}
              </button>
              <button
                type="button"
                className="btn btn-outline btn-icon"
                onClick={() => go(1)}
                disabled={index === slides.length - 1 && phase !== 1}
                aria-label="Siguiente"
              >
                <ChevronRight size={20} aria-hidden />
              </button>
            </>
          )}
          <button
            type="button"
            className="btn btn-outline btn-icon"
            onClick={() => setSound(!sound)}
            aria-pressed={sound}
            aria-label={sound ? "Quitar el sonido" : "Poner el sonido"}
            title={sound ? "Quitar el sonido" : "Poner el sonido"}
          >
            {sound ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
          </button>
          <button
            type="button"
            className="btn btn-outline btn-icon hidden sm:inline-flex"
            onClick={toggleFullscreen}
            aria-label={fullscreen ? "Salir de pantalla completa" : "Pantalla completa"}
            title="Pantalla completa (F)"
          >
            {fullscreen ? <Minimize size={18} aria-hidden /> : <Maximize size={18} aria-hidden />}
          </button>
          <Link
            href={exitHref}
            className="btn btn-outline btn-icon"
            aria-label="Salir de la presentación"
            title="Salir"
          >
            <X size={20} aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}

/** Dónde sale y hacia dónde se tuerce una reacción que sube por la pantalla. */
function floatSpot() {
  return { x: 8 + Math.random() * 84, drift: (Math.random() - 0.5) * 80 };
}

/** Diapositiva diseñada en el editor, a pantalla completa. */
function DesignedSlide({
  doc,
  fields,
  step,
  mode,
  sound,
  demo,
  reduce,
}: {
  doc: DesignDoc;
  fields?: DesignFields;
  step: number;
  mode: PresentationMode;
  sound: boolean;
  demo: boolean;
  reduce: boolean;
}) {
  return (
    <FitStage className="h-full bg-black">
      <DesignView
        doc={doc}
        fields={fields}
        live
        reduce={reduce}
        step={step}
        // En los móviles, sin sonido; en la pantalla grande, si está activado.
        muted={mode === "follow" || !sound || demo}
      />
    </FitStage>
  );
}

/** Lo que dura cada transición (las que no salen aquí, 0,45 s). */
const TRANSITION_TIME: Partial<Record<Transition | "cue", number>> = {
  none: 0,
  zoom: 0.6,
  flip: 0.8,
  spin: 0.75,
  through: 0.7,
  curtain: 0.9,
  flash: 0.6,
  glitch: 0.55,
};

/** Cómo entra y sale una diapositiva. */
function slideVariants(kind: Transition | "cue") {
  switch (kind) {
    case "cue":
      // Cambio de escena: se va la luz y vuelve sobre lo siguiente.
      return {
        enter: { opacity: 0, scale: 1.03 },
        center: { opacity: 1, scale: 1, transition: { delay: 0.22, duration: 0.7, ease: EASE_OUT } },
        exit: { opacity: 0, scale: 0.98, transition: { duration: 0.28, ease: EASE_OUT } },
      };
    case "flip":
      return {
        enter: (dir: number) => ({ opacity: 0, rotateY: dir * 75, scale: 0.9, transformPerspective: 1800 }),
        center: { opacity: 1, rotateY: 0, scale: 1, transformPerspective: 1800 },
        exit: (dir: number) => ({ opacity: 0, rotateY: dir * -75, scale: 0.9, transformPerspective: 1800 }),
      };
    case "spin":
      return {
        enter: (dir: number) => ({ opacity: 0, rotate: dir * -30, scale: 0.5 }),
        center: { opacity: 1, rotate: 0, scale: 1 },
        exit: (dir: number) => ({ opacity: 0, rotate: dir * 30, scale: 1.4 }),
      };
    case "through":
      // Como si la cámara atravesara la diapositiva que se va.
      return {
        enter: { opacity: 0, scale: 0.35, filter: "blur(12px)" },
        center: { opacity: 1, scale: 1, filter: "blur(0px)" },
        exit: { opacity: 0, scale: 3.2, filter: "blur(16px)" },
      };
    case "curtain":
      return {
        enter: { clipPath: "inset(0% 50% 0% 50%)", opacity: 1 },
        center: { clipPath: "inset(0% 0% 0% 0%)", opacity: 1 },
        exit: { opacity: 0 },
      };
    case "flash":
      return {
        enter: { opacity: 0, filter: "brightness(5) saturate(0)" },
        center: { opacity: 1, filter: "brightness(1) saturate(1)" },
        exit: { opacity: 0, filter: "brightness(4) saturate(0)" },
      };
    case "glitch":
      return {
        enter: {
          opacity: 0,
          x: 0,
          skewX: 0,
          filter: "hue-rotate(0deg)",
        },
        center: {
          opacity: [0, 1, 0.4, 1, 0.7, 1],
          x: [-60, 40, -24, 14, -6, 0],
          skewX: [20, -14, 8, -4, 2, 0],
          filter: ["hue-rotate(120deg)", "hue-rotate(-80deg)", "hue-rotate(40deg)", "hue-rotate(0deg)", "hue-rotate(0deg)", "hue-rotate(0deg)"],
        },
        exit: { opacity: 0, x: 40, skewX: -10 },
      };
    case "fade":
      return { enter: { opacity: 0 }, center: { opacity: 1 }, exit: { opacity: 0 } };
    case "zoom":
      return {
        enter: { opacity: 0, scale: 1.15 },
        center: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.92 },
      };
    case "rise":
      return {
        enter: { opacity: 0, y: 120 },
        center: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -60 },
      };
    case "blur":
      return {
        enter: { opacity: 0, filter: "blur(30px)" },
        center: { opacity: 1, filter: "blur(0px)" },
        exit: { opacity: 0, filter: "blur(30px)" },
      };
    case "none":
      return { enter: { opacity: 1 }, center: { opacity: 1 }, exit: { opacity: 0 } };
    default:
      return {
        enter: (dir: number) => ({ opacity: 0, x: dir * 56 }),
        center: { opacity: 1, x: 0 },
        exit: (dir: number) => ({ opacity: 0, x: dir * -56 }),
      };
  }
}

function SlideView({
  castRoom,
  slide,
  data,
  phase,
  step,
  mode,
  sound,
  reduce,
  liveVote,
  present,
  selfies,
  demo,
  me,
  bets,
  ranking,
  labels,
  quiz,
  quizBoard,
  capsule,
  onAnswer,
  onSeal,
  onBet,
  onRevealEnd,
}: {
  castRoom: boolean;
  slide: Slide;
  data: ShowData;
  phase: Phase;
  step: number;
  mode: PresentationMode;
  sound: boolean;
  reduce: boolean;
  liveVote: GalaPoll["liveVote"];
  present: string[] | null;
  selfies: Selfie[];
  demo: boolean;
  me: string | null;
  bets: GalaBets | null;
  ranking: GalaPoll["ranking"];
  labels: Map<string, string>;
  quiz: GalaQuiz | null;
  quizBoard: GalaPoll["quizBoard"];
  capsule: GalaPoll["capsule"];
  onAnswer: (slideId: string, answer: number) => Promise<boolean>;
  onSeal: (text: string) => Promise<boolean>;
  onBet: (categoryId: string, nomineeId: string) => void;
  onRevealEnd: () => void;
}) {
  const total = data.categories.length;
  const phone = mode === "follow";
  // Diseñada a mano: se pinta su diseño, con los campos rellenos.
  const design = designOf(slide);
  if (design && slide.kind !== "custom") {
    const totals = {
      eventName: data.eventName,
      categories: total,
      voters: data.voterCount,
      votes: data.categories.reduce((sum, c) => sum + c.totalVotes, 0),
    };
    const fields =
      slide.kind === "category"
        ? categoryFields(
            {
              title: slide.category.title,
              description: slide.category.description,
              nominees: slide.category.nominees.length,
              presenter: slide.category.presenter,
              image: slide.category.image,
              background: slide.category.background,
            },
            slide.index,
            total,
            data.eventName,
          )
        : slide.kind === "intro"
          ? introFields(totals)
          : outroFields(totals);
    return <DesignedSlide doc={design} fields={fields} step={step} mode={mode} sound={sound} demo={demo} reduce={reduce} />;
  }
  switch (slide.kind) {
    case "lobby":
      return (
        <LobbySlide
          data={data}
          present={present}
          selfies={selfies}
          phone={phone}
          live={mode !== "local"}
          sound={sound}
          demo={demo}
          reduce={reduce}
        />
      );
    case "intro":
      return <IntroSlide data={data} mode={mode} reduce={reduce} />;
    case "capsule":
      return <CapsuleOpenSlide notes={slide.notes} step={step} reduce={reduce} />;
    case "category":
      return <CategorySlide category={slide.category} index={slide.index} total={total} reduce={reduce} />;
    case "vote":
      return (
        <LiveVoteSlide
          category={slide.category}
          mode={mode}
          liveVote={liveVote}
          reduce={reduce}
        />
      );
    case "nominees":
      return (
        <NomineesSlide
          castRoom={castRoom}
          category={slide.category}
          phase={phase}
          onRevealEnd={onRevealEnd}
          sound={sound}
          reduce={reduce}
          phone={phone}
          me={me}
          bets={bets?.categoryId === slide.category.id ? bets : null}
          ranking={ranking}
          onBet={(id) => onBet(slide.category.id, id)}
        />
      );
    case "results":
      return <ResultsSlide category={slide.category} reduce={reduce} />;
    case "custom":
      if (slide.slide.kind === "photos") return <PhotosSlide slide={slide.slide} reduce={reduce} />;
      if (slide.slide.kind === "year") return <YearSlide slide={slide.slide} reduce={reduce} />;
      if (slide.slide.kind === "quiz" && slide.slide.quiz) {
        return (
          <QuizSlide
            key={slide.slide.id}
            slide={slide.slide}
            step={step}
            phone={phone}
            live={mode !== "local" && !demo}
            quiz={quiz}
            board={quizBoard}
            sound={sound}
            reduce={reduce}
            onAnswer={(answer) => onAnswer(slide.slide.id, answer)}
          />
        );
      }
      if (slide.slide.kind === "capsule") {
        return (
          <CapsuleWriteSlide
            slide={slide.slide}
            phone={phone}
            live={mode !== "local" && !demo}
            capsule={capsule}
            reduce={reduce}
            onSeal={onSeal}
          />
        );
      }
      if (slide.slide.kind === "trailer") {
        return (
          <TrailerSlide
            slide={slide.slide}
            data={data}
            withMusic={sound && mode !== "follow" && !demo}
            reduce={reduce}
          />
        );
      }
      if (slide.slide.kind === "design" && slide.slide.design) {
        return (
          <DesignedSlide doc={slide.slide.design} step={step} mode={mode} sound={sound} demo={demo} reduce={reduce} />
        );
      }
      if (slide.slide.kind === "award") {
        return (
          <AwardSlide
            slide={slide.slide}
            phase={phase}
            sound={sound}
            reduce={reduce}
            phone={phone}
            me={me}
            onRevealEnd={onRevealEnd}
          />
        );
      }
      return <TextSlide slide={slide.slide} reduce={reduce} />;
    case "final":
      return <FinalSlide data={data} reduce={reduce} />;
    case "porra":
      return <PorraSlide entries={data.porra} players={data.porraPlayers} reduce={reduce} />;
    case "credits":
      return (
        <CreditsSlide data={data} reduce={reduce} demo={demo} labels={labels} ranking={ranking} quizBoard={quizBoard} />
      );
    case "outro":
      return <OutroSlide data={data} reduce={reduce} />;
  }
}

/* ───────────── Diapositivas ───────────── */

/** «7 premios, 12 votantes y 84 votos» */
function tally(data: ShowData, withVotes: boolean) {
  const votes = data.categories.reduce((sum, c) => sum + c.totalVotes, 0);
  return joinNames([
    plural(data.categories.length, "premio", "premios"),
    plural(data.voterCount, "votante", "votantes"),
    ...(withVotes ? [plural(votes, "voto", "votos")] : []),
  ]);
}

/**
 * Empieza la gala: sala a oscuras, dos focos buscan por el telón, se juntan,
 * y el telón se abre sobre las fotos del grupo con el título encendiéndose.
 */
function IntroSlide({
  data,
  mode,
  reduce,
}: {
  data: ShowData;
  mode: PresentationMode;
  reduce: boolean;
}) {
  const count = data.categories.length;
  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <PhotoWall photos={data.photos} reduce={reduce} />
      <Beams at={2.9} reduce={reduce} />
      <Embers count={22} reduce={reduce} />
      <div className="relative grid h-full place-items-center overflow-y-auto px-[9vw] pt-[15vh] pb-[14vmin] text-center">
        <div className="flex flex-col items-center">
          <h1 className="title-serif text-[clamp(52px,12.5vw,230px)] leading-[0.95] text-fg">
            <LitTitle text={data.eventName} at={3} reduce={reduce} />
          </h1>
          <FadeIn delay={reduce ? 0 : 4.1} reduce={reduce}>
            <p className="mt-[4vmin] font-serif text-[clamp(22px,3vw,54px)] leading-tight text-balance text-primary">
              {count > 0 ? `${tally(data, mode !== "follow")}. Solo falta abrir los sobres.` : "Todavía no hay categorías que presentar."}
            </p>
          </FadeIn>
          <FadeIn delay={reduce ? 0 : 5.2} reduce={reduce}>
            <p className="mt-[5vmin] text-[clamp(14px,1.1vw,18px)] text-fg-mute">
              {mode === "follow"
                ? "Estás siguiendo la gala en directo. Reacciona con los botones de abajo."
                : "Avanza con la flecha derecha, la barra espaciadora o un clic."}
            </p>
          </FadeIn>
        </div>
      </div>
      <StageCurtain play="open" at={2.1} valance reduce={reduce} />
      {!reduce && <SearchSpots />}
    </div>
  );
}

function CategorySlide({
  category: c,
  index,
  total,
  reduce,
}: {
  category: ShowCategory;
  index: number;
  total: number;
  reduce: boolean;
}) {
  const main = c.tier === "main";
  // Los principales entran con telón: el contenido espera a que se abra.
  const d = main && !reduce ? 1.2 : 0;
  return (
    <div className={`relative h-full overflow-hidden ${main ? "stage-warm" : ""}`}>
      <Backdrop src={c.background} reduce={reduce} />
      {main && <Embers count={18} reduce={reduce} />}
      {!c.image && <Spotlight reduce={reduce} />}
      {/* Número del premio, enorme y en contorno */}
      <motion.span
        aria-hidden
        className="pointer-events-none absolute -right-[3vw] -bottom-[10vh] font-serif text-[clamp(220px,52vh,620px)] leading-none text-transparent [-webkit-text-stroke:2px_rgb(99_157_167/0.3)]"
        initial={reduce ? { opacity: 0 } : { opacity: 0, x: 90 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ delay: d, duration: 1.6, ease: EASE_OUT }}
      >
        {String(index + 1).padStart(2, "0")}
      </motion.span>

      <div
        className={`relative grid h-full items-center gap-[6vmin] overflow-x-hidden overflow-y-auto p-[6vmin] pb-[14vmin] ${
          c.image ? "lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]" : ""
        }`}
      >
        <div>
          <FadeIn delay={d} reduce={reduce}>
            <Kicker>
              {main ? "Premio principal" : c.tier === "minor" ? "Premio menor" : "Premio"} {index + 1} de {total}
              {c.liveVote ? " · Se vota ahora" : ""}
            </Kicker>
            {total > 1 && total <= 40 && <AwardProgress index={index} total={total} reduce={reduce} />}
          </FadeIn>
          <h2 className="title-serif mt-[2vmin] text-[clamp(48px,8.5vw,160px)] leading-[0.98]">
            <LitTitle text={c.title} at={d + 0.25} reduce={reduce} />
          </h2>
          <Sweep delay={d + 0.55} reduce={reduce} />
          {c.description && (
            <FadeIn delay={d + 0.75} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[44ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
                {c.description}
              </p>
            </FadeIn>
          )}
          <FadeIn delay={d + 1} reduce={reduce}>
            <p className="mt-[3vmin] text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              {plural(c.nominees.length, "nominado", "nominados")}
            </p>
          </FadeIn>
          {c.presenter && (
            <FadeIn delay={d + 1.25} reduce={reduce}>
              <p className="mt-[3vmin] inline-flex flex-wrap items-baseline gap-x-3 rounded-md border-l-4 border-primary bg-surface/80 px-5 py-3">
                <span className="text-[clamp(13px,1.2vw,18px)] font-extrabold tracking-[0.06em] text-primary uppercase">
                  Entrega el premio
                </span>
                <span className="font-serif text-[clamp(24px,2.6vw,44px)] leading-none text-fg">
                  {c.presenter}
                </span>
              </p>
            </FadeIn>
          )}
        </div>
        {c.image && (
          <motion.div
            className="hidden lg:block"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: d + 0.1, duration: 0.3, ease: EASE_OUT }}
          >
            {/* La foto del premio, bajo su propio foco. */}
            <div
              className="card-lit relative mx-auto size-[min(64vh,36vw)]"
              style={{ "--at": `${d + 0.35}s` } as React.CSSProperties}
            >
              <div aria-hidden className="award-cone cone-on" />
              <div aria-hidden className="award-pool cone-on" />
              <div className="award-media kenburns relative size-full rounded-md shadow-lift">
                <AwardImage src={c.image} name={c.title} eager />
              </div>
            </div>
          </motion.div>
        )}
      </div>
      {main && <StageCurtain play="open" at={0.3} reduce={reduce} />}
    </div>
  );
}

/** Foco de luz que cae desde arriba sobre el premio. */
function Spotlight({ reduce }: { reduce: boolean }) {
  return (
    <motion.div
      aria-hidden
      className="spotlight pointer-events-none absolute inset-0"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: reduce ? 0 : 0.9, duration: 1.4, ease: "easeOut" }}
    />
  );
}

/** Marcador de por dónde va la gala: un tramo por premio. */
function AwardProgress({ index, total, reduce }: { index: number; total: number; reduce: boolean }) {
  return (
    <ol aria-hidden className="mt-[1.6vmin] flex max-w-[min(560px,80vw)] gap-[0.5vmin]">
      {Array.from({ length: total }, (_, i) => (
        <li
          key={i}
          className={`h-[0.7vmin] min-h-1 flex-1 overflow-hidden rounded-full ${i < index ? "bg-primary/60" : "bg-fg/15"}`}
        >
          {i === index && (
            <motion.span
              className="block h-full origin-left rounded-full bg-primary shadow-glow-primary"
              initial={reduce ? { opacity: 0 } : { scaleX: 0 }}
              animate={{ opacity: 1, scaleX: 1 }}
              transition={{ delay: 0.3, duration: 0.8, ease: EASE_OUT }}
            />
          )}
        </li>
      ))}
    </ol>
  );
}

/** Votación en directo: en la pantalla grande, QR y recuento; en el móvil, votar. */
function LiveVoteSlide({
  category: c,
  mode,
  liveVote,
  reduce,
}: {
  category: ShowCategory;
  mode: PresentationMode;
  liveVote: GalaPoll["liveVote"];
  reduce: boolean;
}) {
  const origin = useOrigin();
  const status = liveVote?.categoryId === c.id ? liveVote : null;
  const [mine, setMine] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const picked = mine ?? status?.mine ?? null;
  const canVote = mode === "follow";
  const [boxRef, box] = useElementSize<HTMLDivElement>(canVote);
  const layout = !box
    ? null
    : canVote
      ? touchCards(box.w)
      : fitCards(c.nominees.length, box.w, box.h, "none", Math.min(220, box.h * 0.6));

  async function vote(n: ShowNominee) {
    if (!canVote || sending || n.id === picked) return;
    setSending(n.id);
    const result = await castVote(c.id, n.id);
    setSending(null);
    if (result.ok) {
      setMine(n.id);
      toast.success(picked ? `Voto cambiado a ${n.name}` : `Has votado a ${n.name}`);
    } else {
      toast.error(result.error);
    }
  }

  return (
    <div
      className="relative flex h-full flex-col gap-[3vmin] p-[5vmin] pb-[16vmin] lg:flex-row lg:items-center"
      onClick={(e) => canVote && e.stopPropagation()}
    >
      <div className="shrink-0 lg:w-[38%]">
        <FadeIn reduce={reduce}>
          <Kicker>{c.title}</Kicker>
        </FadeIn>
        <h2 className="title-serif mt-[1.5vmin] text-[clamp(40px,6vw,110px)] leading-[0.98]">
          <MaskedWords text={canVote ? "Vota ahora" : "Vota desde el móvil"} delay={0.1} reduce={reduce} />
        </h2>
        <FadeIn delay={0.5} reduce={reduce}>
          <p className="mt-[2vmin] text-[clamp(16px,1.6vw,26px)] text-fg" aria-live="polite">
            {status ? (
              <>
                Han votado{" "}
                <b className="font-serif text-[1.5em] leading-none font-normal text-primary tabular">
                  {status.voters}
                </b>{" "}
                de {status.total}
              </>
            ) : mode === "local" ? (
              "La votación se abre cuando la gala esté en directo."
            ) : (
              "Abriendo la votación…"
            )}
          </p>
          {canVote && (
            <p className="mt-2 text-[16px] text-fg-mute">
              {picked ? "Tu voto está guardado. Puedes cambiarlo hasta que se cierre." : "Toca la foto de tu favorito."}
            </p>
          )}
        </FadeIn>
        {!canVote && origin && (
          <FadeIn delay={0.8} reduce={reduce} className="mt-[3vmin] hidden items-center gap-5 sm:flex">
            <QrCode
              text={`${origin}/presentacion`}
              size="min(26vh, 240px)"
              label="Código QR para abrir la gala en el móvil"
            />
            <p className="max-w-[18ch] text-[clamp(15px,1.3vw,20px)] leading-snug text-fg-mute">
              Escanéalo si aún no tienes la gala abierta en el móvil.
            </p>
          </FadeIn>
        )}
      </div>

      {/* Alto de la pantalla, no el de las fotos: si dependiera de ellas,
          tamaño y hueco se perseguirían sin parar. */}
      <div ref={boxRef} className="relative min-h-0 min-w-0 flex-1 overscroll-contain p-2 lg:self-stretch" style={{ overflowY: canVote || layout?.scroll ? "auto" : "visible" }}>
        {layout && (
          <ul
            className={`gala-cards grid justify-center ${layout.scroll ? "" : "h-full content-center"}`}
            style={{
              gridTemplateColumns: `repeat(${layout.cols}, ${layout.size}px)`,
              columnGap: layout.gapX,
              rowGap: layout.gapY,
            }}
          >
            {c.nominees.map((n, i) => {
              const isPicked = picked === n.id;
              const isSending = sending === n.id;
              const Frame = canVote ? "button" : "div";
              return (
                <motion.li
                  key={n.id}
                  className="award-card"
                  data-state={isPicked ? "picked" : "idle"}
                  style={{ width: layout.size }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2 + i * 0.05, duration: 0.5, ease: EASE_OUT }}
                >
                  <Frame
                    {...(canVote
                      ? {
                          type: "button" as const,
                          onClick: () => vote(n),
                          disabled: sending !== null,
                          "aria-pressed": isPicked,
                          "aria-label": isPicked ? `Tu voto: ${n.name}` : `Votar a ${n.name}`,
                        }
                      : {})}
                    className="award-frame"
                  >
                    <span className="award-media block">
                      <AwardImage src={n.image} name={n.name} eager />
                    </span>
                    <span
                      className="award-bar"
                      style={{ minHeight: layout.barH, fontSize: layout.barFont }}
                    >
                      {isSending ? (
                        <LoaderCircle size={16} className="animate-spin" aria-hidden />
                      ) : isPicked ? (
                        <>
                          <Check size={16} strokeWidth={3} aria-hidden />
                          Tu voto
                        </>
                      ) : canVote ? (
                        "Votar"
                      ) : (
                        "Nominado"
                      )}
                    </span>
                  </Frame>
                  <p
                    className={`award-title ${layout.nameLines === 2 ? "line-clamp-2" : "truncate"}`}
                    style={{ fontSize: layout.nameFont, marginTop: 8 }}
                  >
                    {n.name}
                  </p>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function NomineesSlide({
  castRoom,
  category: c,
  phase,
  onRevealEnd,
  sound,
  reduce,
  phone,
  me,
  bets,
  ranking,
  onBet,
}: {
  /** Deja libre la franja de abajo: ahí habla un personaje. */
  castRoom: boolean;
  category: ShowCategory;
  phase: Phase;
  onRevealEnd: () => void;
  sound: boolean;
  reduce: boolean;
  phone: boolean;
  me: string | null;
  bets: GalaBets | null;
  ranking: GalaPoll["ranking"];
  onBet: (nomineeId: string) => void;
}) {
  const style = c.revealStyle;
  const winners = winnersOf(c);
  // Se apagan primero los menos votados. Los ganadores nunca se apagan.
  // Sin votos no hay eliminación: el premio queda desierto.
  const loserIds =
    winners.length === 0
      ? []
      : c.nominees
          .map((n, position) => ({ n, position }))
          .filter(({ n }) => !winners.includes(n))
          .sort((a, b) => a.n.votes - b.n.votes || b.position - a.position)
          .map(({ n }) => n.id);
  const losers = loserIds;
  // El destape solo se reinicia si cambian los votos de verdad, no cada vez
  // que llegan los mismos datos desde el servidor: el efecto depende del texto.
  const plan = JSON.stringify([loserIds, winners.map((w) => w.id)]);
  // Podio: todos fuera de golpe menos los dos mejores, que salen de uno en uno.
  const bulk = style === "podium" ? Math.max(0, losers.length - 2) : 0;
  const [gone, setGone] = useState(0);
  const [crowned, setCrowned] = useState(false);
  const [envelope, setEnvelope] = useState<"hidden" | "in" | "open">("hidden");
  // Modo dramático: sala a oscuras, latidos y cuenta atrás.
  const [dark, setDark] = useState(false);
  const [beat, setBeat] = useState(0);
  const [count, setCount] = useState<number | null>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const cardRefs = useRef(new Map<string, HTMLElement>());
  const envelopeCard = useRef<HTMLDivElement>(null);
  const [boxRef, box] = useElementSize<HTMLDivElement>(phone);
  const latest = useRef({ sound, onRevealEnd, phone });
  useEffect(() => {
    latest.current = { sound, onRevealEnd, phone };
  });

  useEffect(() => {
    if (phase !== 1) return;
    const [losers, winnerIds] = JSON.parse(plan) as [string[], string[]];
    const bulk = style === "podium" ? Math.max(0, losers.length - 2) : 0;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const play = (fn: () => void) => {
      if (latest.current.sound) fn();
    };
    const hasWinner = winnerIds.length > 0;
    // t: cuándo entra el sobre (o, sin votos, cuándo se dice).
    let t: number;

    if (!hasWinner) {
      t = 400;
    } else if (style === "direct" || losers.length === 0) {
      // Directo: el sobre sin más.
      t = 600;
    } else if (style === "podium") {
      t = 800;
      if (bulk > 0) {
        at(t, () => {
          setGone(bulk);
          play(tick);
        });
      }
      for (let k = bulk; k < losers.length; k++) {
        t += bulk > 0 || k > bulk ? 2000 : 0;
        const value = k + 1;
        at(t, () => {
          setGone(value);
          play(tick);
        });
      }
      t += 1500;
    } else {
      // Rápido al principio; los últimos se hacen esperar. El último que
      // queda no se va hasta que se abre el sobre.
      const quick = Math.max(300, Math.min(900, 5200 / Math.max(1, losers.length)));
      t = 900;
      losers.forEach((_, k) => {
        const fromEnd = losers.length - k;
        if (k > 0) t += fromEnd === 1 ? 2000 : fromEnd === 2 ? 1300 : quick;
        if (fromEnd === 1) return;
        at(t, () => {
          setGone(k + 1);
          play(tick);
        });
      });
    }

    let stopRoll = () => {};
    if (!hasWinner) {
      at(t + 700, () => latest.current.onRevealEnd());
    } else {
      // Se apagan las luces y late el corazón, cada vez más deprisa.
      at(0, () => setDark(true));
      const beats = heartbeatTimes(250, t);
      beats.forEach((ms, k) =>
        at(ms, () => {
          setBeat((b) => b + 1);
          play(() => heartbeat(k / Math.max(1, beats.length)));
          if (latest.current.phone) buzz([45, 110, 35]);
        }),
      );
      // El sobre entra, tiembla con el redoble, cuenta atrás y se abre.
      const open = t + 3400;
      at(t, () => {
        setEnvelope("in");
        if (latest.current.sound) stopRoll = drumroll((open - t) / 1000);
      });
      for (const n of [3, 2, 1]) {
        at(open - n * 1000, () => {
          setCount(n);
          if (latest.current.phone) buzz(n === 1 ? 420 : 220);
        });
      }
      at(open, () => {
        stopRoll();
        setCount(null);
        setEnvelope("open");
      });
      at(open + 900, () => {
        setDark(false);
        setCrowned(true);
        play(fanfare);
        if (!reduce) burstFrom(envelopeCard.current ?? undefined);
      });
      at(open + 2800, () => setEnvelope("hidden"));
      at(open + 3600, () => {
        const el = cardRefs.current.get(winnerIds[0]);
        if (el) {
          const r = el.getBoundingClientRect();
          setOrigin({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
        }
        latest.current.onRevealEnd();
      });
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      stopRoll();
    };
  }, [phase, plan, reduce, style]);

  const isCrowned = crowned || phase === 2;
  let removedCount = phase === 2 ? losers.length : phase === 1 ? gone : 0;
  if (isCrowned) removedCount = losers.length;
  const removed = new Set(losers.slice(0, removedCount));
  const remaining = c.nominees.length - removed.size;
  const deserted = winners.length === 0 && phase >= 1;
  const finalists =
    style === "eliminate" &&
    phase === 1 &&
    !isCrowned &&
    losers.length > 0 &&
    remaining === winners.length + 1;

  /** Puesto en el podio de un nominado que ya ha salido. */
  function placeOf(id: string) {
    if (style !== "podium") return null;
    const k = losers.indexOf(id);
    if (k < bulk || !removed.has(id)) return null;
    return losers.length - k === 2 ? "Tercero" : "Segundo";
  }

  const canBet = phone && phase === 0 && Boolean(bets?.open);
  let heading = "Y el premio es para…";
  if (phase === 0) heading = canBet ? (bets?.mine ? "Apuesta hecha" : "¿Quién gana? Toca tu apuesta") : "Los nominados";
  else if (deserted) heading = "Sin votos";
  else if (isCrowned) heading = winners.length > 1 ? "¡Empate!" : "¡Tenemos ganador!";
  else if (envelope !== "hidden") heading = "El sobre, por favor";
  else if (style === "podium" && removedCount > bulk) {
    heading = losers.length - removedCount === 0 ? "Segundo puesto" : "Tercer puesto";
  } else if (style === "podium" && removedCount === bulk && bulk > 0) heading = "El podio";
  else if (finalists) heading = remaining === 2 ? "Mano a mano" : "Los finalistas";

  const showCounter =
    style === "eliminate" && phase === 1 && !isCrowned && !deserted && losers.length > 0;
  const layout = box
    ? fitCards(c.nominees.length, box.w, box.h, "auto", Math.min(440, box.h * 0.62))
    : null;

  return (
    <div className={`relative flex h-full flex-col p-[5vmin] ${castRoom ? "pb-[max(14vmin,29vh)]" : "pb-[14vmin]"}`}>
      <motion.div
        aria-hidden
        className="vignette pointer-events-none absolute inset-0"
        initial={false}
        animate={{ opacity: phase >= 1 ? 1 : 0 }}
        transition={{ duration: 1.6, ease: "easeInOut" }}
      />

      <div className="relative flex items-end justify-between gap-6">
        <div className="min-w-0">
          <Kicker>{c.title}</Kicker>
          <div className="mt-[1vmin] h-[clamp(40px,7.5vh,84px)]">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h2
                key={heading}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
                transition={{ duration: 0.3, ease: EASE_OUT }}
                className="title-serif truncate text-[clamp(32px,4.6vw,75px)] leading-[1.05]"
              >
                {heading}
              </motion.h2>
            </AnimatePresence>
          </div>
        </div>
        {phase === 0 && bets && bets.total > 0 && !phone && (
          <div className="shrink-0 text-right" aria-live="polite">
            <p className="text-[clamp(13px,1.2vw,18px)] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              Apuestas de la sala
            </p>
            <p className="font-serif text-[clamp(44px,5.2vw,88px)] leading-none text-primary tabular">{bets.total}</p>
          </div>
        )}
        {showCounter && (
          <div className="shrink-0 text-right" aria-live="polite">
            <p className="text-[clamp(13px,1.2vw,18px)] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
              Quedan
            </p>
            <p className="relative h-[clamp(44px,5.2vw,88px)] overflow-hidden font-serif text-[clamp(44px,5.2vw,88px)] leading-none text-primary tabular">
              <AnimatePresence initial={false} mode="popLayout">
                <motion.span
                  key={remaining}
                  className="block"
                  initial={reduce ? { opacity: 0 } : { y: "100%" }}
                  animate={reduce ? { opacity: 1 } : { y: "0%" }}
                  exit={reduce ? { opacity: 0 } : { y: "-100%" }}
                  transition={{ duration: 0.25, ease: EASE_OUT }}
                >
                  {remaining}
                </motion.span>
              </AnimatePresence>
            </p>
          </div>
        )}
      </div>

      <div
        ref={boxRef}
        className="relative mt-[2vmin] min-h-0 flex-1 p-5"
        style={{ overflowY: phone || layout?.scroll ? "auto" : "visible" }}
      >
        {layout && (
          <ul
            className={`gala-cards grid justify-center ${layout.scroll ? "" : "h-full content-center"}`}
            style={{
              gridTemplateColumns: `repeat(${layout.cols}, ${layout.size}px)`,
              columnGap: layout.gapX,
              rowGap: layout.gapY,
            }}
          >
            {c.nominees.map((n, i) => {
              const won = isCrowned && winners.includes(n);
              const place = placeOf(n.id);
              const out = (removed.has(n.id) && !place) || deserted;
              const myBet = phase === 0 && bets?.mine === n.id;
              const share = phase === 0 && bets && bets.total > 0 ? (bets.counts[n.id] ?? 0) / bets.total : null;
              const state = won
                ? "winner"
                : myBet
                  ? "picked"
                  : place
                    ? "placed"
                    : out
                      ? "out"
                      : finalists
                        ? "finalist"
                        : "idle";
              const label = myBet
                ? "Tu apuesta"
                : share !== null
                  ? `${Math.round(share * 100)}% de la sala`
                  : won
                ? "Ganador"
                : place
                  ? place
                  : out
                    ? deserted
                      ? "Sin votos"
                      : "Fuera"
                    : finalists
                      ? "Finalista"
                      : "Nominado";
              return (
                <motion.li
                  key={n.id}
                  ref={(el) => {
                    if (el) cardRefs.current.set(n.id, el);
                    else cardRefs.current.delete(n.id);
                  }}
                  className="award-card card-lit"
                  data-state={state}
                  style={
                    {
                      width: layout.size,
                      "--at": `${(0.25 + i * Math.min(0.12, 1.2 / c.nominees.length)).toFixed(2)}s`,
                    } as React.CSSProperties
                  }
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    delay: 0.15 + i * Math.min(0.07, 0.9 / c.nominees.length),
                    duration: 0.55,
                    ease: EASE_OUT,
                  }}
                >
                  <BetFrame
                    phone={phone}
                    canBet={canBet}
                    label={`Apostar por ${n.name}`}
                    pressed={myBet}
                    onBet={() => onBet(n.id)}
                  >
                    <div className="award-media">
                      <AwardImage src={n.image} name={n.name} eager />
                    </div>
                    <div
                      className="award-bar relative overflow-hidden"
                      style={{ minHeight: layout.barH, fontSize: layout.barFont }}
                    >
                      {share !== null && !myBet && (
                        <motion.span
                          aria-hidden
                          className="absolute inset-y-0 left-0 w-full origin-left bg-primary/35"
                          initial={false}
                          animate={{ scaleX: share }}
                          transition={{ duration: 0.6, ease: EASE_OUT }}
                        />
                      )}
                      <span className="relative">{label}</span>
                    </div>
                  </BetFrame>
                  <p
                    className={`award-title ${layout.nameLines === 2 ? "line-clamp-2" : "truncate"}`}
                    style={{ fontSize: layout.nameFont, marginTop: 10 }}
                  >
                    {n.name}
                  </p>
                  {layout.showSub && n.achievement && (
                    <p
                      className="award-sub line-clamp-2"
                      style={{ fontSize: layout.subFont }}
                    >
                      {n.achievement}
                    </p>
                  )}
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>

      <AnimatePresence>
        {phase === 1 && envelope !== "hidden" && (
          <Envelope
            key="sobre"
            title={c.title}
            names={winners.map((w) => w.name)}
            open={envelope === "open"}
            reduce={reduce}
            cardRef={envelopeCard}
          />
        )}
      </AnimatePresence>

      {phase === 1 && <DramaLayer beat={beat} count={count} dark={dark} reduce={reduce} />}

      {phase === 2 && (
        <WinnerReveal
          category={c}
          winners={winners}
          origin={origin}
          reduce={reduce}
          bets={bets}
          ranking={ranking}
          phone={phone}
        />
      )}

      {phone && me && isCrowned && winners.some((w) => w.userId === me) && (
        <YouWon id={c.id} title={c.title} reduce={reduce} />
      )}
    </div>
  );
}

/** Tarjeta de nominado: en el móvil, mientras se puede, se toca para apostar. */
function BetFrame({
  phone,
  canBet,
  label,
  pressed,
  onBet,
  children,
}: {
  phone: boolean;
  canBet: boolean;
  label: string;
  pressed: boolean;
  onBet: () => void;
  children: React.ReactNode;
}) {
  // En el móvil es siempre el mismo botón, abierto o cerrado: si cambiara de
  // elemento, la foto se cargaría y se animaría otra vez.
  if (!phone) {
    return (
      <div className="award-frame" style={SLOW_FRAME}>
        {children}
      </div>
    );
  }
  return (
    <button
      type="button"
      className="award-frame w-full text-left"
      style={SLOW_FRAME}
      disabled={!canBet}
      aria-pressed={pressed}
      aria-label={canBet ? label : undefined}
      onClick={(e) => {
        e.stopPropagation();
        onBet();
      }}
    >
      {children}
    </button>
  );
}

/** Tras el sobre: quién de la sala acertó y quién conoce mejor al grupo. */
function BetResults({
  bets,
  ranking,
  winnerIds,
  phone,
  reduce,
}: {
  bets: GalaBets;
  ranking: GalaPoll["ranking"];
  winnerIds: string[];
  phone: boolean;
  reduce: boolean;
}) {
  const right = bets.right ?? [];
  const mine = ranking.findIndex((r) => r.me);
  const top = ranking.filter((r) => r.hits > 0).slice(0, 3);
  if (phone) {
    if (!bets.mine) return null;
    const hit = winnerIds.includes(bets.mine);
    return (
      <FadeIn delay={2.4} reduce={reduce}>
        <p className={`chip mt-[3vmin] min-h-11 px-4 text-[16px] ${hit ? "bg-primary text-on-primary" : "bg-surface text-fg"}`}>
          {hit ? "¡Acertaste tu apuesta!" : "Esta vez no acertaste"}
          {mine >= 0 && ` · vas ${mine + 1}º con ${plural(ranking[mine].hits, "acierto", "aciertos")}`}
        </p>
      </FadeIn>
    );
  }
  return (
    <FadeIn delay={2.6} reduce={reduce}>
      <div className="mt-[3vmin] max-w-[52ch] rounded-md bg-surface/80 p-[2vmin] backdrop-blur-[20px]">
        <p className="text-[clamp(13px,1.2vw,18px)] font-extrabold tracking-[0.06em] text-primary uppercase">
          {right.length === 0
            ? `Nadie lo vio venir (${plural(bets.total, "apuesta", "apuestas")})`
            : `Acertaron ${right.length} de ${bets.total}`}
        </p>
        {right.length > 0 && (
          <p className="mt-1 text-[clamp(16px,1.6vw,26px)] leading-snug text-fg">{joinNames(right.slice(0, 8))}{right.length > 8 ? "…" : ""}</p>
        )}
        {top.length > 0 && (
          <p className="mt-[1.5vmin] text-[clamp(14px,1.3vw,20px)] text-fg-mute">
            Quién conoce mejor al grupo:{" "}
            {top.map((r, i) => (
              <span key={r.name}>
                {i > 0 && ", "}
                <b className="text-fg">{r.name}</b> {r.hits}
              </span>
            ))}
          </p>
        )}
      </div>
    </FadeIn>
  );
}

function WinnerReveal({
  category: c,
  winners,
  origin,
  reduce,
  bets,
  ranking,
  phone,
}: {
  category: ShowCategory;
  winners: ShowNominee[];
  origin: { x: number; y: number } | null;
  reduce: boolean;
  bets: GalaBets | null;
  ranking: GalaPoll["ranking"];
  phone: boolean;
}) {
  useCelebration(winners.length > 0, reduce);

  if (winners.length === 0) {
    return (
      <div className="stage-night absolute inset-0 z-10 grid place-items-center p-[6vmin] text-center">
        <div>
          <Kicker>{c.title}</Kicker>
          <h2 className="title-serif mt-[2vmin] text-[clamp(48px,7vw,120px)] leading-[1]">
            Nadie votó
          </h2>
          <p className="mt-4 text-[clamp(18px,1.8vw,28px)] text-fg-mute">
            El premio queda desierto.
          </p>
        </div>
      </div>
    );
  }

  const at = origin ? `${origin.x}px ${origin.y}px` : "50% 55%";
  const tie = winners.length > 1;
  const single = winners[0];
  const quotes = winners.flatMap((w) => w.reasons).slice(0, 3);

  return (
    <motion.div
      className="stage-warm absolute inset-0 z-10 overflow-hidden"
      initial={reduce ? { opacity: 0 } : { clipPath: `circle(0% at ${at})` }}
      animate={reduce ? { opacity: 1 } : { clipPath: `circle(150% at ${at})` }}
      transition={{ duration: reduce ? 0.4 : 1, ease: EASE_IN_OUT }}
    >
      <Backdrop src={c.background ?? (tie ? null : single.image)} reduce={reduce} />
      <Beams at={0.6} reduce={reduce} />
      {!reduce && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="light-rays top-1/2 left-1/2 lg:left-[30%]" />
        </div>
      )}
      <Embers count={32} reduce={reduce} />
      {!reduce && <div aria-hidden className="winner-flash" />}
      <div className="relative grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] pb-[14vmin] lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <div className="relative flex items-start justify-center gap-[2.5vmin] pt-6">
          {winners.slice(0, 3).map((w, i) => (
            <motion.div
              key={w.id}
              className="award-card w-full max-w-[min(56vh,100%)]"
              data-state="winner"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.18, rotate: i % 2 ? 3 : -3 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ delay: 0.45 + i * 0.14, type: "spring", duration: 0.9, bounce: 0.22 }}
            >
              <div className="award-frame">
                <div className="award-media">
                  <AwardImage src={w.image} name={w.name} eager />
                </div>
                <div className="award-bar text-[clamp(15px,1.5vw,22px)]">Ganador</div>
                <span aria-hidden className="winner-shine" />
              </div>
            </motion.div>
          ))}
        </div>
        <div>
          <FadeIn delay={0.5} reduce={reduce}>
            <Kicker>{tie ? `Empate en ${c.title}` : `Se lleva ${c.title}`}</Kicker>
          </FadeIn>
          <h2 className="title-serif mt-[2vmin] text-[clamp(48px,9vw,170px)] leading-[0.98] text-fg">
            <LitTitle text={joinNames(winners.map((w) => w.name))} at={0.75} reduce={reduce} />
          </h2>
          <Sweep delay={1} reduce={reduce} />
          {!tie && single.achievement && (
            <FadeIn delay={1.2} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
                {single.achievement}
              </p>
            </FadeIn>
          )}
          {!c.hideVotes && (
            <FadeIn delay={1.4} reduce={reduce}>
              <p className="chip mt-[3vmin] min-h-11 bg-primary px-4 text-[16px] text-on-primary tabular">
                <CountUp to={single.votes} delay={1.5} duration={1} reduce={reduce} />
                {single.votes === 1 ? " voto" : " votos"} de {c.totalVotes}
                {tie ? " cada uno" : ""}
              </p>
            </FadeIn>
          )}
          {bets && bets.total > 0 && bets.right !== null && (
            <BetResults
              bets={bets}
              ranking={ranking}
              winnerIds={winners.map((w) => w.id)}
              phone={phone}
              reduce={reduce}
            />
          )}
          {quotes.length > 0 && (
            <FadeIn delay={2} reduce={reduce}>
              <p className="mt-[3vmin] text-[clamp(13px,1.2vw,18px)] font-extrabold tracking-[0.06em] text-primary uppercase">
                Lo que dijisteis
              </p>
              <ul className="mt-2 max-w-[46ch] space-y-1.5">
                {quotes.map((q, i) => (
                  <li key={i} className="font-serif text-[clamp(18px,1.8vw,30px)] leading-snug text-fg">
                    «{q}»
                  </li>
                ))}
              </ul>
            </FadeIn>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function ResultsSlide({
  category: c,
  reduce,
}: {
  category: ShowCategory;
  reduce: boolean;
}) {
  const ranked = [...c.nominees].sort((a, b) => b.votes - a.votes);
  const max = Math.max(1, ranked[0]?.votes ?? 0);
  const top = ranked[0]?.votes ?? 0;
  const winnerCount = top > 0 ? ranked.filter((x) => x.votes === top).length : 0;
  const [boxRef, box] = useElementSize<HTMLDivElement>();

  // Con muchos nominados, dos columnas; la altura de fila se ajusta a la pantalla.
  const n = ranked.length;
  const cols = box && n > 8 && box.w >= 900 ? 2 : 1;
  const perCol = Math.ceil(n / cols);
  const fitRow = box ? box.h / (perCol * 1.22) : 60;
  const rowH = Math.round(Math.max(36, Math.min(84, fitRow)));
  const scroll = fitRow < 36;
  const gapY = Math.round(rowH * 0.22);
  // Se rellenan de abajo arriba: la barra ganadora es la última.
  const barStep = Math.min(0.16, 1.6 / Math.max(1, n));
  const barDelay = (i: number) => 0.4 + (n - 1 - i) * barStep + (i === 0 ? 0.3 : 0);

  return (
    <div className="flex h-full flex-col p-[6vmin] pb-[14vmin]">
      <FadeIn reduce={reduce}>
        <Kicker>{c.title}</Kicker>
        <h2 className="title-serif mt-[1.5vmin] text-[clamp(36px,5vw,75px)] leading-[1.05]">
          Así votasteis
        </h2>
        <p className="mt-2 text-[clamp(16px,1.5vw,24px)] text-fg-mute">
          {plural(c.totalVotes, "voto", "votos")} en total.
          {top > 0 && (winnerCount > 1 ? " Empate en cabeza." : ` Gana ${ranked[0].name}.`)}
        </p>
      </FadeIn>

      <div
        ref={boxRef}
        className="mt-[4vmin] min-h-0 flex-1"
        style={{ overflowY: scroll ? "auto" : "visible" }}
      >
        {box && (
          <ol
            className={`grid ${scroll ? "" : "h-full content-center"}`}
            style={{
              gridAutoFlow: "column",
              gridTemplateRows: `repeat(${perCol}, ${rowH}px)`,
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
              columnGap: "5vmin",
              rowGap: gapY,
              fontSize: rowH * 0.36,
            }}
          >
            {ranked.map((nominee, i) => {
              const winner = top > 0 && nominee.votes === top;
              return (
                <motion.li
                  key={nominee.id}
                  className="grid items-center gap-[0.7em]"
                  style={{
                    gridTemplateColumns: `${Math.round(rowH * 0.9)}px minmax(0, ${cols === 2 ? 8 : 11}em) minmax(0, 1fr) 4.6em`,
                  }}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 + i * 0.06, duration: 0.45, ease: EASE_OUT }}
                >
                  <span
                    className={`award-media block rounded-sm ${winner ? "ring-2 ring-primary" : ""}`}
                    style={{ width: Math.round(rowH * 0.9), height: Math.round(rowH * 0.9) }}
                  >
                    <AwardImage src={nominee.image} name={nominee.name} eager />
                  </span>
                  <span
                    className={`truncate font-extrabold uppercase ${
                      winner ? "text-primary" : "text-fg"
                    }`}
                  >
                    {nominee.name}
                  </span>
                  <span
                    className="overflow-hidden rounded-xs bg-slate"
                    style={{ height: Math.max(10, Math.round(rowH * 0.3)) }}
                  >
                    <motion.span
                      className={`block h-full origin-left ${
                        winner ? "bg-primary shadow-glow-primary" : "bg-teal"
                      }`}
                      initial={reduce ? { opacity: 0, scaleX: nominee.votes / max } : { scaleX: 0 }}
                      animate={{ opacity: 1, scaleX: nominee.votes / max }}
                      transition={{ delay: barDelay(i), duration: 1.1, ease: EASE_OUT }}
                    />
                  </span>
                  <span className="flex items-baseline justify-end gap-[0.3em] leading-none">
                    <span
                      className={`font-serif tabular ${winner ? "text-primary" : "text-fg"}`}
                      style={{ fontSize: rowH * 0.62 }}
                    >
                      <CountUp to={nominee.votes} delay={barDelay(i)} duration={1.1} reduce={reduce} />
                    </span>
                    {c.totalVotes > 0 && (
                      <span className="font-bold text-fg-mute tabular" style={{ fontSize: rowH * 0.26 }}>
                        {Math.round((nominee.votes / c.totalVotes) * 100)}%
                      </span>
                    )}
                  </span>
                </motion.li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

/** Diapositiva de texto: una pausa, un brindis, un aviso. */
function TextSlide({ slide, reduce }: { slide: ShowSlide; reduce: boolean }) {
  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <Embers count={20} reduce={reduce} />
      <div
        className={`relative grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] pb-[14vmin] ${
          slide.image ? "lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]" : ""
        }`}
      >
        <div>
          <h2 className="title-serif text-[clamp(52px,9vw,170px)] leading-[0.98]">
            <MaskedWords text={slide.title} delay={0.1} reduce={reduce} />
          </h2>
          <Sweep delay={0.6} reduce={reduce} />
          {slide.body && (
            <FadeIn delay={0.8} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[40ch] text-[clamp(18px,2vw,32px)] leading-snug whitespace-pre-line text-fg">
                {slide.body}
              </p>
            </FadeIn>
          )}
        </div>
        {slide.image && (
          <motion.div
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3, duration: 0.9, ease: EASE_OUT }}
          >
            <div className="award-media kenburns mx-auto size-[min(62vh,80vw)] rounded-md shadow-glow lg:size-[min(70vh,38vw)]">
              <AwardImage src={slide.image} name={slide.title} eager />
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}

/** Pase de fotos de una carpeta del álbum, una cada pocos segundos. */
function PhotosSlide({ slide, reduce }: { slide: ShowSlide; reduce: boolean }) {
  const [shown, setShown] = useState(0);
  const count = slide.photos.length;

  useEffect(() => {
    if (count < 2) return;
    const id = window.setInterval(() => setShown((i) => (i + 1) % count), 4500);
    return () => window.clearInterval(id);
  }, [count]);

  return (
    <div className="relative h-full overflow-hidden bg-bg">
      <AnimatePresence initial={false}>
        {count > 0 && (
          <motion.div
            key={shown}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1.2, ease: "easeInOut" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.photos[shown]}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-40 blur-2xl"
            />
            <motion.img
              src={slide.photos[shown]}
              alt=""
              className="absolute inset-0 h-full w-full object-contain"
              initial={reduce ? false : { scale: 1.06 }}
              animate={{ scale: 1 }}
              transition={{ duration: 5, ease: "linear" }}
            />
          </motion.div>
        )}
      </AnimatePresence>
      <div className="photos-shade absolute inset-0" />
      <div className="absolute inset-x-0 bottom-0 p-[6vmin] pb-[14vmin]">
        <FadeIn reduce={reduce}>
          <Kicker>{count ? plural(count, "foto", "fotos") : "Álbum"}</Kicker>
        </FadeIn>
        <h2 className="title-serif mt-[1.5vmin] text-[clamp(44px,7vw,130px)] leading-[0.98]">
          <MaskedWords text={slide.title} delay={0.1} reduce={reduce} />
        </h2>
        {slide.body && (
          <FadeIn delay={0.6} reduce={reduce}>
            <p className="mt-[2vmin] max-w-[44ch] text-[clamp(17px,1.8vw,28px)] leading-snug text-fg">
              {slide.body}
            </p>
          </FadeIn>
        )}
        {count === 0 && (
          <p className="mt-[2vmin] text-[clamp(16px,1.6vw,24px)] text-fg-mute">
            Esta carpeta todavía no tiene fotos.
          </p>
        )}
      </div>
    </div>
  );
}

/** Premio especial: lo decide quien organiza, sin votación. */
function AwardSlide({
  slide,
  phase,
  sound,
  reduce,
  phone,
  me,
  onRevealEnd,
}: {
  slide: ShowSlide;
  phase: Phase;
  sound: boolean;
  reduce: boolean;
  phone: boolean;
  me: string | null;
  onRevealEnd: () => void;
}) {
  const revealed = phase === 2;
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const envelopeCard = useRef<HTMLDivElement>(null);
  const latest = useRef({ sound, onRevealEnd, phone });
  useEffect(() => {
    latest.current = { sound, onRevealEnd, phone };
  });
  useEffect(() => {
    if (phase !== 1) return;
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    let stopRoll = () => {};
    if (latest.current.sound) stopRoll = drumroll(3.6);
    for (const n of [3, 2, 1]) {
      at(3600 - n * 1000, () => {
        setCount(n);
        if (latest.current.phone) buzz(n === 1 ? 420 : 220);
      });
    }
    at(3600, () => {
      stopRoll();
      setCount(null);
      setOpen(true);
    });
    at(4500, () => {
      if (latest.current.sound) fanfare();
      if (!reduce) burstFrom(envelopeCard.current ?? undefined);
    });
    at(6600, () => latest.current.onRevealEnd());
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      stopRoll();
    };
  }, [phase, reduce]);
  useCelebration(revealed, reduce);

  return (
    <div className={`relative h-full overflow-hidden ${revealed ? "stage-warm" : ""}`}>
      {revealed && !reduce && (
        <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
          <div className="light-rays top-1/2 left-1/2 lg:left-[30%]" />
        </div>
      )}
      {revealed && <Beams at={0.2} reduce={reduce} />}
      {!revealed && <Spotlight reduce={reduce} />}
      <Embers count={revealed ? 32 : 16} reduce={reduce} />
      <div
        className={`relative grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] pb-[14vmin] ${
          revealed && slide.image ? "lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]" : ""
        }`}
      >
        {revealed && slide.image && (
          <motion.div
            className="award-card mx-auto w-full max-w-[min(56vh,100%)]"
            data-state="winner"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.9, ease: EASE_OUT }}
          >
            <div className="award-frame">
              <div className="award-media">
                <AwardImage src={slide.image} name={slide.winnerName} eager />
              </div>
              <div className="award-bar text-[clamp(15px,1.5vw,22px)]">Premio especial</div>
            </div>
          </motion.div>
        )}
        <div key={revealed ? "won" : "intro"}>
          <FadeIn reduce={reduce}>
            <Kicker>{revealed ? `Se lleva ${slide.title}` : "Premio especial"}</Kicker>
          </FadeIn>
          <h2 className="title-serif mt-[2vmin] text-[clamp(48px,9vw,170px)] leading-[0.98]">
            <LitTitle text={revealed ? slide.winnerName : slide.title} at={0.25} reduce={reduce} />
          </h2>
          <Sweep delay={0.6} reduce={reduce} />
          {slide.body && (
            <FadeIn delay={0.8} reduce={reduce}>
              <p className="mt-[3vmin] max-w-[42ch] text-[clamp(18px,1.9vw,30px)] leading-snug whitespace-pre-line text-fg">
                {slide.body}
              </p>
            </FadeIn>
          )}
          {!revealed && (
            <FadeIn delay={1.1} reduce={reduce}>
              <p className="mt-[3vmin] text-[clamp(14px,1.3vw,20px)] font-extrabold tracking-[0.06em] text-fg-mute uppercase">
                Sin votación: lo decide la organización
              </p>
            </FadeIn>
          )}
        </div>
      </div>
      <AnimatePresence>
        {phase === 1 && (
          <Envelope
            key="sobre"
            title={slide.title}
            names={slide.winnerName ? [slide.winnerName] : []}
            open={open}
            reduce={reduce}
            cardRef={envelopeCard}
          />
        )}
      </AnimatePresence>
      {phase === 1 && <DramaLayer beat={0} count={count} dark={!open} reduce={reduce} />}
      {phone && me && (open || revealed) && slide.winnerUserId === me && (
        <YouWon id={slide.id} title={slide.title} reduce={reduce} />
      )}
    </div>
  );
}

function FinalSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  const [boxRef, box] = useElementSize<HTMLDivElement>();
  // En el orden de la gala: los principales, que van al final, cierran el palmarés.
  const list = data.categories;
  const n = list.length;
  const layout = box ? fitCards(n, box.w, box.h, "always", Math.min(380, box.h * 0.6)) : null;

  return (
    <div className="flex h-full flex-col p-[5vmin] pb-[14vmin]">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 className="title-serif text-[clamp(44px,6.5vw,120px)] leading-[0.98]">
          <LitTitle text="Palmarés" at={0.2} reduce={reduce} />
        </h2>
        <FadeIn delay={0.3} reduce={reduce}>
          <p className="text-[clamp(16px,1.7vw,26px)] text-fg-mute">
            {data.eventName}. Gracias por votar.
          </p>
        </FadeIn>
      </div>

      <div
        ref={boxRef}
        className="relative mt-[3vmin] min-h-0 flex-1 p-5"
        style={{ overflowY: layout?.scroll ? "auto" : "visible" }}
      >
        {layout && (
          <ul
            className={`gala-cards grid justify-center ${layout.scroll ? "" : "h-full content-center"}`}
            style={{
              gridTemplateColumns: `repeat(${layout.cols}, ${layout.size}px)`,
              columnGap: layout.gapX,
              rowGap: layout.gapY,
            }}
          >
            {list.map((c, i) => {
              const winners = winnersOf(c);
              return (
                <motion.li
                  key={c.id}
                  className={`award-card card-lit ${c.tier === "main" ? "palmares-main" : ""}`}
                  data-state={winners.length ? "picked" : "closed"}
                  style={{ width: layout.size, "--at": `${(0.55 + i * 0.12).toFixed(2)}s` } as React.CSSProperties}
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: 30, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ delay: 0.45 + i * 0.12, duration: 0.7, ease: EASE_OUT }}
                >
                  <div className="award-frame">
                    <div className="award-media">
                      <AwardImage
                        src={winners[0]?.image ?? null}
                        name={winners[0]?.name ?? c.title}
                        eager
                      />
                    </div>
                    <div
                      className="award-bar"
                      style={{ minHeight: layout.barH, fontSize: layout.barFont }}
                    >
                      {winners.length ? (c.tier === "main" ? "Premio principal" : "Ganador") : "Desierto"}
                    </div>
                  </div>
                  <p
                    className={`award-title ${layout.nameLines === 2 ? "line-clamp-2" : "truncate"}`}
                    style={{ fontSize: layout.nameFont, marginTop: 10 }}
                  >
                    {winners.length ? joinNames(winners.map((w) => w.name)) : "Sin votos"}
                  </p>
                  <p className="award-sub truncate" style={{ fontSize: layout.subFont }}>
                    {c.title}
                  </p>
                </motion.li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

/** La porra: quién acertó más ganadores. */
function PorraSlide({
  entries,
  players,
  reduce,
}: {
  entries: PorraEntry[];
  players: number;
  reduce: boolean;
}) {
  const best = entries[0]?.points ?? 0;
  const champions = best > 0 ? entries.filter((e) => e.points === best) : [];
  const top = entries.slice(0, 8);
  useCelebration(champions.length > 0, reduce);

  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <Embers count={24} reduce={reduce} />
      <div className="relative grid h-full items-center gap-[6vmin] overflow-y-auto p-[6vmin] pb-[14vmin] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div>
          <FadeIn reduce={reduce}>
            <Kicker>La porra · {plural(players, "jugador", "jugadores")}</Kicker>
          </FadeIn>
          <h2 className="title-serif mt-[2vmin] text-[clamp(44px,7vw,130px)] leading-[0.98]">
            <LitTitle text={champions.length > 1 ? "Pitonisos del año" : "Pitoniso del año"} at={0.25} reduce={reduce} />
          </h2>
          <Sweep delay={0.6} reduce={reduce} />
          <FadeIn delay={0.9} reduce={reduce}>
            <p className="mt-[3vmin] font-serif text-[clamp(40px,6vw,110px)] leading-none text-primary">
              {champions.length ? joinNames(champions.map((c) => c.name)) : "Nadie acertó"}
            </p>
            {champions.length > 0 && (
              <p className="mt-3 text-[clamp(16px,1.6vw,26px)] text-fg">
                {plural(best, "acierto", "aciertos")}
              </p>
            )}
          </FadeIn>
        </div>
        {top.length > 0 && (
          <ol className="space-y-[1.4vmin]">
            {top.map((e, i) => (
              <motion.li
                key={e.name}
                className={`grid grid-cols-[2.2em_minmax(0,1fr)_auto] items-center gap-4 rounded-md px-5 py-[1.4vmin] text-[clamp(16px,1.6vw,26px)] ${
                  best > 0 && e.points === best
                    ? "bg-primary text-on-primary shadow-glow-primary"
                    : i < 3
                      ? "bg-surface-deep/90 ring-1 ring-primary/40"
                      : "bg-surface/80"
                }`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, x: 24 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 1 + i * 0.08, duration: 0.5, ease: EASE_OUT }}
              >
                <span className={`font-serif tabular ${best > 0 && e.points === best ? "" : "text-primary"}`}>{i + 1}</span>
                <span className="truncate font-extrabold uppercase">{e.name}</span>
                <span className="font-serif text-[1.3em] leading-none tabular">{e.points}</span>
              </motion.li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

/** Quienes suben a saludar al final: cada persona premiada, una vez. */
function callersOf(data: ShowData) {
  const people = new Map<string, string | null>();
  const add = (name: string, image: string | null) => {
    if (name && !people.get(name)) people.set(name, image);
  };
  for (const c of data.categories) for (const w of winnersOf(c)) add(w.name, w.image);
  for (const x of data.slides) if (x.kind === "award") add(x.winnerName, x.image);
  return [...people].map(([name, image]) => ({ name, image })).slice(0, 14);
}

/** Cuándo saludan y cuándo empieza a cerrarse el telón, en segundos. */
function callTimes(people: number) {
  if (people === 0) return { bow: 0, close: 0.5 };
  const bow = 1.6 + people * 0.14;
  return { bow, close: bow + 3 };
}

/**
 * El final: los ganadores salen juntos, saludan, el telón se cierra y la
 * despedida se enciende sobre la tela, con fuegos artificiales.
 */
function OutroSlide({ data, reduce }: { data: ShowData; reduce: boolean }) {
  const callers = callersOf(data);
  const { bow, close } = callTimes(callers.length);
  const after = reduce ? 0 : close + 1.7;
  useEffect(() => {
    if (reduce) return;
    let shots = 0;
    let timer = 0;
    const shoot = () => {
      shots += 1;
      confetti({
        particleCount: 90,
        spread: 360,
        startVelocity: 32,
        ticks: 110,
        gravity: 0.9,
        scalar: 0.9,
        origin: { x: 0.12 + Math.random() * 0.76, y: 0.12 + Math.random() * 0.38 },
        colors: CONFETTI,
        zIndex: 45,
        disableForReducedMotion: true,
      });
      if (shots < 9) timer = window.setTimeout(shoot, 900);
    };
    timer = window.setTimeout(shoot, (after + 0.6) * 1000);
    return () => window.clearTimeout(timer);
  }, [reduce, after]);

  const perRow = callers.length > 7 ? Math.ceil(callers.length / 2) : Math.max(3, callers.length);
  return (
    <div className="stage-warm relative h-full overflow-hidden">
      <PhotoWall photos={data.photos} reduce={reduce} />
      <Beams at={0.2} reduce={reduce} />
      {!reduce && callers.length > 0 && (
        <div className="relative flex h-full flex-col items-center justify-center gap-[5vmin] px-[8vw] pt-[14vh] pb-[10vh] text-center">
          <h2 className="title-serif text-[clamp(32px,5vw,92px)] leading-[1]">
            <LitTitle text="Un aplauso para todos" at={0.4} reduce={reduce} />
          </h2>
          <ul className="flex flex-wrap items-end justify-center gap-x-[1.6vw] gap-y-[2.4vh]">
            {callers.map((p, i) => (
              <li
                key={p.name}
                className="curtain-call-item"
                style={
                  {
                    width: `min(${callers.length > 7 ? 19 : 30}vh, ${(76 / perRow).toFixed(2)}vw)`,
                    "--at": `${(0.7 + i * 0.14).toFixed(2)}s`,
                    "--bow": `${bow}s`,
                  } as React.CSSProperties
                }
              >
                <div className="curtain-call-bow">
                  <div className="award-media rounded-md shadow-glow">
                    <AwardImage src={p.image} name={p.name} eager />
                  </div>
                </div>
                <p className="mt-2 truncate text-[clamp(12px,1.3vw,22px)] font-extrabold text-fg uppercase">{p.name}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
      <StageCurtain play="close" at={close} valance reduce={reduce} />
      <motion.div
        aria-hidden
        className="closing-spot"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: after, duration: 0.8, ease: "easeOut" }}
      />
      <div className="absolute inset-0 z-[22] grid place-items-center overflow-y-auto px-[9vw] pt-[15vh] pb-[14vmin] text-center">
        <div className="flex flex-col items-center">
          <h2 className="title-serif max-w-[13ch] text-[clamp(50px,10vw,190px)] leading-[0.96] text-balance">
            <LitTitle text="Hasta el año que viene" at={after + 0.3} reduce={reduce} />
          </h2>
          <FadeIn delay={reduce ? 0 : after + 1.5} reduce={reduce}>
            <p className="mt-[4vmin] font-serif text-[clamp(22px,2.7vw,48px)] leading-tight text-balance text-primary">
              Gracias por venir a {data.eventName}.
            </p>
            {data.categories.length > 0 && (
              <p className="mt-[2vmin] text-[clamp(16px,1.5vw,24px)] text-fg">Este año: {tally(data, true)}.</p>
            )}
          </FadeIn>
        </div>
      </div>
    </div>
  );
}
