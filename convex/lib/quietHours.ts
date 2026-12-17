import { WINDOWS } from './validation';

export type CallWindow = (typeof WINDOWS)[number];

export function localHour(timezone: string, nowMs: number = Date.now()): number {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      hour12: false,
    }).formatToParts(new Date(nowMs));
    const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '0';
    const hour = parseInt(hourPart, 10);
    return hour === 24 ? 0 : hour;
  } catch {
    throw new Error(`Invalid timezone: ${timezone}`);
  }
}

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

/** Quiet hours are 20:00–09:00 local time; calls are never placed outside 9:00–20:00. */
export function isQuietHours(timezone: string, nowMs: number = Date.now()): boolean {
  const hour = localHour(timezone, nowMs);
  return hour < 9 || hour >= 20;
}

export function isWithinPreferredWindow(
  timezone: string,
  window: CallWindow,
  nowMs: number = Date.now(),
): boolean {
  if (isQuietHours(timezone, nowMs)) return false;
  const hour = localHour(timezone, nowMs);
  if (window === 'morning') return hour >= 9 && hour < 12;
  if (window === 'afternoon') return hour >= 12 && hour < 17;
  return hour >= 17 && hour < 20;
}

/** Returns a list of IANA timezones that are currently inside the given window (for scheduling/tests). */
export function isAllowedToCall(timezone: string, nowMs: number = Date.now()): boolean {
  return !isQuietHours(timezone, nowMs);
}
