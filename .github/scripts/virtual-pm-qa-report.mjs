#!/usr/bin/env node
// Turn the actual contributor test step into one Workloop QA scenario.
// This does not assert live product acceptance or mark any task Done.
import { mkdir, writeFile } from 'node:fs/promises';

const outcome = process.env.VIRTUAL_PM_CHECK_OUTCOME;
const status = outcome === 'success' ? 'PASS' : outcome === 'failure' ? 'FAIL' : 'NOT RUN';
const report = {
  generatedAt: new Date().toISOString(),
  summary: { passed: status === 'PASS' ? 1 : 0, failed: status === 'FAIL' ? 1 : 0, notRun: status === 'NOT RUN' ? 1 : 0 },
  scenarios: [{ id: 'virtual-pm-contributor-tests', title: 'Virtual PM contributor test suite', automated: status }],
};
await mkdir('virtual-pm-qa', { recursive: true });
await writeFile('virtual-pm-qa/report.json', `${JSON.stringify(report, null, 2)}\n`, 'utf8');
process.stdout.write(`Contributor QA recorded as ${status}; live acceptance remains separate.\n`);
