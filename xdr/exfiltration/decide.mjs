// patterns.json의 근거를 격리 실행용 상수로 옮겼습니다.
const PATTERNS = Object.freeze([
  Object.freeze({ name: 'large_transfer_new_destination', technique: 'T1041' }),
  Object.freeze({ name: 'off_hours_archive_transfer', technique: 'T1048' }),
  Object.freeze({ name: 'repeated_unusual_transfer', techniques: ['T1041', 'T1048'] }),
]);

function result(confidence, reason) {
  return { action: confidence >= 0.85 ? 'block' : confidence >= 0.5 ? 'alert' : 'record', confidence, reason };
}

export function decide(alert) {
  const description = typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
  const mitre = Array.isArray(alert?.rule?.mitre) ? alert.rule.mitre : [];
  const level = Number(alert?.rule?.level) || 0;
  const bytes = Number(alert?.data?.bytes) || 0;
  const files = Number(alert?.data?.files) || 0;
  const count = Number(alert?.data?.count) || 0;
  const destination = typeof alert?.data?.dstip === 'string' ? alert.data.dstip : '';
  if ((!mitre.includes('T1041') && !mitre.includes('T1048')) || level <= 3) {
    return result(0.12, 'normal_event');
  }

  const newDestination = /처음 보는 (?:목적지|주소)|처음 보는.*(?:목적지|주소)/.test(description);
  const archive = /압축 파일/.test(description);
  const offHours = /수업 시간 밖|업무 시간 밖/.test(description);
  const unusualPort = /평소에 쓰지 않던 포트/.test(description);
  const wholeCollection = /자료실 전체|자료\s*\d+건|메모 묶음/.test(description);
  const repeated = count >= 8 && /반복|\d+번|연속/.test(description);
  const large = bytes >= 50_000_000;
  const strong = Boolean(destination) && level >= 9 && large && (
    (newDestination && (wholeCollection || archive || files >= 2 || repeated))
    || (offHours && (archive || repeated))
    || (repeated && /같은 목적지|명령 통로/.test(description))
    || (unusualPort && files >= 20)
    || (wholeCollection && /외부 주소로 복사/.test(description))
  );
  const reason = offHours && archive ? PATTERNS[1].name
    : repeated || unusualPort ? PATTERNS[2].name : PATTERNS[0].name;
  if (strong) return result(0.92, reason);
  if (/전송|나갔|파일|압축|목적지|자료/.test(description)) return result(0.58, reason);
  return result(0.2, 'normal_event');
}

