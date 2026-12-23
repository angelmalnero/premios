"use client";

import { useEffect, useRef, useState } from "react";
import type { CharacterVoice } from "@/lib/characters";
import { toast } from "sonner";
import { type Mouth, speak } from "@/lib/speech";
import { loadClip } from "@/lib/voice-clips";

/** Para escuchar una frase mientras se edita. Una a la vez. */
export function useSpeaker() {
  const [saying, setSaying] = useState<string | null>(null);
  const [mouth, setMouth] = useState<Mouth>(0);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), []);

  function stop() {
    stopRef.current?.();
    stopRef.current = null;
    setSaying(null);
    setMouth(0);
  }

  function say(id: string, text: string, voice: CharacterVoice) {
    stop();
    if (!text.trim()) return;
    setSaying(id);
    const start = () => {
      stopRef.current = speak({
        text: text.trim(),
        voice,
        silent: false,
        onProgress: (_, shape) => setMouth(shape),
        onEnd: stop,
      });
    };
    if (!voice.clone) return start();
    // La primera vez hay que crear la frase: si falla, aquí se dice por qué.
    let cancelled = false;
    stopRef.current = () => {
      cancelled = true;
    };
    loadClip(voice, text.trim()).then(
      () => {
        if (!cancelled) start();
      },
      (e: unknown) => {
        if (cancelled) return;
        toast.error(e instanceof Error ? e.message : "No se pudo crear la frase.");
        stop();
      },
    );
  }

  return { saying, mouth, say, stop };
}
