import { randomUUID } from 'node:crypto';
import { authorize, deviceApprovalState, readDeviceId, setDeviceIdCookie } from '../notes.js';

export default async function handler(request, response) {
  response.setHeader('Cache-Control', 'private, no-store, max-age=0');
  if (!['GET', 'POST'].includes(request.method)) {
    response.setHeader('Allow', 'GET, POST');
    return response.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const auth = await authorize(request, response);
  if (!auth) return;
  let deviceId = readDeviceId(request);
  if (request.method === 'POST' && !deviceId) {
    deviceId = randomUUID();
    setDeviceIdCookie(response, deviceId);
  }
  const state = deviceApprovalState(auth.identity.userId, deviceId);
  if (state.status === 'unavailable') return response.status(503).json({ error: 'DEVICE_APPROVAL_UNAVAILABLE' });
  return response.status(200).json({
    status: state.status,
    ...(state.status === 'pending' && deviceId ? { approvalCode: `${auth.identity.userId}:${deviceId}` } : {}),
  });
}
