import crypto from 'crypto';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function encodeBase32(bytes: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];

  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(byteLength = 20): string {
  return encodeBase32(crypto.randomBytes(byteLength));
}

export function buildOtpAuthUri(params: {
  secret: string;
  accountName: string;
  issuer?: string;
}): string {
  const issuer = params.issuer || 'NEXORA';
  const account = (params.accountName || 'member').slice(0, 120);
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const qs = new URLSearchParams({
    secret: params.secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${qs.toString()}`;
}

export function computeTotpCode(secretBase32: string, timestampMs = Date.now(), stepSeconds = 30): string {
  const key = decodeBase32(secretBase32);
  if (key.length === 0) {
    throw new Error('Invalid TOTP secret.');
  }
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const buf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  buf.writeUInt32BE(high, 0);
  buf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(
  secretBase32: string,
  candidateCode: string,
  timestampMs = Date.now(),
  windowSteps = 1
): boolean {
  const clean = String(candidateCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(clean)) return false;
  const cleanBuf = Buffer.from(clean, 'utf8');

  let matched = false;
  for (let delta = -windowSteps; delta <= windowSteps; delta += 1) {
    const expected = computeTotpCode(secretBase32, timestampMs + delta * 30_000, 30);
    const expectedBuf = Buffer.from(expected, 'utf8');
    if (expectedBuf.length === cleanBuf.length && crypto.timingSafeEqual(expectedBuf, cleanBuf)) {
      matched = true;
    }
  }
  return matched;
}

export function normalizeRecoveryCode(code: string): string {
  return String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function generateBackupRecoveryCodes(count = 8): Array<{ code: string; hash: string }> {
  const result: Array<{ code: string; hash: string }> = [];
  for (let i = 0; i < count; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_CODE_CHARS[bytes[j] % BACKUP_CODE_CHARS.length];
    }
    const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    const salt = crypto.randomBytes(12).toString('hex');
    const digest = crypto.createHmac('sha256', salt).update(normalizeRecoveryCode(code)).digest('hex');
    result.push({
      code,
      hash: `${salt}:${digest}`,
    });
  }
  return result;
}

export function verifyBackupRecoveryCode(candidateCode: string, storedHashes: string[]): number {
  const normalized = normalizeRecoveryCode(candidateCode);
  if (normalized.length < 6) return -1;
  for (let i = 0; i < storedHashes.length; i += 1) {
    const entry = storedHashes[i];
    if (!entry || !entry.includes(':')) continue;
    const [salt, expectedHex] = entry.split(':');
    if (!salt || !expectedHex) continue;
    const candidateHex = crypto.createHmac('sha256', salt).update(normalized).digest('hex');
    const a = Buffer.from(candidateHex, 'hex');
    const b = Buffer.from(expectedHex, 'hex');
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return i;
    }
  }
  return -1;
}

export function summarizeUserAgent(uaRaw: string): {
  browser: string;
  os: string;
  deviceType: 'Mobile' | 'Tablet' | 'Desktop';
  label: string;
} {
  const ua = uaRaw || '';
  let os = 'Unknown OS';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'macOS';
  else if (/CrOS/i.test(ua)) os = 'ChromeOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  const deviceType: 'Mobile' | 'Tablet' | 'Desktop' = /iPad|Tablet/i.test(ua)
    ? 'Tablet'
    : /Mobile|Android|iPhone/i.test(ua)
      ? 'Mobile'
      : 'Desktop';

  return {
    browser,
    os,
    deviceType,
    label: `${browser} on ${os}`,
  };
}
