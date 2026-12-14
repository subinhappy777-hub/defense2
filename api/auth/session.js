import { randomUUID } from 'node:crypto';
import { ACCESS_COOKIE, REFRESH_COOKIE, authClient, readCookies, safeUser, setNoStore, writeSessionCookies } from '../../src/server-auth-session.mjs';
import { authorize, deviceApprovalState, readDeviceId, setDeviceIdCookie } from '../notes.js';

export default async function handler(request, response) {
  if (request.query?.mode === 'device') {
    response.setHeader('Cache-Control', 'private, no-store, max-age=0');
    if (!['GET', 'POST'].includes(request.method)) {
      response.setHeader('Allow', 'GET, POST');
      return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
    }
    const auth = await authorize(request, response);
    if (!auth) return;
    let deviceId = readDeviceId(request);
    if (request.method === 'POST' && !deviceId) {
      deviceId = randomUUID();
      setDeviceIdCookie(response, deviceId);
    }
    const state = deviceApprovalState(auth.identity.userId, deviceId);
    if (state.status === 'unavailable') return response.status(503).json({ error: 'DEVICE_APPROVAL_UNAVAILABLE' });
    return response.status(200).json({
      status: state.status,
      ...(state.status === 'pending' && deviceId ? { approvalCode: `${auth.identity.userId}:${deviceId}` } : {}),
    });
  }

  setNoStore(response);
  if (request.method !== 'GET') {
    response.setHeader('Allow', 'GET');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const cookies = readCookies(request);
  try {
    const client = authClient();
    if (cookies[ACCESS_COOKIE]) {
      const { data, error } = await client.auth.getUser(cookies[ACCESS_COOKIE]);
      if (!error && data.user) return response.status(200).json({ user: safeUser(data.user) });
    }
    if (cookies[REFRESH_COOKIE]) {
      const { data, error } = await client.auth.refreshSession({ refresh_token: cookies[REFRESH_COOKIE] });
      if (!error && data.session && data.user) {
        writeSessionCookies(response, data.session);
        return response.status(200).json({ user: safeUser(data.user) });
      }
    }
    response.setHeader('Set-Cookie', [
      `${ACCESS_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`,
      `${REFRESH_COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`,
    ]);
    return response.status(200).json({ user: null });
  } catch {
    return response.status(500).json({ error: 'AUTH_UNAVAILABLE' });
  }
}
