// ALEPH SDP 엔진이 확인한 요청만 받는 학생 판정기입니다.
// 등록된 기기에서만 자료실 요청을 허용합니다.
// 요청 본문의 userId, role, 기기 키, 토큰을 별도로 믿거나 저장하지 마세요.
export const RULE_IDS = Object.freeze(['device_registered', 'step_up_required']);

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

export async function decide(request) {
  const registered = request?.deviceRegistered === true;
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
  const allow = registered && (!requiresStepUp || recentConfirmation);
  const stepUp = registered && requiresStepUp && !recentConfirmation;
  return {
    schema: 'aleph.decision.v1',
    requestId: request?.requestId ?? null,
    decision: !registered ? 'deny' : stepUp ? 'step_up' : allow ? 'allow' : 'deny',
    reasonCode: !registered ? 'device_not_registered' : stepUp ? 'step_up_required' : 'approved',
    ruleIds: !registered ? [RULE_IDS[0]] : stepUp || requiresStepUp
      ? [RULE_IDS[0], RULE_IDS[1]] : [RULE_IDS[0]],
  };
}
