import crypto from 'crypto';

/**
 * Hash a plain-text password using Node.js built-in scrypt with a random 16-byte salt.
 * Returns formatted string: `${salt}:${hash}`
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

/**
 * Verify a plain-text password against a stored password hash.
 * Supports:
 * 1. Standard scrypt format: `${salt}:${hash}` with timing-safe comparison
 * 2. Legacy reset mock format: `hashed_${password}` for backward compatibility
 */
export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || typeof storedHash !== 'string') {
    return false;
  }

  // Support legacy mock format if existing users/tests have it
  if (storedHash.startsWith('hashed_')) {
    return storedHash === `hashed_${password}`;
  }

  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }

  const [salt, originalHex] = parts;
  try {
    const derivedKey = crypto.scryptSync(password, salt, 64);
    const keyBuffer = Buffer.from(derivedKey.toString('hex'), 'hex');
    const originalBuffer = Buffer.from(originalHex, 'hex');

    if (keyBuffer.length !== originalBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(keyBuffer, originalBuffer);
  } catch (err) {
    console.error('Error verifying password hash:', err);
    return false;
  }
}
