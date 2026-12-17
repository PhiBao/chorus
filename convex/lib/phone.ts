const EMERGENCY_NUMBERS = new Set(['911', '112', '999', '110', '000', '111', '119', '120', '122']);

export function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length === 0) throw new Error('Phone number is required');
  const cleaned = trimmed.replace(/[\s().-]/g, '');
  if (!/^\+?[0-9]+$/.test(cleaned)) {
    throw new Error('Phone number must contain only digits, spaces, and a leading +');
  }
  const e164 = cleaned.startsWith('+') ? cleaned : `+${cleaned}`;
  const digits = e164.slice(1);
  if (digits.length < 8 || digits.length > 15) {
    throw new Error('Phone number must be in international format (E.164)');
  }
  if (EMERGENCY_NUMBERS.has(digits)) throw new Error('Emergency and short codes are not allowed');
  if (digits.startsWith('1') && digits.length !== 11) {
    throw new Error('US/Canada numbers must include the 10-digit number');
  }
  return e164;
}
