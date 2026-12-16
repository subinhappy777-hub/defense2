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
  if (/\$\{\s*jndi\s*:|(?:log4shell|log4j[-_ ]?scanner)/i.test(text)
      || /취약점 점검 흔적|점검 도구와 비슷한|조회 형태가 잘린/.test(description)) {
    return { action: 'alert', confidence: 0.65, reason: PATTERNS.scanner };
  }
  return { action: 'record', confidence: 0.10, reason: 'no_remote_lookup_evidence' };
}
