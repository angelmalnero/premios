"use client";

import { MessageCircle, Send, X } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";

export type WallMessage = { id: string; name: string; text: string; y: number };

const MAX = 80;

/** Mensajes que cruzan la pantalla de lado a lado, con quién los manda. */
export function MessageWall({ messages, reduce }: { messages: WallMessage[]; reduce: boolean }) {
  return (
    <div aria-live="polite" className="pointer-events-none absolute inset-0 z-[46] overflow-hidden">
      {messages.map((m) => (
        <motion.div
          key={m.id}
          className="absolute left-0 max-w-[min(70vw,900px)] rounded-full bg-surface/90 px-[2.4vmin] py-[1.2vmin] whitespace-nowrap shadow-float backdrop-blur-[20px]"
          style={{ top: `${m.y}%` }}
          initial={reduce ? { opacity: 0, x: "30vw" } : { x: "100vw" }}
          animate={reduce ? { opacity: [0, 1, 1, 0] } : { x: "-100%" }}
          transition={{ duration: reduce ? 8 : 13, ease: "linear" }}
        >
          <span className="text-[clamp(14px,1.4vw,22px)] font-extrabold text-primary uppercase">{m.name}</span>{" "}
          <span className="text-[clamp(18px,2vw,32px)] text-fg">{m.text}</span>
        </motion.div>
      ))}
    </div>
  );
}

/** Botón del móvil para escribir al muro. */
export function MessageComposer({ onSend }: { onSend: (text: string) => Promise<boolean> }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  if (!open) {
    return (
      <button type="button" className="reaction-btn" onClick={() => setOpen(true)} aria-label="Escribir en la pantalla">
        <MessageCircle size={22} aria-hidden />
      </button>
    );
  }
  return (
    <form
      className="fixed inset-x-3 bottom-24 z-[55] flex items-center gap-2 rounded-md bg-surface p-2 shadow-float"
      onSubmit={async (e) => {
        e.preventDefault();
        const value = text.trim();
        if (!value) return;
        setBusy(true);
        const ok = await onSend(value);
        setBusy(false);
        if (ok) {
          setText("");
          setOpen(false);
        }
      }}
    >
      <input
        className="field min-w-0 flex-1"
        autoFocus
        maxLength={MAX}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Sale en la pantalla grande"
        aria-label="Mensaje para la pantalla grande"
      />
      <button type="submit" className="btn btn-primary btn-icon" disabled={busy || !text.trim()} aria-label="Mandar">
        <Send size={18} aria-hidden />
      </button>
      <button type="button" className="btn btn-ghost btn-icon" onClick={() => setOpen(false)} aria-label="Cerrar">
        <X size={18} aria-hidden />
      </button>
    </form>
  );
}
