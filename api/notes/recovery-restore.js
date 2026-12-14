import { createHash } from 'node:crypto';
import { authorize, databaseRequest, sendDatabaseError, validUuid } from '../notes.js';

// This endpoint can restore exactly the one virtual B-account note backed up for Step 10.
const TARGET_ID = '321fa322-8e68-4901-a389-ae7fd5a7a4b5';
const TARGET_OWNER_ID = '3a2eb36c-18d7-4fa0-a8a6-9015f45b9535';
const TARGET_BODY_SHA256 = 'fce3a039a5bb79a10af81f3aabe1b666e242a8e034ecda51582d6a1561fa7b91';
const TARGET_SNAPSHOT_SHA256 = '004e8ff9b97d4525a381c3e617210b1c7c3db4d5e18bf3e8d52996441aa11dea';
const SHA256 = /^[0-9a-f]{64}$/iu;
const hash = value => createHash('sha256').update(value, 'utf8').digest('hex');
const snapshotHash = (title, body) => hash(`${TARGET_ID}\n${TARGET_OWNER_ID}\n${title}\n${body}`);

function parseRows(body) {
  const rows = JSON.parse(body);
  if (!Array.isArray(rows)) throw new TypeError('invalid_rows');
  return rows;
}

function recoveryPayload(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  let note = value;
  let ownerId = value.ownerId;
  let contentSha256 = value.contentSha256;
  if (value.note !== undefined) {
    if (Object.keys(value).sort().join(',') !== 'contentSha256,method,note,path,schema,service'
        || value.schema !== 'byteback.private-note.v1' || value.service !== 'public.learning_notes'
        || value.method !== 'POST' || value.path !== '/api/notes'
        || !value.note || typeof value.note !== 'object' || Array.isArray(value.note)
        || Object.keys(value.note).sort().join(',') !== 'body,id,ownerId,title') return null;
    note = value.note;
    ownerId = note.ownerId;
  } else if (![
    'body,id,title',
    'body,id,ownerId,title',
    'body,contentSha256,id,ownerId,title',
    'body,contentSha256,expectedCurrentSha256,id,ownerId,title',
  ].includes(Object.keys(value).sort().join(','))) {
    return null;
  }
  const hasExpectedCurrent = Object.hasOwn(value, 'expectedCurrentSha256');
  const expectedCurrentSha256 = value.expectedCurrentSha256;
  if (note.id !== TARGET_ID || !validUuid(note.id)
      || (ownerId !== undefined && (ownerId !== TARGET_OWNER_ID || !validUuid(ownerId)))
      || typeof note.title !== 'string' || typeof note.body !== 'string'
      || (contentSha256 !== undefined && contentSha256 !== TARGET_BODY_SHA256)
      || hash(note.body) !== TARGET_BODY_SHA256
      || snapshotHash(note.title, note.body) !== TARGET_SNAPSHOT_SHA256
      || (hasExpectedCurrent && expectedCurrentSha256 !== null
        && (typeof expectedCurrentSha256 !== 'string' || !SHA256.test(expectedCurrentSha256)))) return null;
  return { id: note.id, ownerId: TARGET_OWNER_ID, title: note.title, body: note.body,
    contentSha256: TARGET_BODY_SHA256, hasExpectedCurrent, expectedCurrentSha256 };
}

function safeRow(row, ownerId) {
  return row && row.id === TARGET_ID && row.owner_id === ownerId
    && typeof row.title === 'string' && typeof row.content === 'string';
}

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  const auth = await authorize(request, response);
  if (!auth) return;
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const backup = recoveryPayload(request.body);
  if (auth.identity.userId !== TARGET_OWNER_ID || !backup) {
    return response.status(400).json({ error: 'INVALID_RECOVERY_REQUEST' });
  }

  try {
    const current = await databaseRequest(auth, 'GET', { id: `eq.${TARGET_ID}`, limit: '1' });
    if (current.status < 200 || current.status >= 300) {
      return sendDatabaseError(current, response, 'recovery_read');
    }
    const rows = parseRows(current.body);
    if (rows.length > 1) return response.status(409).json({ error: 'RECOVERY_TARGET_AMBIGUOUS' });

    const existing = rows[0];
    let method;
    let filters;
    let payload;
    let action;
    if (!existing) {
      if (backup.hasExpectedCurrent && backup.expectedCurrentSha256 !== null) {
        return response.status(409).json({ error: 'RECOVERY_TARGET_CHANGED' });
      }
      method = 'POST';
      filters = {};
      payload = { id: TARGET_ID, owner_id: TARGET_OWNER_ID, title: backup.title, content: backup.body };
      action = 'created';
    } else {
      if (!safeRow(existing, TARGET_OWNER_ID)) return response.status(404).json({ error: 'NOTE_NOT_FOUND' });
      const currentSnapshot = snapshotHash(existing.title, existing.content);
      if (backup.hasExpectedCurrent && backup.expectedCurrentSha256 !== currentSnapshot) {
        return response.status(409).json({ error: 'RECOVERY_TARGET_CHANGED' });
      }
      if (currentSnapshot === TARGET_SNAPSHOT_SHA256) {
        return response.status(200).json({ id: TARGET_ID, ownerId: TARGET_OWNER_ID, contentSha256: TARGET_BODY_SHA256, action: 'unchanged' });
      }
      method = 'PATCH';
      filters = { id: `eq.${TARGET_ID}`, owner_id: `eq.${TARGET_OWNER_ID}` };
      payload = { title: backup.title, content: backup.body };
      action = 'restored';
    }

    const result = await databaseRequest(auth, method, filters, payload);
    if (result.status < 200 || result.status >= 300) {
      return sendDatabaseError(result, response, 'recovery_write');
    }
    const writtenRows = parseRows(result.body);
    if (writtenRows.length !== 1 || !safeRow(writtenRows[0], TARGET_OWNER_ID)
        || snapshotHash(writtenRows[0].title, writtenRows[0].content) !== TARGET_SNAPSHOT_SHA256) {
      return response.status(409).json({ error: 'RECOVERY_VERIFY_FAILED' });
    }
    return response.status(action === 'created' ? 201 : 200).json({
      id: TARGET_ID,
      ownerId: TARGET_OWNER_ID,
      contentSha256: TARGET_BODY_SHA256,
      action,
    });
  } catch (error) {
    return sendDatabaseError(error, response, 'recovery_restore');
  }
}
