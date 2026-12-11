import { RECOVERY_ACCESS_COOKIE, RECOVERY_REFRESH_COOKIE, authClient, clearRecoveryCookies, readCookies, requireMethod, setNoStore, validPassword } from '../../src/server-auth-session.mjs';

export default async function handler(request, response) {
  setNoStore(response);
  if (!requireMethod(request, response, 'POST')) return;
  const password = request.body?.password;
  if (!validPassword(password)) return response.status(400).json({ error: 'INVALID_PASSWORD' });
  const cookies = readCookies(request);
  const token = cookies[RECOVERY_ACCESS_COOKIE];
  const refreshToken = cookies[RECOVERY_REFRESH_COOKIE];
  if (!token || !refreshToken) return response.status(401).json({ error: 'INVALID_RECOVERY_SESSION' });
  try {
    const client = authClient(token);
    const { error: sessionError } = await client.auth.setSession({ access_token: token, refresh_token: refreshToken });
    if (sessionError) {
      clearRecoveryCookies(response);
      return response.status(401).json({ error: 'INVALID_RECOVERY_SESSION' });
    }
    const { data: userData, error: userError } = await client.auth.getUser(token);
    if (userError || !userData.user) {
      clearRecoveryCookies(response);
      return response.status(401).json({ error: 'INVALID_RECOVERY_SESSION' });
    }
    const { error } = await client.auth.updateUser({ password });
    if (error) return response.status(400).json({ error: 'PASSWORD_UPDATE_FAILED' });
    clearRecoveryCookies(response);
    return response.status(200).json({ ok: true });
  } catch {
    return response.status(500).json({ error: 'AUTH_UNAVAILABLE' });
  }
}
