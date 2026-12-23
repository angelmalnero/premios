"use client";

import { useEffect, useRef, useState } from "react";
import type { CharacterVoice } from "@/lib/characters";
import { type Mouth, speak } from "@/lib/speech";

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
    stopRef.current = speak({
      text,
      voice,
      silent: false,
      onProgress: (_, shape) => setMouth(shape),
      onEnd: stop,
    });
  }

  return { saying, mouth, say, stop };
}
