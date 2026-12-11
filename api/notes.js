import { request as httpsRequest } from 'node:https';
import { randomUUID } from 'node:crypto';
import { createLoginVerifier } from '../src/verify-login.mjs';
import { ACCESS_COOKIE, readCookies } from '../src/server-auth-session.mjs';
import config from '../aleph.config.json' with { type: 'json' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
let loginVerifier;

export async function authorize(request, response) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  const cookies = readCookies(request);
  const authorization = request.headers.authorization
    || (cookies[ACCESS_COOKIE] ? `Bearer ${cookies[ACCESS_COOKIE]}` : undefined);
  if (typeof authorization !== 'string' || !authorization.trim()) {
    response.status(401).json({ error: 'LOGIN_REQUIRED' });
    return null;
  }

  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const secretKey = process.env.SUPABASE_SECRET_KEY?.replace(/\s/gu, '');
  if (!supabaseUrl || !secretKey) {
    response.status(500).json({ error: 'SERVER_CONFIGURATION_MISSING' });
    return null;
  }

  try {
    loginVerifier ??= createLoginVerifier({ config, supabaseSecretKey: secretKey });
    const identity = await loginVerifier(authorization);
    if (!identity) {
      response.status(401).json({ error: 'LOGIN_REQUIRED' });
      return null;
    }
    const baseUrl = new URL(supabaseUrl);
    if (baseUrl.protocol !== 'https:') throw new Error('invalid_supabase_url');
    return { identity, baseUrl, secretKey };
  } catch {
    response.status(500).json({ error: 'SERVER_CONFIGURATION_MISSING' });
    return null;
  }
}

export async function databaseRequest({ baseUrl, secretKey }, method, filters, payload) {
  const url = new URL('/rest/v1/learning_notes', baseUrl);
  url.searchParams.set('select', 'id,title,content,owner_id');
  for (const [key, value] of Object.entries(filters)) url.searchParams.set(key, value);
  const body = payload === undefined ? undefined : JSON.stringify(payload);
  return new Promise((resolve, reject) => {
    const upstream = httpsRequest(url, {
      method,
      headers: {
        apikey: secretKey,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } : {}),
        ...(['POST', 'PATCH', 'DELETE'].includes(method) ? { Prefer: 'return=representation' } : {}),
      },
      timeout: 10000,
    }, (upstreamResponse) => {
      let responseBody = '';
      upstreamResponse.setEncoding('utf8');
      upstreamResponse.on('data', chunk => { responseBody += chunk; });
      upstreamResponse.on('end', () => resolve({
        status: upstreamResponse.statusCode || 0,
        body: responseBody,
      }));
    });
    upstream.on('timeout', () => upstream.destroy(Object.assign(new Error('timeout'), { code: 'ETIMEDOUT' })));
    upstream.on('error', reject);
    if (body) upstream.write(body);
    upstream.end();
  });
}

export function validUuid(value) { return typeof value === 'string' && UUID.test(value); }
export function sendDatabaseError(error, response, stage) {
  console.error('SUPABASE_NOTES_REQUEST_FAILED', {
    stage,
    status: Number.isInteger(error?.status) ? error.status : 0,
  });
  return response.status(502).json({ error: 'NOTES_UNAVAILABLE' });
}

function safeNotes(body) {
  const rows = JSON.parse(body);
  if (!Array.isArray(rows)) throw new TypeError('invalid_rows');
  return rows.map(({ id, title, content }) => ({ id, title, body: content }));
}

export default async function handler(request, response) {
  const auth = await authorize(request, response);
  if (!auth) return;
  if (request.method === 'GET') {
    try {
      const result = await databaseRequest(auth, 'GET', {
        owner_id: `eq.${auth.identity.userId}`,
        order: 'created_at.asc',
      });
      if (result.status < 200 || result.status >= 300) return sendDatabaseError(result, response, 'list');
      return response.status(200).json(safeNotes(result.body));
    } catch (error) { return sendDatabaseError(error, response, 'list'); }
  }
  if (request.method === 'POST') {
    const input = request.body;
    if (!input || typeof input !== 'object' || Array.isArray(input)
        || (input.id !== undefined && !validUuid(input.id))
        || typeof input.title !== 'string' || typeof input.body !== 'string') {
      return response.status(400).json({ error: 'INVALID_NOTE' });
    }
    const id = input.id ?? randomUUID();
    try {
      const result = await databaseRequest(auth, 'POST', {}, {
        id, owner_id: auth.identity.userId, title: input.title, content: input.body,
      });
      if (result.status < 200 || result.status >= 300) return sendDatabaseError(result, response, 'create');
      return response.status(201).json({ id });
    } catch (error) { return sendDatabaseError(error, response, 'create'); }
  }
  response.setHeader('Allow', 'GET, POST');
  return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
}

