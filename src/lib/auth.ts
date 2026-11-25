/**
 * src/lib/auth.ts — Phase 1b auth helpers
 *
 * Password format matches scripts/generate-user-seed.mjs:
 *   pbkdf2$sha256$100000$saltHex$hashHex
 *
 * Uses Node's crypto.pbkdf2Sync (available in Workers via nodejs_compat).
 * Session cookie is signed with HMAC-SHA256 using SESSION_SECRET via Web Crypto.
 * Cookie value:  sessionId.signature
 */

import { pbkdf2Sync, randomBytes } from 'node:crypto'

const PBKDF2_ITERATIONS = 100_000
const PBKDF2_KEYLEN = 32
const PBKDF2_DIGEST = 'sha256'

function parseStoredHash(storedHash: string) {
  // Format: pbkdf2$sha256$100000$salt$hash
  const parts = storedHash.split('$')
  if (parts.length !== 5 || parts[0] !== 'pbkdf2') {
    throw new Error('Unsupported password hash format')
  }
  return {
    digest: parts[1],
    iterations: parseInt(parts[2], 10),
    salt: parts[3],
    hash: parts[4],
  }
}

/**
 * Hash a plaintext password using PBKDF2 (same params as generate-user-seed.mjs).
 * Returns: pbkdf2$sha256$100000$saltHex$hashHex
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(16)
  const hash = pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST)
  const hashHex = Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
  const saltHex = Array.from(salt, (b) => b.toString(16).padStart(2, '0')).join('')
  return `pbkdf2$${PBKDF2_DIGEST}$${PBKDF2_ITERATIONS}$${saltHex}$${hashHex}`
}

/**
 * Verify a plaintext password against a stored PBKDF2 hash.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const { iterations, salt, hash } = parseStoredHash(storedHash)
    const saltBytes = new Uint8Array(
      salt.match(/.{1,2}/g)!.map((byte) => parseInt(byte, 16))
    )
    const derived = pbkdf2Sync(password, saltBytes, iterations, PBKDF2_KEYLEN, PBKDF2_DIGEST)
    const derivedHex = Array.from(derived, (b) => b.toString(16).padStart(2, '0')).join('')
    return derivedHex === hash
  } catch {
    return false
  }
}

/** Base64URL encode a Uint8Array (no padding). */
function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const b of bytes) {
    binary += String.fromCharCode(b)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** HMAC-SHA256 sign, returning base64url signature. */
async function hmacSign(data: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(data))
  return base64UrlEncode(new Uint8Array(sig))
}

/** Constant-time string comparison. */
function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

/**
 * Sign a session id into a cookie value:  sessionId.signature
 */
export async function signSessionCookie(
  sessionId: string,
  secret: string
): Promise<string> {
  const sig = await hmacSign(sessionId, secret)
  return `${sessionId}.${sig}`
}

/**
 * Validate a signed cookie value and return the session id, or null if invalid.
 */
export async function validateSessionCookie(
  cookieValue: string,
  secret: string
): Promise<string | null> {
  const dotIdx = cookieValue.lastIndexOf('.')
  if (dotIdx === -1) return null
  const sessionId = cookieValue.slice(0, dotIdx)
  const sig = cookieValue.slice(dotIdx + 1)
  const expected = await hmacSign(sessionId, secret)
  return timingSafeEqual(sig, expected) ? sessionId : null
}

/**
 * Build a Set-Cookie header value for the session.
 */
export function sessionCookieOptions(
  sessionId: string,
  maxAgeSeconds: number
): string {
  return `session_id=${sessionId}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`
}

/**
 * Build a Set-Cookie header value to clear the session.
 */
export function clearSessionCookie(): string {
  return 'session_id=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0'
}

/**
 * Extract and validate the session id from a Cookie header.
 * Returns the session id or null if missing/invalid.
 */
export async function extractSessionId(
  cookieHeader: string | undefined,
  secret: string
): Promise<string | null> {
  if (!cookieHeader) return null
  const match = cookieHeader.match(/(?:^|;\s*)session_id=([^;]+)/)
  if (!match) return null
  return validateSessionCookie(match[1], secret)
}