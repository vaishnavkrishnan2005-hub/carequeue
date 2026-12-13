export const FIRST = 12;
export const LAST = 18;
export const PATIENT = 16;
export const TOKENS = Array.from({ length: LAST - FIRST + 1 }, (_, i) => i + FIRST);
export const MIN_DURATION = 1;
export const MAX_DURATION = 30;

export type Queue = { current: number; minutes: number; version: number };
export type Action = { type: "next" } | { type: "reset" } | { type: "duration"; minutes: number };
export const INITIAL: Queue = { current: FIRST, minutes: 5, version: 0 };
export const token = (n: number) => "A" + String(n).padStart(3, "0");

export function validAction(a: unknown): a is Action {
  if (!a || typeof a !== "object" || !("type" in a)) return false;
  if (a.type === "reset" || a.type === "next") return true;
  return a.type === "duration" && "minutes" in a && typeof a.minutes === "number"
    && Number.isInteger(a.minutes) && a.minutes >= MIN_DURATION && a.minutes <= MAX_DURATION;
}

export function apply(q: Queue, a: Action): Queue {
  const version = q.version + 1;
  if (a.type === "reset") return { ...INITIAL, version };
  if (a.type === "duration") return { ...q, minutes: a.minutes, version };
  return { ...q, current: Math.min(LAST + 1, q.current + 1), version };
}

export function estimate(q: Queue, patient = PATIENT) {
  // Consecutive tokens, a single clinician, no skipped entries.
  const ahead = Math.max(0, patient - q.current);
  const status = q.current < patient ? "waiting" : q.current === patient ? "serving" : "completed";
  return { ahead, wait: ahead * q.minutes, status, finished: q.current > LAST };
}
