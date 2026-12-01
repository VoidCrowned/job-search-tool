// Accessibility check (#127): runs the axe test on every page and prints the result as JSON.
// Usage: npm run a11y:check   (exit code 1 if any page has a violation)
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'a11y-'));
const report = join(dir, 'report.json');
try {
  const run = spawnSync('npx', ['vitest', 'run', 'src/web/a11y.test.tsx', '--reporter=dot'], {
    env: { ...process.env, A11Y_REPORT: report },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  let result: { ok: boolean };
  try {
    result = JSON.parse(readFileSync(report, 'utf8')) as { ok: boolean };
  } catch {
    result = { ok: false, error: `The test run wrote no report (exit code ${run.status}).` } as { ok: boolean };
  }
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.ok && run.status === 0 ? 0 : 1;
} finally {
  rmSync(dir, { recursive: true, force: true });
}
