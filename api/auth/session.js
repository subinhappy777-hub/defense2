import { ACCESS_COOKIE, REFRESH_COOKIE, authClient, readCookies, safeUser, setNoStore, writeSessionCookies } from '../../src/server-auth-session.mjs';

export default async function handler(request, response) {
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
