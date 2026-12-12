export const TIME_ZONE = "Europe/Madrid";

const dateTime = new Intl.DateTimeFormat("es-ES", {
  timeZone: TIME_ZONE,
  weekday: "long",
  day: "numeric",
  month: "long",
  hour: "2-digit",
  minute: "2-digit",
});

/** "sábado, 20 de diciembre, 23:59" */
export function formatDateTime(date: Date) {
  return dateTime.format(date);
}

const madridParts = new Intl.DateTimeFormat("en-US", {
  timeZone: TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function partsOf(date: Date) {
  return Object.fromEntries(
    madridParts.formatToParts(date).map((p) => [p.type, p.value]),
  ) as Record<string, string>;
}

function madridOffsetMs(date: Date) {
  const p = partsOf(date);
  const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** ISO → valor de <input type="datetime-local"> en hora de España. */
export function toMadridInput(iso: string | null) {
  if (!iso) return "";
  const p = partsOf(new Date(iso));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Valor de <input type="datetime-local"> (hora de España) → ISO. */
export function fromMadridInput(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  let ts = wall - madridOffsetMs(new Date(wall));
  ts = wall - madridOffsetMs(new Date(ts));
  return new Date(ts).toISOString();
}

export function plural(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}

export function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
