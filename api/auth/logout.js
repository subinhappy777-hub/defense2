import { ACCESS_COOKIE, REFRESH_COOKIE, authClient, clearSessionCookies, readCookies, setNoStore } from '../../src/server-auth-session.mjs';

export default async function handler(request, response) {
  setNoStore(response);
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const cookies = readCookies(request);
  try {
    const client = authClient(cookies[ACCESS_COOKIE]);
    if (cookies[ACCESS_COOKIE] && cookies[REFRESH_COOKIE]) {
      await client.auth.setSession({ access_token: cookies[ACCESS_COOKIE], refresh_token: cookies[REFRESH_COOKIE] });
      await client.auth.signOut({ scope: 'local' });
    }
  } catch {
    // Always clear this browser's session cookies, even if provider revocation fails.
  }
  clearSessionCookies(response);
  return response.status(200).json({ ok: true });
}
