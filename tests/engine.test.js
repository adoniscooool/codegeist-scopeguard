import assert from 'node:assert/strict';
import test from 'node:test';
import { analyze, createArtifacts, weights } from '../src/engine/index.js';
import { scenarios } from '../src/engine/scenarios.js';

function verifySpans(documents, result) {
  for (const item of result.findings) {
    assert.equal(item.weight, weights[item.type]);
    for (const side of ['prd', 'jira']) {
      const { start, end, quote, role } = item[side];
      assert.ok(Number.isInteger(start) && Number.isInteger(end));
      assert.ok(start >= 0 && end >= start && end <= documents[side].length);
      assert.equal(documents[side].slice(start, end), quote);
      assert.equal(quote.length === 0, role === 'empty_document');
    }
  }
}

for (const scenario of scenarios) {
  test(`${scenario.key} · ${scenario.title} returns exact findings, scores, and quotes`, () => {
    const result = analyze(scenario);
    assert.deepEqual(result.findings.map(finding => finding.type), scenario.expected);
    assert.equal(result.score, scenario.score);
    assert.deepEqual(analyze(scenario), result);
    verifySpans(scenario, result);
    const { jiraComment, confluenceTable, tableRows } = createArtifacts(result, scenario.key);
    assert.ok(jiraComment.includes(scenario.key));
    assert.ok(confluenceTable.includes(`${scenario.score}/100`));
    assert.equal(tableRows.length, result.findings.length);
    for (const finding of result.findings) {
      assert.ok(jiraComment.includes(finding.prd.quote));
      assert.ok(jiraComment.includes(finding.jira.quote));
    }
  });
}

test('quotes the PRD exclusion and Jira addition verbatim', () => {
  const [finding] = analyze(scenarios[0]).findings;
  assert.equal(finding.prd.quote, '- Scheduled email delivery.');
  assert.equal(finding.jira.quote, '- Add scheduled email delivery.');
});

test('missing criterion uses Jira context and keeps the full PRD quote', () => {
  const [finding] = analyze(scenarios[3]).findings;
  assert.equal(finding.prd.quote, '- Notify the customer by email after refunds.');
  assert.equal(finding.jira.quote, '# Acceptance criteria');
  assert.equal(finding.jira.role, 'absence_context');
});

test('counts textual overlap only inside Jira acceptance criteria for missing criteria', () => {
  const result = analyze({
    prd: '# Acceptance criteria\n- Notify customers after refunds.',
    jira: '# Description\n- Notify customers after refunds.\n# Acceptance criteria\n- Archive invoices.',
  });
  assert.deepEqual(result.findings.map(finding => finding.type), ['missing_criterion']);
});

test('absence against empty source uses the exact zero-length boundary', () => {
  const input = { prd: 'Acceptance Criteria:\nMatch receipts to refunds.', jira: '' };
  const result = analyze(input);
  assert.deepEqual(result.findings[0].jira, { start: 0, end: 0, quote: '', role: 'empty_document' });
  verifySpans(input, result);
  assert.deepEqual(analyze({ prd: '', jira: '' }), { score: 0, level: 'Clear', findings: [] });
});

test('supports CRLF, UTF-16 offsets, and repeated evidence lines', () => {
  const input = {
    prd: '🧾 PRD\r\n  # Scope\r\n   - Export invoices as CSV.  \r\n',
    jira: '🧾 Jira\r\n  - Export invoices as CSV.\r\n  - Add a PDF preview.\r\n  - Add a PDF preview.\r\n',
  };
  const result = analyze(input);
  assert.equal(result.findings.length, 2);
  assert.equal(result.findings[0].jira.start, input.jira.indexOf('- Add'));
  assert.equal(result.findings[1].jira.start, input.jira.lastIndexOf('- Add'));
  assert.equal(result.findings[0].prd.role, 'scope_context');
  verifySpans(input, result);
});

const numeric = (approved, current) => analyze({
  prd: `Constraints\n${approved}`, jira: `Constraints\n${current}`,
}).findings.map(finding => finding.type);

test('compares compatible units, strict bounds, counts, and percent constraints', () => {
  assert.deepEqual(numeric('Latency at most 1000 ms', 'Latency at least 1 second'), []);
  assert.deepEqual(numeric('Latency under 1000 ms', 'Latency at least 1 second'), ['numeric_conflict']);
  assert.deepEqual(numeric('Batch limit at most 1,000 records', 'Batch limit at least 1,001 records'), ['numeric_conflict']);
  assert.deepEqual(numeric('Uptime at least 99.95%', 'Uptime <= 99.9 percent'), ['numeric_conflict']);
  assert.deepEqual(numeric('Upload size maximum of 1 GB', 'Upload size minimum of 1001 MB'), ['numeric_conflict']);
});

test('avoids equating unrelated metrics, overlapping bounds, or uncertain ranges', () => {
  assert.deepEqual(numeric('Export latency at most 300 ms', 'Backup interval at least 1 hour'), []);
  assert.deepEqual(numeric('Latency at most 300 ms', 'Latency at most 200 ms'), []);
  assert.deepEqual(numeric('Latency around 300 ms', 'Latency exactly 200 ms'), []);
  assert.deepEqual(numeric('Latency from 200 to 300 ms', 'Latency exactly 100 ms'), []);
  assert.deepEqual(numeric('Export supports 2 formats', 'Export supports 3 formats'), []);
});

test('compares only real earlier dates for the same named milestone', () => {
  const prd = 'Timeline:\nStaged rollout due 2026-12-18.';
  for (const jira of [
    'Timeline:\nStaged rollout due 2026-12-18.',
    'Timeline:\nStaged rollout due 2026-12-20.',
    'Timeline:\nPublic launch due 2026-12-10.',
    'Timeline:\nStaged rollout due 2026-02-30.',
  ]) assert.equal(analyze({ prd, jira }).score, 0);
});

test('reports an explicit must versus must not acceptance requirement', () => {
  const input = {
    prd: '# Acceptance criteria\nGuests must not view billing settings.',
    jira: '# Acceptance criteria\nGuests must view billing settings.',
  };
  const result = analyze(input);
  assert.deepEqual(result.findings.map(finding => finding.type), ['opposite_requirement']);
  verifySpans(input, result);
});

test('flags ambiguous wording on either side and caps the score without dropping evidence', () => {
  const jira = Array.from({ length: 12 }, (_, index) => `Behavior ${index} must be user-friendly.`).join('\n');
  const result = analyze({ prd: 'Scope:\nSearch must respond quickly.', jira });
  assert.equal(result.findings.length, 13);
  assert.equal(result.score, 100);
  assert.equal(result.level, 'High');
  assert.equal(result.findings.at(-1).prd.quote, 'Search must respond quickly.');
});

test('rejects invalid and oversized documents', () => {
  assert.throws(() => analyze({ prd: null, jira: '' }), TypeError);
  assert.throws(() => analyze({ prd: 'x'.repeat(40_001), jira: '' }), RangeError);
  assert.throws(() => analyze({ prd: 'line\n'.repeat(401), jira: '' }), RangeError);
});

test('escapes Markdown table separators and markup while retaining raw quotes', () => {
  const input = { prd: 'Scope:\n- Build portal.', jira: '- Add export | <literal> & preview.' };
  const output = createArtifacts(analyze(input));
  assert.match(output.confluenceTable, /export &#124; &lt;literal&gt; &amp; preview/);
  assert.match(output.jiraComment, /export \| <literal> & preview/);
});
