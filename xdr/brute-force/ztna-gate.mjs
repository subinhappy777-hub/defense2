function isActiveDenyRule(rule, verifiedSourceAddress, nowMs) {
  if (!rule || rule.action !== 'deny' || !rule.id || !rule.evidenceAlertId) return false;
  if (typeof verifiedSourceAddress !== 'string' || rule.sourceAddress !== verifiedSourceAddress) return false;
  const expiresAt = Date.parse(rule.expiresAt);
  return Number.isFinite(expiresAt) && expiresAt > nowMs;
}

// Supplemental edge gate: it can add a deny to an existing allow, but never changes
// the base ZTNA decision or accepts source addresses copied from an application request.
export function applyBruteForceGate({ baseDecision, verifiedSourceAddress, denyRules, now = new Date() }) {
  if (!baseDecision || !['allow', 'deny', 'step_up'].includes(baseDecision.decision)) {
    throw new TypeError('기존 ZTNA 판정이 필요합니다.');
  }
  if (!Array.isArray(denyRules)) throw new TypeError('차단 규칙 배열이 필요합니다.');

  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  if (!Number.isFinite(nowMs)) throw new TypeError('유효한 현재 시각이 필요합니다.');
  const matchedRule = denyRules.find((rule) => isActiveDenyRule(rule, verifiedSourceAddress, nowMs));
  const addedDeny = baseDecision.decision === 'allow' && Boolean(matchedRule);

  return {
    schema: 'aleph.xdr.ztna-gate.v1',
    decision: addedDeny ? 'deny' : baseDecision.decision,
    baseDecision,
    ruleId: addedDeny ? matchedRule.id : null,
    evidenceAlertId: addedDeny ? matchedRule.evidenceAlertId : null,
    expiresAt: addedDeny ? matchedRule.expiresAt : null,
  };
}
