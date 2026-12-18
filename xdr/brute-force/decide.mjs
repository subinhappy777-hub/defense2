// patterns.json의 두 근거 패턴을 격리 실행용으로 옮겼습니다. import와 파일·네트워크 접근은 없습니다.
const PATTERNS = Object.freeze([
  Object.freeze({
    name: 'rapid_same_source_failures',
    mitre: 'T1110',
    blockMinimum: 30,
    blockMaximumMinutes: 3,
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

function isNormalEvent(description) {
  return /정상|로그아웃|로그인이 성공|로그인에 성공|성공했습니다|성공했|세션 유지|자료실 화면|수업 시작|비밀번호 변경 화면|비밀번호 변경이 성공/i.test(description)
    && !/성공(?:은|이|한 기록은)?\s*없/i.test(description);
}

function accountCount(alert, description) {
  if (typeof alert?.data?.accounts === 'string' && alert.data.accounts.trim()) {
    return alert.data.accounts.split(',').filter(Boolean).length;
  }
  const numeric = description.match(/(?:계정|accounts?)\s*(\d+)\s*개?/i);
  if (numeric) return Number(numeric[1]);
  if (/두 계정|two accounts/i.test(description)) return 2;
  return /여러 계정|다른 계정|복수 계정/i.test(description) ? 2 : 0;
}

function decision(confidence, reason) {
  const score = Math.max(0, Math.min(1, confidence));
  const action = score >= 0.85 ? 'block' : score >= 0.5 ? 'alert' : 'record';
  return { action, confidence: score, reason };
}

export function decide(alert) {
  const description = descriptionOf(alert);
  const source = typeof alert?.data?.srcip === 'string' ? alert.data.srcip.trim() : '';
  const account = typeof alert?.data?.srcuser === 'string' ? alert.data.srcuser.trim() : '';
  const count = failureCount(alert, description);
  const minutes = durationMinutes(description);
  if ((isNormalEvent(description) && count === 0)
    || !hasT1110(alert) || !source || !account) {
    return decision(0.12, '정상 이벤트 또는 T1110 근거 부족');
  }

  const failureEvidence = /실패|비밀번호를 한 글자씩 바꿔|login failures?|failed logins?/i.test(description);
  const successAfterFailures = /뒤에 성공|그 뒤 성공|then succeeded|subsequent(?:ly)? success/i.test(description);

  const samePassword = /같은 비밀번호|same password/i.test(description)
    && /실패|넣|시도|입력|attempt|tried|fail/i.test(description)
    && !/같은 비밀번호(?:가|는) 아니|동일하지|different passwords?|not (?:the )?same password/i.test(description);
  const accounts = accountCount(alert, description);
  if (PATTERNS[1] && samePassword && accounts >= 2) {
    const confidence = accounts >= 8 ? 0.98 : 0.91;
    return decision(confidence, PATTERNS[1].name);
  }

  const repeatedAcrossAccounts = failureEvidence && count >= 20 && accounts >= 10
    && /같은 주소|same (?:source|address)/i.test(description)
    && /같은 간격|regular intervals?/i.test(description);
  if (repeatedAcrossAccounts) {
    return decision(0.88, PATTERNS[0].name);
  }

  const rapid = minutes !== null && minutes > 0 && minutes <= PATTERNS[0].blockMaximumMinutes;
  const sameSourceAccount = /같은 주소와 같은 계정|같은 주소.*한 계정|한 계정.*같은 주소|same (?:source|ip).*same (?:account|user)/i.test(description);
  const systematicGuessing = /비밀번호를 한 글자씩 바꿔|systematic password guessing/i.test(description);
  const noSuccess = /성공(?:은|이|한 기록은)?\s*없|no successful (?:login|sign.in)/i.test(description);
  // 시간, 같은 주소·계정, 체계적 대입, 성공 부재를 각각 확인합니다.
  if (failureEvidence && count >= PATTERNS[0].blockMinimum) {
    if (rapid || sameSourceAccount || systematicGuessing || (noSuccess && count >= 60)) {
      return decision(0.90, PATTERNS[0].name);
    }
  }

  // 애매한 시도에는 실패 횟수 외에 공격 형태의 근거가 하나 더 필요합니다.
  if (failureEvidence && !successAfterFailures) {
    const sameSource = /같은 주소|한 주소|주소는 같|same (?:source|address)/i.test(description);
    const multipleAccounts = accounts >= 2 && sameSource;
    const afterLock = /잠금 뒤|잠금 후|after (?:account )?lock/i.test(description);
    const unusualSource = /평소와 다른 주소|unusual (?:source|address)/i.test(description);
    if (multipleAccounts && count >= 4) return decision(0.62, PATTERNS[0].name);
    if (afterLock && count >= 3) return decision(0.55, PATTERNS[0].name);
    if (sameSource && count >= PATTERNS[0].alertMinimum) return decision(0.58, PATTERNS[0].name);
    if (unusualSource && count >= 3) return decision(0.55, PATTERNS[0].name);
    if (rapid && count >= 5) return decision(0.54, PATTERNS[0].name);
    if (minutes !== null && minutes > 0 && minutes <= 10 && count >= 5) {
      return decision(0.52, PATTERNS[0].name);
    }
  }

  // T1110 경보의 적은 실패도 성공·업무 문구만으로 정상이라고 확정하지 않습니다.
  const level = Number(alert?.rule?.level);
  if (failureEvidence && count >= 3 && level >= 5) {
    return decision(0.50, PATTERNS[0].name);
  }

  return decision(0.30, '반복 실패 신호가 기준 미달');
}

