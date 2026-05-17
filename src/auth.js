import crypto from 'node:crypto';

export const authCookieName = 'codex_web_auth';

export function createAuthToken(config) {
  return crypto
    .createHmac('sha256', config.authPassword)
    .update('codex-web-auth-v1')
    .digest('base64url');
}

const safeEqual = (left, right) => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) return false;
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
};

export function verifyPassword(config, password) {
  if (!config.authPassword || typeof password !== 'string') return false;
  return safeEqual(password, config.authPassword);
}

const parseCookies = (header = '') => {
  const cookies = new Map();
  for (const part of header.split(';')) {
    const [rawName, ...rawValue] = part.trim().split('=');
    if (!rawName) continue;
    cookies.set(rawName, rawValue.join('='));
  }
  return cookies;
};

export function isAuthorizedRequest(config, req) {
  if (!config.authPassword) return true;
  const token = parseCookies(req.headers.cookie).get(authCookieName);
  return typeof token === 'string' && safeEqual(token, createAuthToken(config));
}

export function getAuthCookieHeader(config, { secure = false } = {}) {
  const maxAgeSeconds = Math.max(0, Math.floor(config.authCookieMaxAgeMs / 1000));
  const parts = [
    `${authCookieName}=${createAuthToken(config)}`,
    'Path=/',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Lax'
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}
