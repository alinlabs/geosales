import crypto from 'node:crypto';

export function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordScrypt(
  password: string,
  storedHash: string,
): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;

  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPasswordPbkdf2(
  password: string,
  storedHash: string,
): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false;
  const iterations = Number(parts[1]);
  const saltHex = parts[2];
  const hexDigest = parts[3];
  if (
    !Number.isInteger(iterations) ||
    iterations < 10000 ||
    !saltHex ||
    !hexDigest ||
    !/^[0-9a-f]+$/i.test(saltHex) ||
    !/^[0-9a-f]+$/i.test(hexDigest)
  ) {
    return false;
  }

  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(hexDigest, 'hex');
    const derived = crypto.pbkdf2Sync(
      password,
      salt,
      iterations,
      expected.length,
      'sha256',
    );
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyPasswordHash(
  password: string,
  storedHash: string,
): boolean {
  if (storedHash.startsWith('pbkdf2_sha256$')) {
    return verifyPasswordPbkdf2(password, storedHash);
  }
  return verifyPasswordScrypt(password, storedHash);
}
