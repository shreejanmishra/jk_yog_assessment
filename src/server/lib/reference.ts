import crypto from 'node:crypto';

const CROCKFORD_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function randomCode(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const idx = (bytes[i] ?? 0) % CROCKFORD_ALPHABET.length;
    out += CROCKFORD_ALPHABET[idx];
  }
  return out;
}

export function generateBookingReference(): string {
  return `SU26-${randomCode(6)}`;
}

export function generatePassCode(): string {
  return `PASS-${randomCode(6)}`;
}

export function generateInvoiceNumber(): string {
  return `INV-2026-${randomCode(6)}`;
}

export function generateSimulatedMessageId(): string {
  return `sim_msg_${crypto.randomBytes(8).toString('hex')}`;
}

export function generateRecoveryToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function extractPhoneLast4(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
}

export function maskEmailAddress(email: string): string {
  const trimmed = email.trim();
  const atIndex = trimmed.indexOf('@');
  if (atIndex <= 0) {
    return '***';
  }
  const local = trimmed.slice(0, atIndex);
  const domain = trimmed.slice(atIndex + 1);
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain}`;
  }
  const stars = '*'.repeat(Math.min(4, Math.max(2, local.length - 2)));
  return `${local[0]}${stars}${local[local.length - 1]}@${domain}`;
}

export function maskPhoneLast4(phoneLast4: string): string {
  return `***-***-${phoneLast4}`;
}

export function sha256Hex(value: string): string {
  const secret = process.env.SESSION_SECRET?.trim() || 'sharad-utsav-default-dev-secret';
  return crypto.createHmac('sha256', secret).update(value).digest('hex');
}

export function hashRequestPayload(payload: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
