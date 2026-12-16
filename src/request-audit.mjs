import { randomUUID } from 'node:crypto';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

// Only fixed route names and response metadata enter the audit log.
export function attachRequestAudit(request, response, route) {
  const supplied = request.headers?.['x-request-id'];
  const requestId = typeof supplied === 'string' && UUID.test(supplied) ? supplied : randomUUID();
  const at = new Date().toISOString();
  response.setHeader('X-Request-ID', requestId);
  response.setHeader('X-Request-At', at);
  response.once('finish', () => {
    console.info('ALEPH_API_AUDIT', JSON.stringify({
      requestId, at, route,
      method: ['GET', 'POST', 'PUT', 'DELETE'].includes(request.method) ? request.method : 'OTHER',
      status: response.statusCode,
    }));
  });
}
