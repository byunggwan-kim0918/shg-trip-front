import { cookies } from 'next/headers';
import crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const COOKIE_NAME = '__session';
// refresh_token(7일)과 수명을 맞춘다. 안에 든 access token(30분)이 만료되면 백엔드 401 → refresh로 갱신되는데,
// 쿠키가 30분에 먼저 사라지면 미들웨어가 refresh 기회 없이 /login으로 보낸다.
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;
// 비회원 refresh 토큰 수명(백엔드 guest.session-ttl)과 맞춘다.
const GUEST_SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
/** 미들웨어(Edge)는 세션을 복호화하지 못해 비회원 여부를 따로 둔다. 권한 판정에는 쓰지 않는다. */
export const GUEST_MARKER_COOKIE = '__guest';

function getSecretKey(): Buffer {
  const hex = process.env.SESSION_SECRET;
  if (!hex || hex.length !== 64) {
    throw new Error('SESSION_SECRET must be a 64-char hex string (32 bytes)');
  }
  return Buffer.from(hex, 'hex');
}

function encrypt(payload: object): string {
  const key = getSecretKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const plaintext = JSON.stringify(payload);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  // iv(12) + tag(16) + ciphertext
  return Buffer.concat([iv, tag, encrypted]).toString('base64url');
}

function decrypt(token: string): object | null {
  try {
    const key = getSecretKey();
    const buf = Buffer.from(token, 'base64url');

    const iv = buf.subarray(0, IV_LENGTH);
    const tag = buf.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const ciphertext = buf.subarray(IV_LENGTH + TAG_LENGTH);

    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);

    return JSON.parse(decrypted.toString('utf8'));
  } catch {
    return null;
  }
}

interface SessionPayload {
  accessToken: string;
  guest?: boolean;
}

function cookieAttrs(maxAge: number): string {
  return `HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAge}${
    process.env.NODE_ENV === 'production' ? '; Secure' : ''
  }`;
}

export function createSessionCookie(accessToken: string, guest = false): string {
  const payload: SessionPayload = guest ? { accessToken, guest } : { accessToken };
  const value = encrypt(payload);
  return `${COOKIE_NAME}=${value}; ${cookieAttrs(guest ? GUEST_SESSION_MAX_AGE_SECONDS : SESSION_MAX_AGE_SECONDS)}`;
}

/** 세션 쿠키와 비회원 표시 쿠키를 함께 맞춘다. 회원 세션이면 남은 비회원 표시를 지운다. */
export function sessionCookies(accessToken: string, guest = false): string[] {
  return [
    createSessionCookie(accessToken, guest),
    guest
      ? `${GUEST_MARKER_COOKIE}=1; ${cookieAttrs(GUEST_SESSION_MAX_AGE_SECONDS)}`
      : `${GUEST_MARKER_COOKIE}=; ${cookieAttrs(0)}`,
  ];
}

export function deleteSessionCookie(): string {
  return `${COOKIE_NAME}=; ${cookieAttrs(0)}`;
}

export function deleteGuestMarkerCookie(): string {
  return `${GUEST_MARKER_COOKIE}=; ${cookieAttrs(0)}`;
}

export async function getSessionToken(): Promise<string | null> {
  return (await getSession())?.accessToken ?? null;
}

export async function getSession(): Promise<{ accessToken: string; guest: boolean } | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME);
  if (!cookie?.value) return null;

  const payload = decrypt(cookie.value) as SessionPayload | null;
  if (!payload?.accessToken) return null;
  return { accessToken: payload.accessToken, guest: payload.guest === true };
}
