// patterns.json의 세 조건을 격리된 심판 실행용 상수로 유지합니다.
const PATTERNS = Object.freeze([
  Object.freeze({ name: 'unexpected_admin_group', technique: 'T1078' }),
  Object.freeze({ name: 'unfamiliar_admin_command', technique: 'T1068' }),
  Object.freeze({ name: 'off_hours_privilege_use', techniques: ['T1068', 'T1078'] }),
]);

function answer(confidence, reason) {
  return { action: confidence >= 0.85 ? 'block' : confidence >= 0.5 ? 'alert' : 'record', confidence, reason };
}

export function decide(alert) {
  const text = typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
  const techniques = Array.isArray(alert?.rule?.mitre) ? alert.rule.mitre : [];
  const level = Number(alert?.rule?.level) || 0;
  if (!techniques.includes('T1068') && !techniques.includes('T1078')) return answer(0.1, 'normal_event');

  const adminGroup = /관리자 그룹.*(?:추가|들어가|다시 관리자로)|관리자로 들어가/.test(text)
    && /^(?:administrators|admin)$/i.test(String(alert?.data?.group ?? ''));
  const command = /관리자 명령|권한 명령/.test(text);
  const changedSession = /세션이 관리자 권한으로 바뀌/.test(text);
  const afterPromotion = /방금 관리자가 된|곧바로 권한 명령/.test(text);
  const unusualAddress = /원격 주소|처음 보는 주소|요청 주소는 처음/.test(text);
  const unusualTime = /수업 시간 밖|업무처럼 보이지 않는 시각|업무 시간 밖/.test(text);
  const multipleAccounts = /계정\s*\d+개.*관리자 그룹/.test(text);
  const otherAccount = /다른 계정의 권한으로/.test(text);
  const returnedToAdmin = /관리자 그룹에서 빠진.*다시 관리자로/.test(text);

  if (level >= 9 && (
    (adminGroup && (unusualAddress || command || multipleAccounts || unusualTime || returnedToAdmin))
    || (command && (afterPromotion || unusualAddress || unusualTime || otherAccount))
    || (changedSession && unusualAddress)
  )) {
    const reason = unusualTime ? PATTERNS[2].name : adminGroup ? PATTERNS[0].name : PATTERNS[1].name;
    return answer(0.91, reason);
  }

  // 단발·실패·미확인 변경은 세션을 차단하지 않고 조사 대상으로 남깁니다.
  if (level >= 5 && /관리자|권한|그룹|세션|계정 종류/.test(text)) {
    return answer(0.58, /그룹|계정 종류/.test(text) ? PATTERNS[0].name : PATTERNS[1].name);
  }
  return answer(0.18, 'normal_event');
}

