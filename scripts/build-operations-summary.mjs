import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { RULE_IDS } from '../src/decider.mjs';

export async function writeOperationsSummary(root, config) {
  const fixtures = [];
  for (const name of ['brute-force', 'web-injection']) {
    const result = JSON.parse(await readFile(join(root, 'xdr', name, 'result.json'), 'utf8'));
    const counts = { block: 0, alert: 0, record: 0 };
    for (const decision of result.decisions ?? []) {
      if (Object.hasOwn(counts, decision.action)) counts[decision.action] += 1;
    }
    fixtures.push({ name, counts, events: Object.values(counts).reduce((a, b) => a + b, 0) });
  }
  const summary = {
    schema: 'byteback.operations.v1', step: config.step,
    policy: { source: 'src/decider.mjs', ruleIds: [...RULE_IDS] },
    detection: { liveStatus: 'not_run', fixtures },
    revocation: { status: 'not_connected' },
    recovery: { version: 'byteback.private-note.v1', route: config.restoreRoute, status: 'not_run' },
  };
  await writeFile(join(root, 'public', 'operations-summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
}
