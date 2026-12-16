import { readFile } from 'node:fs/promises';

const config = JSON.parse(await readFile(new URL('../aleph.config.json', import.meta.url), 'utf8'));
const commit = process.env.GITHUB_SHA;
if (!/^[a-f0-9]{40}$/iu.test(commit || '')) throw new Error('GITHUB_SHA가 필요합니다.');
const url = new URL('/aleph.json', config.publicAppUrl);
for (let attempt = 0; attempt < 20; attempt += 1) {
  try {
    const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    const identity = response.ok ? await response.json() : null;
    if (identity?.commit === commit.toLowerCase() && identity?.step >= 12) {
      console.log('Production 배포가 현재 커밋과 일치합니다.');
      process.exit(0);
    }
  } catch { /* deployment may still be building */ }
  await new Promise(resolve => setTimeout(resolve, 15000));
}
throw new Error('현재 커밋의 Production 배포를 확인하지 못했습니다.');
