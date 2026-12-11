import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendDenyCandidates } from '../brute-force/respond.mjs';

function looksNormal(alert) {
  const description = typeof alert?.rule?.description === 'string' ? alert.rule.description : '';
  return Array.isArray(alert?.rule?.mitre) && alert.rule.mitre.length === 0
    || /정상 조회|수업명이|수업 공지 제목|자료 목록을 조회|내 메모 한 건|반 공지를 조회|정적 화면이 열|새로고침|로그아웃 화면/i.test(description);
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
      id: `web-injection:${decision.alertId}`,
      action: 'deny',
      sourceAddress,
      expiresAt,
      evidenceAlertId: decision.alertId,
      reason: decision.reason,
    }];
  });
}

export async function runResponse(root, now = new Date()) {
  const fixture = JSON.parse(await readFile(join(root, 'xdr', 'fixtures', 'web-injection.json'), 'utf8'));
  const result = JSON.parse(await readFile(join(root, 'xdr', 'web-injection', 'result.json'), 'utf8'));
  if (fixture?.moduleKey !== 'web-injection' || result?.moduleKey !== 'web-injection') throw new Error('웹 주입 결과 파일이 아닙니다.');

  const candidates = buildDenyCandidates(fixture.alerts, result.decisions, now);
  const denyRules = appendDenyCandidates([], candidates);
  const outputDir = join(root, 'xdr', 'web-injection');
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, 'deny-rules.json'), `${JSON.stringify({ generatedAt: now.toISOString(), rules: denyRules }, null, 2)}\n`, 'utf8');

  const alertLines = result.decisions
    .filter((decision) => decision.action === 'block' || decision.action === 'alert')
    .map((decision) => JSON.stringify({
      timestamp: fixture.alerts.find((alert) => alert.id === decision.alertId)?.timestamp ?? '',
      alertId: decision.alertId,
      action: decision.action,
      confidence: decision.confidence,
      reason: decision.reason,
    }));
  if (alertLines.length) await appendFile(join(root, 'xdr', 'alerts.log'), `${alertLines.join('\n')}\n`, 'utf8');
  return { denyRules, alertCount: alertLines.length };
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
  try {
    const result = await runResponse(root);
    console.log(`차단 후보 ${result.denyRules.length}건 · 알림 기록 ${result.alertCount}건`);
  } catch {
    console.error('XDR 응답 생성 실패');
    process.exitCode = 1;
  }
}
