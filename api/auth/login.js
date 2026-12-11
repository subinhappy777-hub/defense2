import { authClient, requireMethod, safeUser, setNoStore, validEmail, validPassword, writeSessionCookies } from '../../src/server-auth-session.mjs';

export default async function handler(request, response) {
  setNoStore(response);
  if (!requireMethod(request, response, 'POST')) return;
  const { email, password } = request.body ?? {};
  if (!validEmail(email) || !validPassword(password)) return response.status(400).json({ error: 'INVALID_CREDENTIALS_FORMAT' });
  try {
    const { data, error } = await authClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error || !data.session || !data.user) return response.status(401).json({ error: 'INVALID_LOGIN_CREDENTIALS' });
    writeSessionCookies(response, data.session);
    return response.status(200).json({ user: safeUser(data.user) });
  } catch {
    return response.status(500).json({ error: 'AUTH_UNAVAILABLE' });
  }
}
