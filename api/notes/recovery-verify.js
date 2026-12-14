import { createHash } from 'node:crypto';
import { authorize, databaseRequest, requireApprovedDevice, sendDatabaseError, validUuid } from '../notes.js';

const SHA256 = /^[0-9a-f]{64}$/iu;

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  const auth = await authorize(request, response);
  if (!auth) return;
  if (!requireApprovedDevice(request, response, auth.identity.userId)) return;
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }

  const { id, ownerId, contentSha256 } = request.body ?? {};
  if (!validUuid(id) || typeof ownerId !== 'string' || !validUuid(ownerId)
      || ownerId !== auth.identity.userId || typeof contentSha256 !== 'string'
      || !SHA256.test(contentSha256)) {
    return response.status(400).json({ error: 'INVALID_RECOVERY_CHECK' });
  }

  try {
    const result = await databaseRequest(auth, 'GET', {
      id: `eq.${id}`,
      owner_id: `eq.${auth.identity.userId}`,
      limit: '1',
    });
    if (result.status < 200 || result.status >= 300) {
      return sendDatabaseError(result, response, 'recovery_verify');
    }
    const rows = JSON.parse(result.body);
    if (!Array.isArray(rows)) throw new TypeError('invalid_rows');
    if (!rows.length) return response.status(404).json({ error: 'NOTE_NOT_FOUND' });

    const row = rows[0];
    if (row.id !== id || row.owner_id !== auth.identity.userId || typeof row.content !== 'string') {
      return response.status(404).json({ error: 'NOTE_NOT_FOUND' });
    }
    const actualHash = createHash('sha256').update(row.content, 'utf8').digest('hex');
    if (actualHash !== contentSha256) return response.status(409).json({ error: 'BACKUP_MISMATCH' });
    return response.status(200).json({ id: row.id, ownerId: row.owner_id, contentSha256: actualHash });
  } catch (error) {
    return sendDatabaseError(error, response, 'recovery_verify');
  }
}
