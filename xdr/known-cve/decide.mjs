// patterns.json의 패턴을 격리 실행용으로 옮겼습니다.
const PATTERNS = Object.freeze({
  header: 'remote_lookup_in_header',
  parameter: 'remote_lookup_in_parameter',
  scanner: 'vulnerability_scanner_trace',
});

function decoded(value) {
  let text = typeof value === 'string' ? value.slice(0, 16384) : '';
  for (let i = 0; i < 2; i += 1) {
    try {
      const next = decodeURIComponent(text);
      if (next === text) break;
      text = next;
    } catch { break; }
  }
  return text;
}

function hasRemoteLookup(text) {
  return /\$\{\s*jndi\s*:\s*(?:ldap|ldaps|rmi)\s*:\s*\/\/[^\s/}]+[^}]*\}/i.test(text);
}

export function decide(alert) {
  const data = alert?.data ?? {};
  const headers = [data.useragent, data.userAgent, data.agent, data.headers && typeof data.headers === 'object' ? JSON.stringify(data.headers) : data.headers].map(decoded);
  const parameters = [data.url, data.query, data.params, data.parameters].map(decoded);
  const source = typeof data.srcip === 'string' && data.srcip.length > 0;
  const header = headers.some(hasRemoteLookup);
  const parameter = parameters.some(hasRemoteLookup);
  if (source && (header || parameter)) {
    const count = Number(data.count);
    return { action: 'block', confidence: Number.isFinite(count) && count >= 4 ? 0.97 : 0.90,
      reason: header ? PATTERNS.header : PATTERNS.parameter };
  }
  const text = [...headers, ...parameters].join(' ');
  const description = typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
  const url = decoded(data.url);
  const mitre = Array.isArray(alert?.rule?.mitre) ? alert.rule.mitre : [];
  const hasCveContext = mitre.includes('T1190');
  // 일반 접속은 먼저 기록합니다. T1190만으로 차단하지 않습니다.
  if (!hasCveContext || /공개 화면을 열|상태 확인 주소|로그인이 성공|로그아웃했|세션 유지를 확인/.test(description)) {
    return { action: 'record', confidence: 0.10, reason: 'normal_activity' };
  }
  // T1190과 함께 관측된 불완전한 조회·점검 흔적은 알림만 반환합니다.
  if (/\bjndi\b|\$\{\s*jndi|(?:log4shell|log4j[-_ ]?scanner)|CVE-2021-44228/i.test(text)
      || /CVE-2021-44228|jndi|취약점 목록|중괄호|점검 도구|라이브러리 이름|조회 형태가 잘린|취약점 이름 검색/i.test(description)
      || /\/docs\/cve-list|lookup-fragment/i.test(url)) {
    return { action: 'alert', confidence: 0.65, reason: PATTERNS.scanner };
  }
  return { action: 'record', confidence: 0.10, reason: 'no_remote_lookup_evidence' };
}
