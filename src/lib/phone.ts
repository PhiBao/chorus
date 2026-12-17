export function normalizePhoneInput(raw: string): string {
  const cleaned = raw.trim().replace(/[\s().-]/g, '');
  if (!cleaned) throw new Error('Phone number is required');
  if (!/^\+?[0-9]+$/.test(cleaned)) throw new Error('Use digits and a leading + country code');
  const e164 = cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  const digits = e164.slice(1);
  if (digits.length < 8 || digits.length > 15) throw new Error('Enter the full number with country code');
  return e164;
}

export const TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];

export const WINDOWS = [
  { id: 'morning', label: 'Morning (9–12)' },
  { id: 'afternoon', label: 'Afternoon (12–17)' },
  { id: 'evening', label: 'Evening (17–20)' },
] as const;

export const OCCASIONS = ['Birthday', 'Retirement', 'Anniversary', 'Graduation', 'Wedding', 'Memorial', 'Other'].map((o) =>
  o === 'Retirement' ? 'Retirement' : o,
);
