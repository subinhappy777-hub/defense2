import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appendDenyCandidates } from '../brute-force/respond.mjs';

export function buildDenyCandidates(alerts, decisions, now = new Date()) {
  const byId = new Map(alerts.map((alert) => [alert.id, alert]));
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();
  return decisions.flatMap((item) => {
    const alert = byId.get(item.alertId);
    const account = alert?.data?.srcuser;
    const sourceAddress = alert?.data?.srcip;
    if (item.action !== 'block' || item.confidence < 0.85 || !account || !sourceAddress) return [];
    return [{ id: `privilege:${item.alertId}`, action: 'deny', account, sourceAddress,
      expiresAt, evidenceAlertId: item.alertId, reason: item.reason }];
  });
}

// 운영 앞단이 검증한 계정과 접속 주소만 받습니다. 브라우저가 보낸 계정 이름은 사용하지 않습니다.
export function applyPrivilegeGate({ baseDecision, verifiedAccount, verifiedSourceAddress, denyRules, now = new Date() }) {
  if (!baseDecision || !['allow', 'deny', 'step_up'].includes(baseDecision.decision)) throw new TypeError('기존 ZTNA 판정이 필요합니다.');
  if (!Array.isArray(denyRules)) throw new TypeError('차단 규칙 배열이 필요합니다.');
  const nowMs = now.getTime();
  const match = denyRules.find((rule) => rule.action === 'deny' && rule.account === verifiedAccount
    && rule.sourceAddress === verifiedSourceAddress && rule.evidenceAlertId
    && Number.isFinite(Date.parse(rule.expiresAt)) && Date.parse(rule.expiresAt) > nowMs);
  const addedDeny = baseDecision.decision === 'allow' && Boolean(match);
  return { decision: addedDeny ? 'deny' : baseDecision.decision, baseDecision,
    ruleId: addedDeny ? match.id : null, evidenceAlertId: addedDeny ? match.evidenceAlertId : null };
}

export async function runResponse(root, now = new Date()) {
  const fixture = JSON.parse(await readFile(join(root, 'xdr', 'fixtures', 'privilege.json'), 'utf8'));
  const result = JSON.parse(await readFile(join(root, 'xdr', 'privilege', 'result.json'), 'utf8'));
  if (fixture?.moduleKey !== 'privilege' || result?.moduleKey !== 'privilege') throw new Error('권한 상승 결과 파일이 아닙니다.');
  const denyRules = appendDenyCandidates([], buildDenyCandidates(fixture.alerts, result.decisions, now));
  const outDir = join(root, 'xdr', 'privilege');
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

