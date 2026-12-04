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
