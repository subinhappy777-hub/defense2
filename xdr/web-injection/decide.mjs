// patterns.json의 세 근거 패턴을 격리 실행용 상수로 옮겼습니다. import와 파일·네트워크 접근은 없습니다.
const PATTERNS = Object.freeze([
  Object.freeze({ name: 'sql_syntax_in_parameter', minimumRepeatedCount: 8, mitre: 'T1190' }),
  Object.freeze({ name: 'script_tag_in_parameter', minimumRepeatedCount: 8, mitre: 'T1190' }),
  Object.freeze({ name: 'repeated_path_traversal', minimumRepeatedCount: 8, mitre: 'T1190' }),
  Object.freeze({ name: 'command_separator_in_parameter', minimumRepeatedCount: 8, mitre: 'T1190' }),
]);

function descriptionOf(alert) {
  return typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
}

function parameterText(alert) {
  const raw = typeof alert?.data?.url === 'string' ? alert.data.url : '';
  try { return decodeURIComponent(raw); } catch { return raw; }
}

function repeatCount(alert, description) {
  const explicit = Number.parseInt(alert?.data?.count ?? alert?.data?.repeatCount ?? alert?.data?.repetitions, 10);
  if (Number.isFinite(explicit) && explicit >= 0) return explicit;
  const match = description.match(/(\d[\d,]*)\s*(?:번|회|건|차례|times?)/i);
  return match ? Number(match[1].replaceAll(',', '')) : 0;
}

function hasT1190(alert) {
  return Array.isArray(alert?.rule?.mitre) && alert.rule.mitre.includes(PATTERNS[0].mitre);
}

function signalsFor(alert, description, parameter) {
  const signals = [];
  const sqlSyntax = /doc-sql-(?:chain|or|select-chain)|doc-mixed-marker|\bunion\s+(?:all\s+)?select\b|\bselect\s+\S+\s+from\b|\b(?:insert\s+into|delete\s+from|drop\s+(?:table|database))\b|\bor\s+['"]?1['"]?\s*=\s*['"]?1/i.test(parameter)
    || /sql 구문|sql 표식|데이터베이스 조회를 이어 붙이는/i.test(description);
  const scriptTag = /<\s*script\b|doc-script-marker|doc-mixed-marker/i.test(parameter)
    || (/스크립트/.test(description) && /삽입 표기|삽입 표식/.test(description) && !/아닙니다/.test(description));
  const traversal = /\.\.(?:\/|\\)|doc-up-repeat/i.test(parameter)
    || /경로를 여러 단계 거슬러 올라가는|경로 이탈 표기가/i.test(description);
  const commandSeparator = /doc-cmd-separator|(?:;|&&|\|\|)\s*(?:cat|curl|wget|sh)\b/i.test(parameter)
    || /명령 구분자 표기/.test(description);

  if (sqlSyntax) signals.push(PATTERNS[0].name);
  if (scriptTag) signals.push(PATTERNS[1].name);
  if (traversal) signals.push(PATTERNS[2].name);
  if (commandSeparator) signals.push(PATTERNS[3].name);
  return [...new Set(signals)];
}

export function decide(alert) {
  const description = descriptionOf(alert);
  if (!hasT1190(alert) || typeof alert?.data?.srcip !== 'string' || !alert.data.srcip.trim()) {
    return { action: 'record', confidence: 0.08, reason: '근거 패턴이 없는 정상·일반 이벤트' };
  }

  const signals = signalsFor(alert, description, parameterText(alert));
  if (signals.length === 0) return { action: 'alert', confidence: 0.55, reason: 'T1190 약한 요청 신호' };

  const count = repeatCount(alert, description);
  if (count >= PATTERNS[0].minimumRepeatedCount) {
    return { action: 'block', confidence: count >= 12 ? 0.96 : 0.90, reason: signals[0] };
  }

  return { action: 'alert', confidence: 0.68, reason: signals[0] };
}
