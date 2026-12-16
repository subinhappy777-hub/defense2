// patterns.json의 두 근거 패턴을 격리 실행용으로 옮겼습니다. import와 파일·네트워크 접근은 없습니다.
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'rapid_same_source_failures',
    mitre: 'T1110',
    blockMinimum: 30,
    blockMaximumMinutes: 3,
    highVolumeMinimum: 60,
    alertMinimum: 8,
  }),
  Object.freeze({
    name: 'same_password_across_accounts',
    mitre: 'T1110',
  }),
]);

function descriptionOf(alert) {
  return typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
}

function failureCount(alert, description) {
  const explicit = Number.parseInt(alert?.data?.count, 10);
  if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  const match = description.match(/(?:실패|failures?)\s*(\d+)/i) || description.match(/(\d+)\s*건/);
  return match ? Number(match[1]) : 0;
}

function durationMinutes(description) {
  const match = description.match(/(\d+)\s*분\s*(?:안|동안|이내)/);
  if (match) return Number(match[1]);
  const seconds = description.match(/(\d+)\s*초\s*(?:안|동안|이내)/);
  if (seconds) return Number(seconds[1]) / 60;
  return null;
}

function hasT1110(alert) {
  return Array.isArray(alert?.rule?.mitre) && alert.rule.mitre.includes(PATTERNS[0].mitre);
}

function isClearlyNormal(description) {
  return /로그아웃|로그인이 성공|로그인에 성공|자료실 화면이 열렸|로그인 상태가 유지|세션 유지를 확인|비밀번호 변경이 성공/i.test(description);
}

function accountCount(alert, description) {
  if (typeof alert?.data?.accounts === 'string' && alert.data.accounts.trim()) {
    return alert.data.accounts.split(',').filter(Boolean).length;
  }
  const numeric = description.match(/(?:계정|accounts?)\s*(\d+)\s*개?/i);
  if (numeric) return Number(numeric[1]);
  return /여러 계정|다른 계정|복수 계정/i.test(description) ? 2 : 0;
}

export function decide(alert) {
  const description = descriptionOf(alert);
  if (isClearlyNormal(description) || !hasT1110(alert) || typeof alert?.data?.srcip !== 'string' || !alert.data.srcip.trim()) {
    return { action: 'record', confidence: 0.08, reason: '근거 패턴과 일치하지 않는 정상·일반 이벤트' };
  }

  const samePassword = /같은 비밀번호|same password/i.test(description);
  const accounts = accountCount(alert, description);
  if (PATTERNS[1] && samePassword && accounts >= 2) {
    const confidence = accounts >= 8 ? 0.97 : 0.91;
    return { action: 'block', confidence, reason: PATTERNS[1].name };
  }

  const count = failureCount(alert, description);
  const minutes = durationMinutes(description);
  const failureEvidence = /실패|비밀번호를 한 글자씩 바꿔|login failures?|failed logins?/i.test(description);
  const rapid = minutes !== null && minutes > 0 && minutes <= PATTERNS[0].blockMaximumMinutes;
  const passwordVariation = /비밀번호를 (?:한 글자씩|계속) 바꿔|password guessing/i.test(description);
  // 시간 표기가 빠져도 충분히 큰 실패 수나 명시적인 대입 패턴은 판정할 수 있습니다.
  if (failureEvidence && ((count >= PATTERNS[0].blockMinimum && (rapid || passwordVariation))
      || count >= PATTERNS[0].highVolumeMinimum)) {
    const confidence = count >= 48 ? 0.94 : 0.90;
    return { action: 'block', confidence, reason: PATTERNS[0].name };
  }

  if (failureEvidence && count >= PATTERNS[0].alertMinimum) {
    return { action: 'alert', confidence: 0.66, reason: PATTERNS[0].name };
  }

  return { action: 'record', confidence: 0.18, reason: '반복 시도 기준 미달' };
}
