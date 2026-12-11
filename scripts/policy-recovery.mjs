import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = resolve(import.meta.dirname, '..');
const backupDir = join(root, 'backups', 'step-9');
const localDir = join(root, '.local-backups', 'step-10');
const testPolicyPath = join(localDir, 'test-policy.json');
const auditPath = join(localDir, 'audit.jsonl');
const files = ['decider.mjs', 'allowed-routes.json', 'database-access-policy.json'];
const sha256 = value => createHash('sha256').update(value).digest('hex');
const readJson = path => JSON.parse(readFileSync(path, 'utf8'));
const jsonBytes = value => Buffer.from(`${JSON.stringify(value, null, 2)}\n`);
const equal = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function verifyBackup() {
  const manifestPath = join(backupDir, 'manifest.json');
  const manifestBytes = readFileSync(manifestPath);
  const expectedManifestHash = readFileSync(join(backupDir, 'manifest.sha256'), 'utf8').trim().split(/\s+/u)[0];
  if (sha256(manifestBytes) !== expectedManifestHash) throw new Error('안전 정책 manifest 해시가 맞지 않습니다. 중단합니다.');
  const manifest = JSON.parse(manifestBytes.toString('utf8'));
  if (manifest.schema !== 'byteback.safe-policy.v1' || manifest.step !== 9
      || !/^[0-9a-f]{40}$/u.test(manifest.sourceCommit ?? '')) {
    throw new Error('안전 정책 사본의 버전 정보가 맞지 않습니다. 중단합니다.');
  }
  for (const name of files) {
    const bytes = readFileSync(join(backupDir, name));
    if (sha256(bytes) !== manifest.files?.[name]) throw new Error(`안전 정책 사본 해시 불일치: ${name}. 중단합니다.`);
  }
  const configRoutes = readJson(join(backupDir, 'allowed-routes.json'));
  const databasePolicy = readJson(join(backupDir, 'database-access-policy.json'));
  const deciderUrl = pathToFileURL(join(backupDir, 'decider.mjs'));
  return { manifest, configRoutes, databasePolicy, deciderUrl };
}

async function safePolicy() {
  const verified = verifyBackup();
  const { RULE_IDS } = await import(verified.deciderUrl.href);
  if (!Array.isArray(RULE_IDS) || RULE_IDS.some(id => typeof id !== 'string')) {
    throw new Error('안전 정책 사본의 RULE_IDS가 올바르지 않습니다. 중단합니다.');
  }
  return {
    schema: 'byteback.test-policy.v1',
    sourceCommit: verified.manifest.sourceCommit,
    deciderRuleIds: [...RULE_IDS],
    allowedRoutes: verified.configRoutes,
    databaseAccess: verified.databasePolicy,
  };
}

function attackedPolicy(policy) {
  const changed = structuredClone(policy);
  const route = { method: 'GET', path: '/api/notes' };
  if (changed.allowedRoutes.some(item => item.method === route.method && item.path === route.path)) {
    throw new Error('시험 변경 경로가 안전 사본에 이미 있습니다. 중단합니다.');
  }
  changed.allowedRoutes.push(route);
  return changed;
}

function changedPaths(before, after) {
  const changes = [];
  if (!equal(before.deciderRuleIds, after.deciderRuleIds)) changes.push('deciderRuleIds 변경');
  if (!equal(before.databaseAccess, after.databaseAccess)) changes.push('databaseAccess 변경');
  const beforeRoutes = new Set(before.allowedRoutes.map(item => `${item.method} ${item.path}`));
  const afterRoutes = new Set(after.allowedRoutes.map(item => `${item.method} ${item.path}`));
  for (const route of afterRoutes) if (!beforeRoutes.has(route)) changes.push(`allowedRoutes 추가: ${route}`);
  for (const route of beforeRoutes) if (!afterRoutes.has(route)) changes.push(`allowedRoutes 제거: ${route}`);
  if (before.sourceCommit !== after.sourceCommit) changes.push('sourceCommit 변경');
  return changes;
}

function atomicJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temporary, jsonBytes(value), { flag: 'wx' });
  renameSync(temporary, path);
}

function appendAudit(action, details) {
  mkdirSync(localDir, { recursive: true });
  appendFileSync(auditPath, `${JSON.stringify({ at: new Date().toISOString(), action, ...details })}\n`, { encoding: 'utf8', flag: 'a' });
}

function auditCount() {
  if (!existsSync(auditPath)) return 0;
  const text = readFileSync(auditPath, 'utf8');
  return text.split(/\r?\n/u).filter(Boolean).length;
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const apply = args.includes('--apply');
  const policy = await safePolicy();
  if (command === 'preview-attack' || command === 'simulate') {
    if (existsSync(testPolicyPath)) throw new Error('기존 시험 정책이 있습니다. 먼저 diff/restore로 확인하세요.');
    const changed = attackedPolicy(policy);
    const plan = changedPaths(policy, changed);
    process.stdout.write(`복원 기준: ${policy.sourceCommit}\n실행 대상: ${testPolicyPath}\n예상 변경: ${plan.join('; ')}\n실제 운영 정책 변경: 없음\n`);
    if (command === 'preview-attack' || !apply) return;
    atomicJson(testPolicyPath, changed);
    appendAudit('test_policy_tampered', { changedPaths: plan, policyHash: sha256(jsonBytes(changed)) });
    process.stdout.write('시험용 사본만 변경했습니다. 감사 기록은 추가했고 기존 기록은 보존했습니다.\n');
    return;
  }

  if (command === 'diff') {
    if (!existsSync(testPolicyPath)) throw new Error('시험 정책 사본이 없습니다. simulate --apply 전에는 비교할 수 없습니다.');
    const test = readJson(testPolicyPath);
    process.stdout.write(`${changedPaths(policy, test).join('\n') || '정책 차이 없음'}\n`);
    return;
  }

  if (command === 'preview-restore' || command === 'restore') {
    if (!existsSync(testPolicyPath)) throw new Error('시험 정책 사본이 없습니다. 복원을 중단합니다.');
    const test = readJson(testPolicyPath);
    const expectedAttack = attackedPolicy(policy);
    if (!equal(test, expectedAttack)) throw new Error('시험 사본의 변경 범위가 예상과 다릅니다. 다른 변경을 보존하기 위해 중단합니다.');
    const plan = changedPaths(test, policy);
    process.stdout.write(`검증한 복원 버전: ${policy.sourceCommit}\n복원 대상: ${testPolicyPath}\n바뀔 항목: ${plan.join('; ')}\n보존: decider 규칙, DB 정책 사본, 기존 감사 기록\n실제 운영 정책 변경: 없음\n`);
    if (command === 'preview-restore' || !apply) return;
    const beforeAudit = auditCount();
    atomicJson(testPolicyPath, policy);
    appendAudit('test_policy_restored', { restoredFrom: policy.sourceCommit, restoredPaths: plan });
    if (auditCount() !== beforeAudit + 1) throw new Error('감사 기록 보존 검증에 실패했습니다.');
    process.stdout.write('시험 정책 사본을 복원했고, 감사 기록은 기존 내용을 보존한 채 1건 추가했습니다.\n');
    return;
  }

  if (command === 'verify') {
    if (!existsSync(testPolicyPath)) throw new Error('시험 정책 사본이 없습니다.');
    const test = readJson(testPolicyPath);
    if (!equal(policy, test)) throw new Error('시험 정책 사본이 안전 사본과 다릅니다.');
    process.stdout.write(`검증 통과 · 안전 사본 ${policy.sourceCommit} · 시험 정책 동일 · 감사 기록 ${auditCount()}건 보존\n`);
    return;
  }

  throw new Error('사용법: node scripts/policy-recovery.mjs preview-attack | simulate --apply | diff | preview-restore | restore --apply | verify');
}

main().catch(error => {
  process.stderr.write(`복구 도구 첫 오류: ${error.message}\n`);
  process.exitCode = 1;
});
