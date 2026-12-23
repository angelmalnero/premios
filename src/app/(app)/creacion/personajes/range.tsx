"use client";

export function Range({
  label,
  hint,
  min,
  max,
  step = 0.05,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="mt-3 block">
      <span className="flex justify-between gap-3 text-[15px] font-bold text-fg">
        {label}
        {hint && <span className="font-normal text-fg-mute">{hint}</span>}
      </span>
      <input type="range" className="mt-1 h-8 w-full accent-(--color-primary)" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
