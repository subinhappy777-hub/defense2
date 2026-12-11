import { authClient, clearSessionCookies, requireMethod, safeUser, setNoStore, writeRecoveryCookies } from '../../src/server-auth-session.mjs';

export default async function handler(request, response) {
  setNoStore(response);
  if (!requireMethod(request, response, 'POST')) return;
  const { accessToken, refreshToken } = request.body ?? {};
  if (typeof accessToken !== 'string' || accessToken.length > 8192 || typeof refreshToken !== 'string' || refreshToken.length > 8192) return response.status(400).json({ error: 'INVALID_RECOVERY_SESSION' });
  try {
    const { data, error } = await authClient().auth.getUser(accessToken);
    if (error || !data.user) {
      clearSessionCookies(response);
      return response.status(401).json({ error: 'INVALID_RECOVERY_SESSION' });
    }
    writeRecoveryCookies(response, accessToken, refreshToken);
    return response.status(200).json({ user: safeUser(data.user) });
  } catch {
    return response.status(500).json({ error: 'AUTH_UNAVAILABLE' });
  }
}
