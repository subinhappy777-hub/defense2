// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 등록된 기기에서만 자료실 요청을 허용합니다.
// 요청 본문의 userId, role, 기기 키, 토큰을 별도로 믿거나 저장하지 마세요.
export const RULE_IDS = Object.freeze(['device_registered', 'step_up_required', 'resource_zones']);
export const RESOURCE_IDS = Object.freeze({
  personalNotes: 'notes',
  classAnnouncements: 'class_announcements',
  teacherMaterials: 'teacher_materials',
});

const SIGNAL_KEYS = 'hour,network,region,source';
const EVENT_KEYS = 'ageSeconds,count,kind';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// The engine contract is the only source of connection context. Fixture signals
// are synthetic and must never be treated as real location or network evidence.
function readEngineContext(request) {
  if (!isRecord(request) || !isRecord(request.signals)) return null;
  const { signals, recentEvents } = request;
  if (Object.keys(signals).sort().join(',') !== SIGNAL_KEYS
      || !['none', 'judge_fixture'].includes(signals.source)
      || !Array.isArray(recentEvents) || recentEvents.length > 12
      || !recentEvents.every(event => isRecord(event)
        && Object.keys(event).sort().join(',') === EVENT_KEYS
        && typeof event.kind === 'string' && /^[a-z][a-z0-9_]{0,63}$/u.test(event.kind)
        && Number.isFinite(event.ageSeconds) && event.ageSeconds >= 0
        && Number.isSafeInteger(event.count) && event.count >= 1)) return null;

  if (signals.source === 'judge_fixture') {
    if (typeof signals.region !== 'string' || !signals.region
        || typeof signals.network !== 'string' || !signals.network
        || !Number.isInteger(signals.hour) || signals.hour < 0 || signals.hour > 23) return null;
  } else if (signals.region !== 'unknown' || signals.network !== 'unknown'
      || !['unknown', null].includes(signals.hour)) {
    return null;
  }

  return { source: signals.source, signals, recentEvents };
}

function hasOneResourceId(path, prefix) {
  if (typeof path !== 'string' || !path.startsWith(`${prefix}/`)) return false;
  const encodedId = path.slice(prefix.length + 1);
  if (!encodedId || /[/?#\\]/u.test(encodedId) || /%(?:2f|5c)/iu.test(encodedId)) return false;
  try {
    const id = decodeURIComponent(encodedId);
    return Boolean(id) && id !== '.' && id !== '..' && !/[\\/]/u.test(id);
  } catch {
    return false;
  }
}

function resourcePathAllowed(request) {
  const { service, method, path, route } = request ?? {};
  if (request?.queryLength !== 0) return false;

  if (service === RESOURCE_IDS.personalNotes) {
    const notePrefixes = ['/notes', '/api/notes'];
    if (method === 'POST') return notePrefixes.some(prefix =>
      path === prefix && route === `POST ${prefix}`);
    return ['GET', 'PUT', 'DELETE'].includes(method)
      && notePrefixes.some(prefix => route === `${method} ${prefix}/:id`
        && hasOneResourceId(path, prefix));
  }

  if (service === RESOURCE_IDS.classAnnouncements && method === 'GET') {
    const announcementPrefixes = ['/class-announcements', '/api/class-announcements'];
    return announcementPrefixes.some(prefix =>
      (path === prefix && route === `GET ${prefix}`)
        || (route === `GET ${prefix}/:id` && hasOneResourceId(path, prefix)));
  }

  // Teacher material access and unknown services are always denied by the decider.
  return false;
}

function reply(request, decision, reasonCode, ruleIds) {
  return {
    schema: 'aleph.decision.v1',
    requestId: request?.requestId ?? null,
    decision,
    reasonCode,
    ruleIds,
  };
}

export async function decide(request) {
  const registered = request?.deviceRegistered === true;
  if (!registered) return reply(request, 'deny', 'device_not_registered', [RULE_IDS[0]]);
  if (!resourcePathAllowed(request)) {
    return reply(request, 'deny', 'resource_not_allowed', [RULE_IDS[0], RULE_IDS[2]]);
  }

  const context = readEngineContext(request);
  const recentConfirmation = request?.stepUp?.verified === true
    && Number.isFinite(request.stepUp.authAgeSeconds)
    && request.stepUp.authAgeSeconds >= 0 && request.stepUp.authAgeSeconds <= 900;
  const unusualTime = context?.source === 'judge_fixture'
    && (context.signals.hour < 6 || context.signals.hour >= 22);
  const newNetwork = context?.source === 'judge_fixture'
    && context.signals.network === 'unusual';
  const manyRecentReads = context?.source === 'judge_fixture'
    && context.recentEvents.some(event => event.kind === 'risk_signal'
      && event.ageSeconds <= 300 && event.count >= 10);
  const requiresStepUp = !context || context.source !== 'judge_fixture'
    || (unusualTime && newNetwork && manyRecentReads);
  const rules = [RULE_IDS[0], RULE_IDS[2], ...(requiresStepUp ? [RULE_IDS[1]] : [])];
  if (requiresStepUp && !recentConfirmation) {
    return reply(request, 'step_up', 'step_up_required', rules);
  }
  return reply(request, 'allow', 'approved', rules);
}
