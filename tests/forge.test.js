import assert from 'node:assert/strict';
import test from 'node:test';
import { validate } from '@forge/manifest';
import { handler } from '../src/index.js';
import { confluenceLinks, issueDocument, jiraText } from '../src/resolvers/issue.js';
import { analyze } from '../src/engine/index.js';
import { scenarios } from '../src/engine/scenarios.js';

const text = text => ({ type: 'text', text });
const block = (type, ...content) => ({ type, content });
const invoke = (functionKey, payload, extension = {}) =>
  handler({ call: { functionKey, payload }, context: { extension } });

test('Atlassian manifest validator accepts modules, compatibility, and exact permissions', async () => {
  const validation = await validate();
  assert.equal(validation.success, true, JSON.stringify(validation.errors));
  const manifest = validation.manifestObject.typedContent;
  assert.deepEqual(manifest.permissions.scopes, ['read:jira-work', 'read:confluence-content.summary', 'read:page:confluence', 'storage:app']);
  assert.equal(manifest.modules['jira:issuePanel'][0].resource, 'scopeguard-ui');
  assert.equal(manifest.modules['confluence:contentBylineItem'][0].resource, 'scopeguard-ui');
  assert.equal(manifest.app.compatibility.jira.required, true);
});

test('Forge handler invokes the same engine and prefers the Jira module issue key', async () => {
  const scenario = scenarios[4];
  const output = await invoke('compare', { ...scenario, issueKey: 'WRONG-9' }, { issue: { key: scenario.key } });
  assert.deepEqual(output.result, analyze(scenario));
  assert.match(output.artifacts.jiraComment, /SRCH-41/);
  assert.doesNotMatch(output.artifacts.jiraComment, /WRONG-9/);
});

test('Forge handler validates malformed inputs before external requests', async () => {
  assert.match((await invoke('loadIssue', { issueKey: '../../something' })).error, /Jira issue key/);
  assert.match((await invoke('loadIssue', { issueKey: 'BILL-1', acceptanceField: 'description' })).error, /field ID/);
  assert.match((await invoke('loadIssue', { issueKey: 42 })).error, /Jira issue key/);
  assert.match((await invoke('compare', { prd: {}, jira: 'text' })).error, /strings/);
});

test('ADF adapter preserves text and projects sections, lists, and hard breaks', () => {
  const description = block('doc',
    block('heading', text('Description')),
    block('paragraph', text('Export '), text('invoices.'), { type: 'hardBreak' }, text('Use UTC.')),
    block('heading', text('Acceptance criteria')),
    block('bulletList', block('listItem', block('paragraph', text('Include amount.')))));
  assert.equal(jiraText(description), '# Description\nExport invoices.\nUse UTC.\n# Acceptance criteria\n- Include amount.');
  assert.equal(issueDocument({ description: 'Export invoices', customfield_10200: 'Include totals.' }, 'customfield_10200'),
    'Export invoices\n\n# Acceptance criteria\nInclude totals.');
  assert.equal(issueDocument({ description: null }), '');
});

test('only discovers approved same-site page URL forms from remote links and ADF marks', () => {
  const page = 'https://demo.atlassian.net/wiki/spaces/PROJ/pages/123/PRD';
  const secondPage = 'https://demo.atlassian.net/wiki/pages/viewpage.action?pageId=456';
  const remote = [
    { object: { url: page } }, { object: { url: page } },
    { object: { url: 'https://evil.example/wiki/spaces/PROJ/pages/123/PRD' } },
    { object: { url: 'javascript:alert(1)' } },
  ];
  const description = block('doc', block('paragraph',
    { ...text('Requirements'), marks: [{ type: 'link', attrs: { href: secondPage } }] }));
  assert.deepEqual(confluenceLinks(remote, description, 'https://demo.atlassian.net'), [page, secondPage]);
});

test('ADF preserves cards, mention and emoji text, and table boundaries', () => {
  const paragraph = (...children) => block('paragraph', ...children);
  assert.equal(jiraText(block('doc',
    { type: 'blockCard', attrs: { url: 'https://example.test' } },
    paragraph({ type: 'mention', attrs: { text: '@Reviewer' } }, text(' '),
      { type: 'emoji', attrs: { text: '✅' } }),
    block('table', block('tableRow', block('tableCell', paragraph(text('A'))), block('tableCell', paragraph(text('B'))))))),
  'https://example.test\n@Reviewer ✅\nA | B');
});

test('ADF tolerates null and malformed optional nodes', () => {
  assert.equal(jiraText(block('doc', null, { type: 'text', text: [] }, { type: 'paragraph', content: {} })), '\n\n');
  assert.equal(issueDocument(undefined), '');
});

test('ADF projects nested lists and preserves code block hard breaks', () => {
  assert.equal(jiraText(block('doc',
    block('orderedList', block('listItem', block('paragraph', text('Main')),
      block('bulletList', block('listItem', block('paragraph', text('Nested')))))),
    block('codeBlock', text('first'), { type: 'hardBreak' }, text('second')))),
  '- Main\n- Nested\nfirst\nsecond');
});
