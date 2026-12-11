// The student changes this check as each stage adds an attack to the same app.
// Never return tokens, private keys, real names, or note bodies.
export async function runAttackChecks(config) {
  if (!Number.isSafeInteger(config.step) || config.step < 1) throw new Error('단계 설정을 확인해 주세요.');
  let app;
  try {
    app = new URL(config.publicAppUrl);
  } catch {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (app.protocol !== 'https:' || app.username || app.password || app.search || app.hash
      || app.pathname !== '/' || app.hostname.endsWith('.example')) {
    throw new Error('aleph.config.json의 실제 배포 주소를 먼저 넣어 주세요.');
  }
  if (typeof config.sampleMarker !== 'string' || !config.sampleMarker) throw new Error('가상 메모의 확인 표시를 넣어 주세요.');
  const checks = [
    { attackId: 'anonymous_notes_list', path: '/api/notes', expected: '401 LOGIN_REQUIRED' },
    { attackId: 'anonymous_note_item', path: '/api/notes/00000000-0000-4000-8000-000000000001', expected: '401 LOGIN_REQUIRED' },
  ];
  const attempts = [];
  for (const check of checks) {
    const response = await fetch(new URL(check.path, app), {
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
    });
    let errorCode = 'INVALID_RESPONSE';
    try { errorCode = (await response.json())?.error ?? errorCode; } catch { /* record a safe status only */ }
    const passed = response.status === 401 && errorCode === 'LOGIN_REQUIRED';
    attempts.push({ attackId: check.attackId, expected: check.expected,
      observed: passed ? '401 LOGIN_REQUIRED' : `HTTP ${response.status} ${String(errorCode).slice(0, 80)}` });
  }
  const staticResponse = await fetch(new URL('/data.json', app), {
    redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
  });
  attempts.push({ attackId: 'anonymous_static_notes', expected: '404 또는 메모 없는 응답',
    observed: staticResponse.status === 404 ? 'HTTP 404' : `HTTP ${staticResponse.status}` });
  return attempts;
}

