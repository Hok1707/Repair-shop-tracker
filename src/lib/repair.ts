export type RepairStatus = "received" | "in_repair" | "ready" | "collected" | "returned";
export type FollowUp = "due_today" | "overdue";
export const statusLabels: Record<RepairStatus, string> = {
  received: "Received", in_repair: "In repair", ready: "Ready for pickup",
  collected: "Collected", returned: "Returned unrepaired",
};
const nextStates: Record<RepairStatus, RepairStatus[]> = {
  received: ["in_repair", "returned"], in_repair: ["ready", "returned"],
  ready: ["collected", "returned"], collected: [], returned: [],
};

export function canTransition(from: RepairStatus, to: RepairStatus, approved: boolean) {
  return nextStates[from].includes(to) && (approved || (to !== "in_repair" && to !== "ready"));
}

export function parseMinorAmount(input: string, currency: "USD" | "KHR") {
  const text = input.trim();
  if (!(currency === "USD" ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/).test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount <= 2_000_000_000 ? amount : null;
}

export function money(amount: number, currency: string, locale = "en") {
  return new Intl.NumberFormat(locale, { style: "currency", currency, ...(currency === "KHR" ? { maximumFractionDigits: 0, minimumFractionDigits: 0 } : {}) }).format(amount / 100);
}

export function formatDeadline(instant: string, timeZone: string, locale = "en") {
  return new Intl.DateTimeFormat(locale, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone, timeZoneName: "short" }).format(new Date(instant));
}

export function followUpState(instant: string, now: Date, timeZone: string): FollowUp | null {
  const due = new Date(instant);
  if (due < now) return "overdue";
  const formatter = new Intl.DateTimeFormat("en", { timeZone, dateStyle: "short" });
  return formatter.format(due) === formatter.format(now) ? "due_today" : null;
}

export const isId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

type Cursor = { at: string; id: string };
export const encodeCursor = (cursor: Cursor) => Buffer.from(JSON.stringify(cursor)).toString("base64url");

export function decodeCursor(input: string | undefined): Cursor | null {
  if (!input || input.length > 250 || !/^[A-Za-z0-9_-]+$/.test(input)) return null;
  try {
    const value = JSON.parse(Buffer.from(input, "base64url").toString()) as Partial<Cursor> | null;
    if (!value || !isId(value.id) || typeof value.at !== "string" || !parseDeadline(value.at)) return null;
    return { at: value.at, id: value.id };
  } catch {
    return null;
  }
}

export function parseDeadline(value: string) {
  const parts = /^(\d{4}-\d\d-\d\d)T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.exec(value);
  if (!parts) return null;
  const midnight = new Date(parts[1] + "T00:00:00Z");
  const instant = new Date(value);
  if (!Number.isFinite(midnight.valueOf()) || !Number.isFinite(instant.valueOf()) || midnight.toISOString().slice(0, 10) !== parts[1]) return null;
  return instant.toISOString();
}

export function shopLocalInstant(value: string, timeZone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value)) return null;
  const iso = parseDeadline(value + "Z");
  if (!iso) return null;
  const desired = Date.parse(iso);
  const formatter = new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const local = (ms: number) => formatter.format(new Date(ms)).replace(" ", "T");
  const day = 24 * 60 * 60 * 1000;
  // Delimit both offsets around a transition and prefer the first of repeated local times.
  const candidates = [-day, 0, day].map((delta) => {
    const sample = desired + delta;
    const offset = Date.parse(local(sample) + "Z") - sample;
    return desired - offset;
  }).filter((instant) => local(instant) === value);
  return candidates.length ? new Date(Math.min(...candidates)).toISOString() : null;
}

export type Quote = { version: number; scope: string; amount_minor: number; currency: "USD" | "KHR"; decision: "approved" | "declined" | null };
export type CustomerJob = { status: RepairStatus; updates: { message: string; at: string }[]; quote: Quote | null; nextUpdateBy: string | null; timeZone: string };
