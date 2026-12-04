import assert from 'node:assert/strict';
import test from 'node:test';
import { analyzeEpic } from '../src/engine/index.js';
import { epicScenarios } from '../src/engine/epic-scenarios.js';
import { createAuditReport } from '../src/engine/artifacts.js';

const ticket = (n, jira) => ({ key: `TEAM-${n}`, jira });
const run = (prd, ...issues) => analyzeEpic({ prd, issues });
const types = result => result.findings.map(row => row.type);
const approved = '# Requirements\n- Export signed ledger reports.';

for (const scenario of epicScenarios) {
  test(`${scenario.key} maps distributed requirements and cites both conflicting Jira tickets`, () => {
    const result = analyzeEpic(scenario);
    assert.ok(result.issueKeys.length >= 4 && result.issueKeys.length <= 6);
    const conflict = result.findings.find(row => row.type === 'cross_ticket_conflict');
    assert.deepEqual(conflict.issueKeys, scenario.issues.slice(1, 3).map(issue => issue.key));
    assert.deepEqual(conflict.sources.map(span => span.quote), [`- ${scenario.limit}`, `- ${scenario.conflict}`]);
    assert.deepEqual(result.coverage.filter(row => !row.issueKeys.length).map(row => row.requirement.quote), [`- ${scenario.orphan}`]);
    assert.equal(result.findings.filter(row => row.type === 'unauthorized_scope').length, 1);
    const sources = new Map([['prd', scenario.prd], ...scenario.issues.map(issue => [issue.key, issue.jira])]);
    for (const finding of result.findings) for (const span of finding.sources) {
      assert.equal(sources.get(span.document).slice(span.start, span.end), span.quote);
    }
  });
  test(`${scenario.key} wording repair clears cross-ticket contradictions`, () => {
    const issues = scenario.issues.map(issue => ({ ...issue, jira: issue.jira.replace(scenario.conflict, scenario.limit) }));
    const result = analyzeEpic({ prd: scenario.prd, issues });
    assert.equal(types(result).includes('cross_ticket_conflict'), false);
    assert.ok(result.score < analyzeEpic(scenario).score);
    assert.ok(types(result).includes('orphaned_requirement'));
  });
}

test('late child coverage prevents a false orphan across six issues', () => {
  const result = run(approved, ...Array.from({ length: 5 }, (_, n) => ticket(n + 1, '')), ticket(6, approved));
  assert.deepEqual(result.coverage[0].issueKeys, ['TEAM-6']);
  assert.deepEqual(types(result), []);
});

test('out-of-scope PRD lines are never required coverage', () => {
  const result = run(`${approved}\n# Non-goals\n- Build a delivery robot.`, ticket(1, approved));
  assert.equal(result.coverage.length, 1);
  assert.deepEqual(result.findings, []);
});

test('Jira exclusions cannot satisfy approved PRD requirements', () => {
  const result = run(approved, ticket(1, '# Out of scope\n- Export signed ledger reports.'));
  assert.deepEqual(types(result), ['orphaned_requirement']);
});

test('same-topic format substitution triggers orphan and unauthorized scope', () => {
  const result = run('# Requirements\n- Export reconciled merchant invoices as CSV.',
    ticket(1, '# Requirements\n- Export reconciled merchant invoices as PDF.'));
  assert.deepEqual(types(result), ['orphaned_requirement', 'unauthorized_scope']);
});

test('an explicitly excluded deliverable cites the approved exclusion', () => {
  const result = run(`${approved}\n# Out of scope\n- Generate a public payment feed.`,
    ticket(1, '# Description\n- Generate a public payment feed.'));
  const finding = result.findings.find(row => row.type === 'unauthorized_scope');
  assert.equal(finding.sources[0].role, 'quote');
  assert.equal(finding.sources[0].quote, '- Generate a public payment feed.');
});

test('unbulleted acceptance criteria can introduce potential scope', () => {
  assert.ok(types(run(approved, ticket(1, '# Acceptance criteria\nOperators receive automated SMS alerts.'))).includes('unauthorized_scope'));
});

