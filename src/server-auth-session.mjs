import { createClient } from '@supabase/supabase-js';

export const ACCESS_COOKIE = '__Host-bb_access';
export const REFRESH_COOKIE = '__Host-bb_refresh';
export const RECOVERY_ACCESS_COOKIE = '__Host-bb_recovery_access';
export const RECOVERY_REFRESH_COOKIE = '__Host-bb_recovery_refresh';

export function authClient(accessToken) {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key) throw new Error('SERVER_CONFIGURATION_MISSING');
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    ...(accessToken ? { global: { headers: { Authorization: `Bearer ${accessToken}` } } } : {}),
  });
}

export function readCookies(request) {
  const header = request.headers.cookie;
  if (typeof header !== 'string') return {};
  return Object.fromEntries(header.split(';').flatMap(part => {
    const separator = part.indexOf('=');
    if (separator < 0) return [];
    const name = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    try { return [[name, decodeURIComponent(value)]]; } catch { return []; }
  }));
}

function cookie(name, value, maxAge) {
  return `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;
}

export function writeSessionCookies(response, session) {
  const maxAge = Math.max(60, Math.min(60 * 60 * 24 * 60, Number(session.expires_in) || 3600));
  response.setHeader('Set-Cookie', [
    cookie(ACCESS_COOKIE, session.access_token, maxAge),
    cookie(REFRESH_COOKIE, session.refresh_token, 60 * 60 * 24 * 60),
  ]);
}

export function clearSessionCookies(response) {
  response.setHeader('Set-Cookie', [
    cookie(ACCESS_COOKIE, '', 0),
    cookie(REFRESH_COOKIE, '', 0),
    cookie(RECOVERY_ACCESS_COOKIE, '', 0),
    cookie(RECOVERY_REFRESH_COOKIE, '', 0),
  ]);
}

export function clearRecoveryCookies(response) {
  response.setHeader('Set-Cookie', [
    cookie(RECOVERY_ACCESS_COOKIE, '', 0),
    cookie(RECOVERY_REFRESH_COOKIE, '', 0),
  ]);
}

export function writeRecoveryCookies(response, accessToken, refreshToken) {
  response.setHeader('Set-Cookie', [
    cookie(RECOVERY_ACCESS_COOKIE, accessToken, 15 * 60),
    cookie(RECOVERY_REFRESH_COOKIE, refreshToken, 15 * 60),
  ]);
}

export function safeUser(user) {
  return user ? { id: user.id, email: user.email ?? null } : null;
}

export function setNoStore(response) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  response.setHeader('Vary', 'Cookie');
}

export function requireMethod(request, response, method) {
  if (request.method === method) return true;
  response.setHeader('Allow', method);
  response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  return false;
}

export function validEmail(value) {
  return typeof value === 'string' && value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(value);
}

export function validPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 1024;
}
