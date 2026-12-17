import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendDenyCandidates } from '../brute-force/respond.mjs';

export function buildDenyCandidates(alerts, decisions, now = new Date()) {
  const byId = new Map(alerts.map((alert) => [alert.id, alert]));
  const normalSources = new Set(decisions.filter((item) => item.action === 'record')
    .map((item) => byId.get(item.alertId)?.data?.srcip).filter(Boolean));
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  return decisions.flatMap((item) => {
    const sourceAddress = byId.get(item.alertId)?.data?.srcip;
    if (item.action !== 'block' || item.confidence < 0.85 || !sourceAddress || normalSources.has(sourceAddress)) return [];
    return [{ id: `persistence:${item.alertId}`, action: 'deny', sourceAddress, expiresAt,
      evidenceAlertId: item.alertId, reason: item.reason }];
  });
}

export async function runResponse(root, now = new Date()) {
  const fixture = JSON.parse(await readFile(join(root, 'xdr', 'fixtures', 'persistence.json'), 'utf8'));
  const result = JSON.parse(await readFile(join(root, 'xdr', 'persistence', 'result.json'), 'utf8'));
  if (fixture?.moduleKey !== 'persistence' || result?.moduleKey !== 'persistence') throw new Error('지속성 결과 파일이 아닙니다.');
  const denyRules = appendDenyCandidates([], buildDenyCandidates(fixture.alerts, result.decisions, now));
  const outDir = join(root, 'xdr', 'persistence');
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'deny-rules.json'), `${JSON.stringify({ generatedAt: now.toISOString(), rules: denyRules }, null, 2)}\n`, 'utf8');
  const byId = new Map(fixture.alerts.map((alert) => [alert.id, alert]));
  const lines = result.decisions.filter((item) => item.action === 'block' || item.action === 'alert')
    .map(({ alertId, action, confidence, reason }) => JSON.stringify({
      timestamp: byId.get(alertId)?.timestamp ?? '', alertId, action, confidence, reason,
    }));
  if (lines.length) await appendFile(join(root, 'xdr', 'alerts.log'), `${lines.join('\n')}\n`, 'utf8');
  return { denyRules, alertCount: lines.length };
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  try {
    const out = await runResponse(join(dirname(fileURLToPath(import.meta.url)), '..', '..'));
    console.log(`차단 후보 ${out.denyRules.length}건 · 알림 기록 ${out.alertCount}건`);
  } catch {
    console.error('XDR 응답 생성 실패');
    process.exitCode = 1;
  }
}
