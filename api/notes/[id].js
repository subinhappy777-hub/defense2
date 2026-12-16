import { attachRequestAudit } from '../../src/request-audit.mjs';
import { authorize, databaseRequest, requireApprovedDevice, validUuid, sendDatabaseError } from '../notes.js';

function routeId(request) {
  if (typeof request.url !== 'string') return null;
  let pathname;
  try { pathname = new URL(request.url, 'https://local.invalid').pathname; }
  catch { return null; }
  if (pathname.includes('%') || pathname.includes('\\')) return null;
  const match = /^\/api\/notes\/([^/]+)$/u.exec(pathname);
  return match?.[1] ?? null;
}

export default async function handler(request, response) {
  attachRequestAudit(request, response, '/api/notes/:id');
  const auth = await authorize(request, response);
  if (!auth) return;
  if (!requireApprovedDevice(request, response, auth.identity.userId)) return;
  const id = routeId(request);
  if (!validUuid(id)) return response.status(400).json({ error: 'INVALID_NOTE_ID' });

  if (request.method === 'GET') {
    try {
      const result = await databaseRequest(auth, 'GET', {
        id: `eq.${id}`,
        owner_id: `eq.${auth.identity.userId}`,
        limit: '1',
      });
      if (result.status < 200 || result.status >= 300) return sendDatabaseError(result, response, 'read');
      const rows = JSON.parse(result.body);
      if (!Array.isArray(rows)) throw new TypeError('invalid_rows');
      if (!rows.length) return response.status(404).json({ error: 'NOTE_NOT_FOUND' });
      const { id: noteId, title, content } = rows[0];
      return response.status(200).json({ id: noteId, title, body: content });
    } catch (error) { return sendDatabaseError(error, response, 'read'); }
  }

  if (request.method === 'PUT') {
    const input = request.body;
    if (!input || typeof input !== 'object' || Array.isArray(input)
        || typeof input.title !== 'string' || typeof input.body !== 'string') {
      return response.status(400).json({ error: 'INVALID_NOTE' });
    }
    try {
      const result = await databaseRequest(auth, 'PATCH', {
        id: `eq.${id}`,
        owner_id: `eq.${auth.identity.userId}`,
      }, {
        owner_id: auth.identity.userId,
        title: input.title,
        content: input.body,
      });
      if (result.status < 200 || result.status >= 300) return sendDatabaseError(result, response, 'update');
      const rows = JSON.parse(result.body);
      if (!Array.isArray(rows)) throw new TypeError('invalid_rows');
      if (!rows.length) return response.status(404).json({ error: 'NOTE_NOT_FOUND' });
      return response.status(200).json({ id, title: input.title, body: input.body });
    } catch (error) { return sendDatabaseError(error, response, 'update'); }
  }

  if (request.method === 'DELETE') {
    try {
      const result = await databaseRequest(auth, 'DELETE', {
        id: `eq.${id}`,
        owner_id: `eq.${auth.identity.userId}`,
      });
      if (result.status < 200 || result.status >= 300) return sendDatabaseError(result, response, 'delete');
      let rows;
      try { rows = JSON.parse(result.body); } catch { rows = []; }
      if (!Array.isArray(rows) || !rows.length) return response.status(404).json({ error: 'NOTE_NOT_FOUND' });
      return response.status(204).end();
    } catch (error) { return sendDatabaseError(error, response, 'delete'); }
  }

  response.setHeader('Allow', 'GET, PUT, DELETE');
  return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
}


