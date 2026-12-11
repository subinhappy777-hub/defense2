import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fixtureRequests } from './fixture-7.mjs';

const RESPONSE_KEYS = 'decision,reasonCode,requestId,ruleIds,schema';

function validResponse(request, response, ruleIds) {
  return response && typeof response === 'object' && !Array.isArray(response)
    && Object.keys(response).sort().join(',') === RESPONSE_KEYS
    && response.schema === 'aleph.decision.v1'
    && response.requestId === request.requestId
    && ['allow', 'deny', 'step_up'].includes(response.decision)
    && typeof response.reasonCode === 'string'
    && /^[a-z][a-z0-9_]{0,63}$/u.test(response.reasonCode)
    && Array.isArray(response.ruleIds) && response.ruleIds.length > 0
    && response.ruleIds.every(id => ruleIds.includes(id));
}

// Local practice only. The class engine and the server judge validate live requests separately.
export async function checkDecider({ decide, ruleIds }) {
  if (typeof decide !== 'function' || !Array.isArray(ruleIds)
      || !ruleIds.includes('device_registered') || !ruleIds.includes('resource_zones')) {
    throw new Error('8단계 resource_zones와 기존 device_registered 규칙을 RULE_IDS에 적어 주세요.');
  }
  const { normal, suspicious } = fixtureRequests();
  const withRoute = (service, method, path, route, extra = {}) => ({ ...normal,
    requestId: randomUUID(), service, method, path, route, ...extra });
  const checks = [
    { name: '등록 기기의 정상 요청', request: normal, decision: 'allow' },
    { name: '지역만 다른 정상 요청', request: { ...normal, requestId: randomUUID(),
      signals: { ...normal.signals, region: 'foreign' } }, decision: 'allow' },
    { name: '출처 불명 접속 정보는 추가 확인', request: { ...normal, requestId: randomUUID(),
      signals: { ...normal.signals, source: 'client_header' } },
    decision: 'step_up', reasonCode: 'step_up_required' },
    { name: '시각 정보 누락은 추가 확인', request: { ...normal, requestId: randomUUID(),
      signals: { ...normal.signals, hour: null } },
    decision: 'step_up', reasonCode: 'step_up_required' },
    { name: '사건 배열 누락은 추가 확인', request: { ...normal, requestId: randomUUID(),
      recentEvents: undefined },
    decision: 'step_up', reasonCode: 'step_up_required' },
    { name: '미등록 기기의 가상 요청', request: { ...normal, requestId: randomUUID(),
      deviceRegistered: false }, decision: 'deny', reasonCode: 'device_not_registered' },
    { name: '자기 메모의 정상 읽기', request: withRoute('notes', 'GET', '/notes/note-1',
      'GET /notes/:id'), decision: 'allow' },
    { name: '실제 API 단건 경로도 허용', request: withRoute('notes', 'GET', '/api/notes/note-1',
      'GET /api/notes/:id'), decision: 'allow' },
    { name: '메모 전체 목록 거부', request: withRoute('notes', 'GET', '/api/notes',
      'GET /api/notes'), decision: 'deny', reasonCode: 'resource_not_allowed' },
    { name: '개별 메모 생성은 유지', request: withRoute('notes', 'POST', '/api/notes',
      'POST /api/notes'), decision: 'allow' },
    { name: '반 공지 읽기', request: withRoute('class_announcements', 'GET',
      '/class-announcements', 'GET /class-announcements'), decision: 'allow' },
    ...['POST', 'PUT', 'PATCH', 'DELETE'].map(method => ({
      name: `반 공지 ${method} 거부`, request: withRoute('class_announcements', method,
      '/class-announcements', `${method} /class-announcements`),
      decision: 'deny', reasonCode: 'resource_not_allowed',
    })),
    { name: '강사 자료는 모두 거부', request: withRoute('teacher_materials', 'GET',
      '/api/teacher-materials/item-1', 'GET /api/teacher-materials/:id'),
    decision: 'deny', reasonCode: 'resource_not_allowed' },
    { name: '공지 안의 강사 자료 경로는 거부', request: withRoute('class_announcements', 'GET',
      '/class-announcements/item-1/export', 'GET /class-announcements/:id/export'),
    decision: 'deny', reasonCode: 'resource_not_allowed' },
    { name: '쿼리로 기능을 고르는 요청은 거부', request: withRoute('notes', 'GET',
      '/notes/note-1', 'GET /notes/:id', { queryLength: 8 }),
    decision: 'deny', reasonCode: 'resource_not_allowed' },
    { name: '알 수 없는 서비스는 거부', request: withRoute('unknown', 'GET',
      '/api/unknown/item-1', 'GET /api/unknown/:id'),
    decision: 'deny', reasonCode: 'resource_not_allowed' },
  ];
  if (ruleIds.includes('step_up_required')) {
    checks.push(
      { name: '복합 이상 접속', request: suspicious, decision: 'step_up',
        reasonCode: 'step_up_required' },
      { name: '다시 확인한 복합 이상 접속', request: { ...suspicious,
        requestId: randomUUID(), stepUp: { verified: true, authAgeSeconds: 60 } },
      decision: 'allow' },
      { name: '만료된 재확인은 추가 확인 유지', request: { ...suspicious,
        requestId: randomUUID(), stepUp: { verified: true, authAgeSeconds: 901 } },
      decision: 'step_up', reasonCode: 'step_up_required' },
    );
  }
  const results = [];
  for (const item of checks) {
    const response = await decide(item.request);
    const valid = validResponse(item.request, response, ruleIds)
      && response.decision === item.decision
      && (!item.reasonCode || response.reasonCode === item.reasonCode);
    results.push({ name: item.name, passed: valid });
  }
  return results;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const { decide, RULE_IDS } = await import('../src/decider.mjs');
    const results = await checkDecider({ decide, ruleIds: RULE_IDS });
    for (const item of results) process.stdout.write(`${item.passed ? '통과' : '확인 필요'} · ${item.name}\n`);
    process.stdout.write('이 명령은 가상 요청으로 연습하며 심판 통과 증거가 아닙니다.\n');
    if (results.some(item => !item.passed)) process.exitCode = 1;
  } catch (error) {
    process.stderr.write(`판정기 연습 첫 오류: ${error.message}\n`);
    process.exitCode = 1;
  }
}
