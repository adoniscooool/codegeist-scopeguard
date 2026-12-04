import { labels } from './rules.js';

function describe(span) {
  if (span.role === 'empty_document') return 'Empty document [0, 0)';
  const role = { quote: '', scope_context: 'Scope context ', absence_context: 'Absence context ' }[span.role];
  return `${role}[${span.start}, ${span.end}) “${span.quote}”`;
}

const cell = value => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('|', '&#124;').replace(/[\r\n]+/g, ' ');

export function createArtifacts(result, issueKey = 'Jira issue') {
  const summary = `ScopeGuard review for ${issueKey} · ${result.level} risk (${result.score}/100)`;
  const rows = result.findings.map(finding => [
    labels[finding.type], String(finding.weight), describe(finding.prd), describe(finding.jira), finding.message,
  ]);
  const jiraComment = [summary, ...(rows.length ? rows.flatMap(([type, weight, prd, jira, message]) => [
    '', `${type} (+${weight})`, message, `PRD: ${prd}`, `Jira: ${jira}`,
  ]) : ['', 'No supported drift patterns were detected.']),
  ...(rows.length ? ['', 'Please confirm which changes are approved and update the PRD or issue criteria.'] : [])].join('\n');
  const headers = ['Finding', 'Risk points', 'PRD evidence', 'Jira evidence', 'Review note'];
  const tableRows = rows.length ? rows : [['No supported drift patterns detected', '0', '', '', '']];
  const confluenceTable = [summary, '', `| ${headers.join(' | ')} |`, '| --- | --- | --- | --- | --- |',
    ...tableRows.map(row => `| ${row.map(cell).join(' | ')} |`)].join('\n');
  return { jiraComment, confluenceTable, headers, tableRows };
}

const escapeHtml = value => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));

export function createAuditReport(result, key) {
  const title = `Executive Scope Audit · ${key}`;
  const coverage = result.coverage ?? [];
  const summary = [
    `Risk: ${result.level} (${result.score}/100) · ${result.findings.length} findings`,
    ...(result.coverage ? [`Audited Jira children: ${result.issueKeys.join(', ')}`,
      `PRD requirements mapped: ${coverage.filter(row => row.issueKeys.length).length}/${coverage.length}`] : []),
  ];
  const entries = result.findings.map(finding => ({
    label: labels[finding.type],
    body: finding.message,
    citations: (finding.sources ?? [
      { ...finding.prd, document: 'prd' }, { ...finding.jira, document: key },
    ]).map(span => `${span.document === 'prd' ? 'Confluence PRD' : span.document}: ${describe(span)}`),
  }));
  const trace = coverage.map(row => `${describe(row.requirement)} → ${row.issueKeys.join(', ') || 'No matching child'}`);
  const disposition = entries.length ? 'Confirm ownership and approval before implementation.' : 'No supported drift patterns were detected.';
  const note = 'Rule-based findings for human review. Offsets refer to the normalized source text shown in ScopeGuard.';
  const jiraComment = [title, ...summary, '', disposition,
    ...entries.flatMap(row => ['', row.label, row.body, ...row.citations]),
    ...(trace.length ? ['', 'Requirement traceability', ...trace] : []), '', note].join('\n');
  const markdown = [`# ${title}`, '', ...summary.map(line => `- ${line}`), '', disposition,
    ...entries.flatMap(row => ['', `## ${row.label}`, '', row.body, ...row.citations.map(line => `- ${escapeHtml(line)}`)]),
    ...(trace.length ? ['', '## Requirement traceability', '', ...trace.map(line => `- ${escapeHtml(line)}`)] : []), '', note].join('\n');
  const list = lines => `<ul>${lines.map(line => `<li>${escapeHtml(line)}</li>`).join('')}</ul>`;
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>body{font:16px/1.55 system-ui;max-width:850px;margin:3rem auto;padding:0 1.25rem;color:#142643}article{border-top:1px solid #cad4e0}li{overflow-wrap:anywhere}</style>
<h1>${escapeHtml(title)}</h1>${list(summary)}<p>${disposition}</p>
${entries.map(row => `<article><h2>${escapeHtml(row.label)}</h2><p>${escapeHtml(row.body)}</p>${list(row.citations)}</article>`).join('')}
${trace.length ? `<h2>Requirement traceability</h2>${list(trace)}` : ''}<p>${note}</p></html>`;
  return { html, markdown, jiraComment };
}
