// patterns.json의 근거를 격리 실행용 상수로 옮겼습니다.
const PATTERNS = Object.freeze([
  Object.freeze({ name: 'unsigned_service_registration', mitre: 'T1543' }),
  Object.freeze({ name: 'unfamiliar_scheduled_task', mitre: 'T1053' }),
  Object.freeze({ name: 'unexpected_startup_entry', mitre: 'T1543' }),
]);

function result(confidence, reason) {
  return { action: confidence >= 0.85 ? 'block' : confidence >= 0.5 ? 'alert' : 'record', confidence, reason };
}

export function decide(alert) {
  const description = typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
  const path = typeof alert?.data?.path === 'string' ? alert.data.path : '';
  const techniques = Array.isArray(alert?.rule?.mitre) ? alert.rule.mitre : [];
  const service = techniques.includes(PATTERNS[0].mitre);
  const task = techniques.includes(PATTERNS[1].mitre);
  const level = Number(alert?.rule?.level) || 0;
  if (!service && !task) return result(0.08, 'normal_event');
  if (level <= 3 || /평소 시각에 그대로|기존 수업 도구.*서명된|읽기만 했|평소 저장소|기존 예약 작업.*마쳤/.test(description)) {
    return result(0.15, 'normal_event');
  }
  const temporary = /(?:\\|\/)(?:Temp|tmp)(?:\\|\/)/i.test(path) || /임시 폴더/.test(description);
  const unsigned = /서명 없|서명이 없/.test(description) && !/확인되지 않았|아직 모릅니다/.test(description);
  const changedService = service && /서비스 실행 파일이 바뀌|새 서비스|서비스 등록|목록에 없는 서비스/.test(description);
  const newTask = task && /처음 보는 예약 작업|예약 작업 이름이 임의 문자열|시작 프로그램과 예약 작업/.test(description);
  const startup = service && /시작 폴더에 평소 목록에 없는|시작 프로그램과 예약 작업/.test(description);
  const persistent = /다시 켜도 남|시작 프로그램과 예약 작업/.test(description);
  const strong = level >= 10 && ((changedService && (unsigned || temporary || persistent))
    || (newTask && temporary) || startup);
  const reason = startup ? PATTERNS[2].name : task ? PATTERNS[1].name : PATTERNS[0].name;
  if (strong) return result(0.91, reason);
  return result(0.58, reason);
}
