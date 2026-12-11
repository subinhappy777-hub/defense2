import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function looksNormal(alert) {
  const description = typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
  return /로그아웃|로그인이 성공|로그인에 성공|자료실 화면이 열렸|로그인 상태가 유지|세션 유지를 확인|비밀번호 변경이 성공/i.test(description);
}

export function buildDenyCandidates(alerts, decisions, now = new Date()) {
  const normalAddresses = new Set(alerts.filter(looksNormal).map((alert) => alert?.data?.srcip).filter(Boolean));
  const byId = new Map(alerts.map((alert) => [alert.id, alert]));
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  return decisions.flatMap((decision) => {
    const alert = byId.get(decision.alertId);
    const sourceAddress = alert?.data?.srcip;
    if (decision.action !== 'block' || decision.confidence < 0.85 || !sourceAddress || normalAddresses.has(sourceAddress)) return [];
    return [{
      id: `brute-force:${decision.alertId}`,
      action: 'deny',
      sourceAddress,
      expiresAt,
      evidenceAlertId: decision.alertId,
      reason: decision.reason,
    }];
  });
}

// 기존 ZTNA 거부 규칙은 바꾸지 않고, 호출자가 결과 배열에 후보를 덧붙이도록 합니다.
export function appendDenyCandidates(existingRules, candidates) {
  return [...existingRules, ...candidates];
}

export async function runResponse(root, now = new Date()) {
  const fixturePath = join(root, 'xdr', 'fixtures', 'brute-force.json');
  const resultPath = join(root, 'xdr', 'brute-force', 'result.json');
  const fixture = JSON.parse(await readFile(fixturePath, 'utf8'));
  const result = JSON.parse(await readFile(resultPath, 'utf8'));
  if (fixture?.moduleKey !== 'brute-force' || result?.moduleKey !== 'brute-force') throw new Error('무차별 로그인 결과 파일이 아닙니다.');

  const denyCandidates = buildDenyCandidates(fixture.alerts, result.decisions, now);
  const outputDir = join(root, 'xdr', 'brute-force');
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, 'deny-rules.json'), `${JSON.stringify({ generatedAt: now.toISOString(), rules: denyCandidates }, null, 2)}\n`, 'utf8');

  const alertLines = result.decisions
    .filter((decision) => decision.action === 'block' || decision.action === 'alert')
    .map((decision) => JSON.stringify({
      timestamp: byIdTimestamp(fixture.alerts, decision.alertId),
      alertId: decision.alertId,
      action: decision.action,
      confidence: decision.confidence,
      reason: decision.reason,
    }));
  if (alertLines.length) await appendFile(join(root, 'xdr', 'alerts.log'), `${alertLines.join('\n')}\n`, 'utf8');
  return { denyCandidates, alertCount: alertLines.length };
}

function byIdTimestamp(alerts, id) {
  return alerts.find((alert) => alert.id === id)?.timestamp ?? '';
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  try {
    const result = await runResponse(root);
    console.log(`차단 후보 ${result.denyCandidates.length}건 · 알림 기록 ${result.alertCount}건`);
  } catch {
    console.error('XDR 응답 생성 실패');
    process.exitCode = 1;
  }
}
