import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function safeText(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/\$\{[^}]*\}/g, '[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, '[REDACTED]')
    .replace(/\b(?:password|passwd|secret|token|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED]')
    .replace(/[\r\n\t]/g, ' ').slice(0, 500);
}

export function projectAlert(alert) {
  return {
    timestamp: safeText(alert?.timestamp),
    sourceAddress: safeText(alert?.data?.srcip),
    account: safeText(alert?.data?.srcuser),
    ruleLevel: Number.isFinite(alert?.rule?.level) ? alert.rule.level : null,
    description: safeText(alert?.rule?.description),
  };
}

export async function readAlerts(filePath = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'known-cve.json')) {
  const fixture = JSON.parse(await readFile(filePath, 'utf8'));
  if (fixture?.schema !== 'aleph.xdr.fixture.v1' || fixture.moduleKey !== 'known-cve' || !Array.isArray(fixture.alerts)) {
    throw new Error('알려진 취약점 경보 묶음 형식이 아닙니다.');
  }
  return fixture.alerts.map(projectAlert);
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  try {
    for (const alert of await readAlerts()) console.log(JSON.stringify(alert));
  } catch {
    console.error('경보 읽기 실패');
    process.exitCode = 1;
  }
}
