export const LIMITS = {
  MAX_CONTRIBUTORS: 15,
  MAX_PHOTOS: 8,
  MAX_PHOTO_BYTES: 5 * 1024 * 1024,
  MAX_ATTEMPTS: 2,
  MAX_CALL_SECONDS: 360,
  MAX_CLIPS: 15,
  CLIP_MIN_MS: 15_000,
  CLIP_MAX_MS: 45_000,
  HEDRA_COST_CAP_CENTS: 800,
  SHARE_TOKEN_BYTES: 16,
  CONSENT_VERSION: 'v1',
} as const;

export const OCCASIONS = [
  'Birthday',
  'Retirement',
  'Anniversary',
  'Graduation',
  'Wedding',
  'Memorial',
  'Other',
] as const;

export const TONES = ['warm', 'funny', 'both'] as const;
export const WINDOWS = ['morning', 'afternoon', 'evening'] as const;

export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

export function cleanName(value: string, field: string, max = 80): string {
  const trimmed = value.trim().replace(/\s+/g, ' ');
  assert(trimmed.length >= 1, `${field} is required`);
  assert(trimmed.length <= max, `${field} is too long`);
  return trimmed;
}

export function cleanText(value: string, field: string, max: number, min = 0): string {
  const trimmed = value.trim();
  assert(trimmed.length >= min, `${field} is required`);
  assert(trimmed.length <= max, `${field} is too long`);
  return trimmed;
}

export function normalizeOccasion(value: string): string {
  const match = OCCASIONS.find((o) => o.toLowerCase() === value.trim().toLowerCase());
  return match ?? 'Other';
}

export function normalizeTone(value: string): (typeof TONES)[number] {
  return (TONES as readonly string[]).includes(value) ? (value as (typeof TONES)[number]) : 'warm';
}

export function normalizeWindow(value: string): (typeof WINDOWS)[number] {
  return (WINDOWS as readonly string[]).includes(value) ? (value as (typeof WINDOWS)[number]) : 'afternoon';
}
