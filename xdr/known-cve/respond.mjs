import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendDenyCandidates } from '../brute-force/respond.mjs';

export function buildDenyCandidates(alerts, decisions, now = new Date()) {
  const byId = new Map(alerts.map((alert) => [alert.id, alert]));
  const normalAddresses = new Set(decisions.filter((decision) => decision.action === 'record')
    .map((decision) => byId.get(decision.alertId)?.data?.srcip).filter(Boolean));
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  return decisions.flatMap((decision) => {
    const sourceAddress = byId.get(decision.alertId)?.data?.srcip;
    if (decision.action !== 'block' || decision.confidence < 0.85 || typeof sourceAddress !== 'string'
      || !sourceAddress || normalAddresses.has(sourceAddress)) return [];
    return [{ id: `known-cve:${decision.alertId}`, action: 'deny', sourceAddress, expiresAt,
      evidenceAlertId: decision.alertId, reason: decision.reason }];
  });
}

// 기존 규칙을 보존하고 ZTNA 보조 게이트에 전달할 후보만 덧붙입니다.
export function appendKnownCveCandidates(existingRules, candidates) {
  return appendDenyCandidates(existingRules, candidates);
}

export async function runResponse(root, now = new Date()) {
  const fixture = JSON.parse(await readFile(join(root, 'xdr', 'fixtures', 'known-cve.json'), 'utf8'));
  const result = JSON.parse(await readFile(join(root, 'xdr', 'known-cve', 'result.json'), 'utf8'));
  if (fixture?.moduleKey !== 'known-cve' || result?.moduleKey !== 'known-cve') throw new Error('경보 결과 파일이 아닙니다.');
  const candidates = buildDenyCandidates(fixture.alerts, result.decisions, now);
  const denyRules = appendKnownCveCandidates([], candidates);
  const outputDir = join(root, 'xdr', 'known-cve');
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(outputDir, 'deny-rules.json'), `${JSON.stringify({ generatedAt: now.toISOString(), rules: denyRules }, null, 2)}\n`, 'utf8');
  const byId = new Map(fixture.alerts.map((alert) => [alert.id, alert]));
  const lines = result.decisions.filter((decision) => decision.action === 'block' || decision.action === 'alert')
    .map(({ alertId, action, confidence, reason }) => JSON.stringify({
      timestamp: byId.get(alertId)?.timestamp ?? '', alertId, action, confidence, reason,
    }));
  if (lines.length) await appendFile(join(root, 'xdr', 'alerts.log'), `${lines.join('\n')}\n`, 'utf8');
  return { denyRules, alertCount: lines.length };
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  try {
    const result = await runResponse(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
    console.log(`차단 후보 ${result.denyRules.length}건 · 알림 기록 ${result.alertCount}건`);
  } catch {
    console.error('XDR 응답 생성 실패');
    process.exitCode = 1;
  }
}
