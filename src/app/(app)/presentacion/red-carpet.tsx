"use client";

import { Camera, Check, LoaderCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { prepareAlbumPhoto } from "@/lib/image-client";
import { shutter } from "@/lib/sound";
import type { Selfie } from "@/lib/types";
import { bigText } from "./ceremony";
import { EASE_OUT, Kicker, MaskedWords, rand } from "./stage";

const SHOW_MS = 5200;

/**
 * En la pantalla grande: cada selfie nuevo sale a pantalla completa, con
 * flashes de fotógrafos y el nombre como si llegara una estrella. Los que
 * ya estaban al abrir la pantalla no se repiten.
 */
export function RedCarpet({ selfies, sound, reduce }: { selfies: Selfie[]; sound: boolean; reduce: boolean }) {
  const [shownUpTo, setShownUpTo] = useState(() => Math.max(0, ...selfies.map((s) => s.at)));
  const current = selfies.find((s) => s.at > shownUpTo) ?? null;
  const latest = useRef(sound);
  useEffect(() => {
    latest.current = sound;
  });

  const currentAt = current?.at ?? null;
  useEffect(() => {
    if (currentAt === null) return;
    const timers = [window.setTimeout(() => setShownUpTo(currentAt), SHOW_MS)];
    if (latest.current) {
      for (const ms of [150, 420, 700, 1300, 1550, 2300, 3100]) {
        timers.push(window.setTimeout(shutter, ms));
      }
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [currentAt]);

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.at}
          className="red-carpet absolute inset-0 z-30 grid place-items-center overflow-hidden p-[5vmin]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4, ease: EASE_OUT }}
          aria-live="polite"
        >
          <div aria-hidden className="red-carpet-floor absolute inset-x-0 bottom-0 h-[45%]" />
          {!reduce &&
            Array.from({ length: 14 }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="camera-flash"
                style={{
                  left: `${4 + rand(i, current.at % 997) * 92}%`,
                  top: `${8 + rand(i + 40, current.at % 991) * 70}%`,
                  animationDelay: `${0.1 + rand(i + 80, current.at % 983) * 3.2}s`,
                }}
              />
            ))}
          {!reduce && <div aria-hidden className="camera-flash-full absolute inset-0" />}
          <div className="relative flex flex-col items-center gap-[3vmin] text-center lg:flex-row lg:gap-[6vmin] lg:text-left">
            <motion.div
              className="selfie-frame"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85, rotate: -8 }}
              animate={{ opacity: 1, scale: 1, rotate: -3 }}
              transition={{ duration: 0.8, ease: EASE_OUT }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={current.photo} alt={`Selfie de ${current.name}`} className="h-[min(56vh,60vw)] w-auto max-w-[70vw] object-cover" />
            </motion.div>
            <div>
              <Kicker>Llega a la alfombra roja</Kicker>
              <p className="stage-name title-serif mt-[1.5vmin] text-fg" style={bigText(current.name, 44, 10)}>
                <MaskedWords text={current.name} delay={0.35} reduce={reduce} />
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** En el móvil, en la sala de espera: hazte el selfie para entrar a lo grande. */
export function SelfieButton() {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview);
  }, [preview]);

  async function send(file: File) {
    setBusy(true);
    try {
      const photo = await prepareAlbumPhoto(file);
      const body = new FormData();
      body.append("full", photo.full, "selfie");
      body.append("thumb", photo.thumb, "miniatura");
      body.append("width", String(photo.width));
      body.append("height", String(photo.height));
      body.append("takenAt", new Date().toISOString());
      body.append("selfie", "1");
      const response = await fetch("/api/album", { method: "POST", body });
      if (!response.ok) {
        const json = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error ?? "No se pudo subir el selfie.");
      }
      setPreview(URL.createObjectURL(photo.thumb));
      toast.success("¡Sales en la pantalla grande!");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No se pudo subir el selfie.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-4" onClick={(e) => e.stopPropagation()}>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Tu selfie" className="size-16 rounded-full border-2 border-primary object-cover" />
      )}
      <button
        type="button"
        className="btn btn-primary btn-lg"
        onClick={() => input.current?.click()}
        disabled={busy}
      >
        {busy ? (
          <LoaderCircle size={20} className="animate-spin" aria-hidden />
        ) : preview ? (
          <Check size={20} aria-hidden />
        ) : (
          <Camera size={20} aria-hidden />
        )}
        {busy ? "Subiendo…" : preview ? "Repetir el selfie" : "Selfie para la alfombra roja"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="user"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void send(file);
        }}
      />
    </div>
  );
}
