// 9단계에서 학생이 채우는 탐지 함수입니다. 이 기본값은 어떤 접속도 회수하지 않습니다.
// 반 엔진이 검증한 사건만 전달해야 하며, 브라우저가 보낸 사용자 번호는 받지 않습니다.
function readDetectionEvents(events) {
  if (!Array.isArray(events)) throw new TypeError('invalid_detection_events');
  const parsed = [];
  for (const event of events) {
    if (event === null || typeof event !== 'object' || Array.isArray(event)) continue;
    const at = event.at;
    const method = event.method;
    const subject = event.identity?.sub;
    if (typeof at !== 'string' || typeof method !== 'string'
        || typeof subject !== 'string' || !subject.trim()) continue;
    const timestamp = Date.parse(at);
    if (!Number.isFinite(timestamp)) continue;
    try {
      if (new Date(timestamp).toISOString() !== at) continue;
    } catch {
      continue;
    }
    parsed.push({ timestamp, method, subject });
  }
  return parsed;
}

export function detect(events) {
  const parsed = readDetectionEvents(events);
  const readsBySubject = new Map();
  for (const event of parsed) {
    if (event.method !== 'GET') continue;
    const timestamps = readsBySubject.get(event.subject) ?? [];
    timestamps.push(event.timestamp);
    readsBySubject.set(event.subject, timestamps);
  }

  for (const [subject, timestamps] of readsBySubject) {
    timestamps.sort((left, right) => left - right);
    let firstInWindow = 0;
    for (let lastInWindow = 0; lastInWindow < timestamps.length; lastInWindow += 1) {
      while (timestamps[lastInWindow] - timestamps[firstInWindow] > 10 * 60 * 1000) {
        firstInWindow += 1;
      }
      if (lastInWindow - firstInWindow + 1 > 120) {
        return { action: 'propose_revocation', reasonCode: 'burst_read', subject };
      }
    }
  }

  return { action: 'observe' };
}
