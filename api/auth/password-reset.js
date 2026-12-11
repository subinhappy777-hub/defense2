import { authClient, requireMethod, setNoStore, validEmail } from '../../src/server-auth-session.mjs';
import config from '../../aleph.config.json' with { type: 'json' };

export default async function handler(request, response) {
  setNoStore(response);
  if (!requireMethod(request, response, 'POST')) return;
  const email = request.body?.email;
  if (!validEmail(email)) return response.status(400).json({ error: 'INVALID_EMAIL' });
  try {
    const { error } = await authClient().auth.resetPasswordForEmail(email.trim(), { redirectTo: config.publicAppUrl });
    if (error) return response.status(502).json({ error: 'RECOVERY_EMAIL_UNAVAILABLE' });
    return response.status(200).json({ ok: true });
  } catch {
    return response.status(500).json({ error: 'AUTH_UNAVAILABLE' });
  }
}