test('non-task prose outside structured scope is not flagged as an addition', () => {
  assert.deepEqual(types(run(approved, ticket(1, `${approved}\n# Description\nThe upstream team meets on Thursday.`))), []);
});

test('strict inequalities at the same normalized threshold conflict', () => {
  const result = run('# Requirements\n- Search latency must be at most 1000 ms.',
    ticket(1, 'Search latency must be < 1 second.'), ticket(2, 'Search latency must be >= 1000 ms.'));
  assert.equal(result.findings.filter(row => row.type === 'cross_ticket_conflict').length, 1);
});

test('compatible bounds and unrelated metrics do not contradict', () => {
  const result = run('# Requirements\n- Search latency must be at most 1000 ms.',
    ticket(1, 'Search latency must be at most 1 second.'),
    ticket(2, 'Search latency must be at least 300 ms.\nUpload size must be at least 2 MB.'));
  assert.ok(!types(result).includes('cross_ticket_conflict'));
});

test('cross-ticket polarity only applies to matching obligations', () => {
  const result = run(approved, ticket(1, 'Operators must retain ledger data.'), ticket(2, 'Operators must not retain refund receipts.'));
  assert.ok(!types(result).includes('cross_ticket_conflict'));
});

test('duplicate child keys are rejected', () => {
  assert.throws(() => run(approved, ticket(1, approved), ticket(1, '')), /Duplicate child/);
});

test('empty, oversized and sparse child collections are rejected', () => {
  assert.throws(() => analyzeEpic({ prd: approved, issues: [] }), /one to 6/);
  assert.throws(() => analyzeEpic({ prd: approved, issues: Array(7) }), /one to 6/);
  assert.throws(() => analyzeEpic({ prd: approved, issues: Array(2) }), /valid issue key/);
});

test('blank PRDs and heading-only PRDs are rejected', () => {
  for (const prd of ['', '  \n ', '# Requirements']) assert.throws(() => run(prd, ticket(1, approved)), /approved PRD/);
});

test('overlong Jira sources and more than 400 nonblank lines are rejected', () => {
  assert.throws(() => run(approved, ticket(1, 'x'.repeat(40001))), /40,000/);
  assert.throws(() => run(approved, ticket(1, 'line\n'.repeat(401))), /400 nonblank/);
});

test('CRLF, Unicode and leading spaces keep source offsets exact', () => {
  const prd = '  # Requirements\r\n  - Export 🚀 reports.  \r\n';
  const result = run(prd, ticket(1, ''));
  const [span] = result.findings[0].sources;
  assert.equal(span.quote, '- Export 🚀 reports.');
  assert.equal(prd.slice(span.start, span.end), span.quote);
});

test('audit exports contain ownership and HTML-escaped evidence', () => {
  const prd = '# Requirements\n- Export <img src=x> ledger reports.';
  const result = run(prd, ticket(1, ''));
  const report = createAuditReport(result, 'TEAM-7');
  assert.match(report.html, /&lt;img src=x&gt;/);
  assert.doesNotMatch(report.html, /<img/);
  assert.match(report.markdown, /## Requirement traceability/);
  assert.match(report.jiraComment, /Audited Jira children: TEAM-1/);
  assert.match(report.jiraComment, /No matching child/);
});

test('six 400-line Jira sources retain a last-line orphan and last-pair contradiction', () => {
  const prose = Array.from({ length: 399 }, (_, n) => `Planning reference ${n}.`).join('\n');
  const result = run('# Requirements\n- Export signed ledger reports.\n- Reconciliation age must be exactly 60 days.',
    ...Array.from({ length: 4 }, (_, n) => ticket(n + 1, prose)),
    ticket(5, `${prose}\nReconciliation age must be exactly 60 days.`),
    ticket(6, `${prose}\nReconciliation age must be exactly 30 days.`));
  assert.deepEqual(result.coverage[0].issueKeys, []);
  assert.deepEqual(result.findings.find(row => row.type === 'cross_ticket_conflict').issueKeys, ['TEAM-5', 'TEAM-6']);
});
