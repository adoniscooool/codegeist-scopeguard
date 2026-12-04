import assert from 'node:assert/strict';
import test from 'node:test';
import { handler } from '../src/index.js';
import { createLoadEpic } from '../src/resolvers/epic.js';
import { epicScenarios } from '../src/engine/epic-scenarios.js';

const response = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const route = (strings, ...values) => strings.reduce((url, part, index) => url + part + (values[index] ?? ''), '');
const payload = { epicKey: 'BILL-180', pageId: '12' };
const context = { siteUrl: 'https://tenant.atlassian.net' };
const child = { key: 'BILL-181', fields: { summary: 'CSV export', description: '- Export invoices as CSV.' } };
const currentPage = { title: 'Approved PRD', body: { atlas_doc_format: { value: JSON.stringify({
  type: 'doc', content: [{ type: 'heading', content: [{ type: 'text', text: 'Approved scope' }] },
    { type: 'paragraph', content: [{ type: 'text', text: '- Export invoices as CSV.' }] }],
}) } } };
const epic = response({ fields: { issuetype: { hierarchyLevel: 1 } } });
const search = response({ issues: [child], isLast: true });
function mock({ jiraEpic = epic, jiraSearch = search, confluence = response(currentPage), remote = response([]) } = {}) {
  const requests = [];
  const load = createLoadEpic(() => ({
    requestJira: async url => {
      requests.push(url);
      return url.includes('/search/jql') ? jiraSearch : url.endsWith('/remotelink') ? remote : jiraEpic;
    },
    requestConfluence: async url => { requests.push(url); return confluence; },
  }), route);
  return { load, requests };
}
const invoke = (functionKey, payload, extension = {}) =>
  handler({ call: { functionKey, payload }, context: { extension } });

test('Forge compareEpic validates payload and generates audited artifacts', async () => {
  const data = epicScenarios[0];
  const result = await invoke('compareEpic', data);
  assert.equal(result.result.issueKeys.length, 4);
  assert.match(result.report.html, /Executive Scope Audit/);
  assert.match((await invoke('compareEpic', { ...data, epicKey: {} })).error, /Epic key/);
  assert.match((await invoke('compareEpic', { ...data, issues: [] })).error, /one to 6/);
});

for (const [label, fields, error] of [
  ['injected JQL', { epicKey: 'BILL-180" OR project=ADMIN' }, /Epic key/],
  ['invalid Jira field', { acceptanceField: 'description' }, /field ID/],
  ['numeric Jira field', { acceptanceField: 42 }, /field ID/],
  ['non-numeric page', { pageId: '../../pages/99' }, /numeric Confluence/],
]) {
  test(`Forge rejects ${label} before opening any external requests`, async () => {
    const { load, requests } = mock();
    assert.match((await load({ payload: { ...payload, ...fields }, context })).error, error);
    assert.deepEqual(requests, []);
  });
}

test('Forge loads direct children and projects the selected Confluence page body', async () => {
  const { load, requests } = mock();
  const data = await load({ payload, context });
  assert.deepEqual(data.issues, [{ key: 'BILL-181', title: 'CSV export', jira: '- Export invoices as CSV.' }]);
  assert.equal(data.prd, '# Approved scope\n- Export invoices as CSV.');
  assert.ok(requests.some(url => url.includes('parent = "BILL-180"')));
  assert.ok(requests.some(url => url.endsWith('/12?body-format=atlas_doc_format')));
});

test('Forge binds the Jira issue key and Confluence page ID from module context', async () => {
  const { load, requests } = mock();
  const loaded = await load({ payload, context: { ...context, extension: { issue: { key: 'LIVE-10' }, content: { id: '88' } } } });
  assert.equal(loaded.epicKey, 'LIVE-10');
  assert.ok(requests.some(url => url.includes('/pages/88')));
});

test('Forge discovers one same-site PRD even when multiple links resolve to the same page ID', async () => {
  const remote = response([
    { object: { url: 'https://tenant.atlassian.net/wiki/spaces/BILL/pages/12/PRD' } },
    { object: { url: 'https://tenant.atlassian.net/wiki/pages/viewpage.action?pageId=12' } },
    { object: { url: 'https://other.atlassian.net/wiki/spaces/BILL/pages/13/Other' } },
  ]);
  const { load } = mock({ remote });
  const loaded = await load({ payload: { epicKey: payload.epicKey }, context });
  assert.equal(loaded.pageId, '12');
});

test('Forge asks for explicit approval page selection when linked pages are ambiguous', async () => {
  const remote = response([12, 13].map(id => ({ object: {
    url: `https://tenant.atlassian.net/wiki/spaces/BILL/pages/${id}/PRD`,
  } })));
  const { load, requests } = mock({ remote });
  assert.match((await load({ payload: { epicKey: payload.epicKey }, context })).error, /approved Confluence PRD/);
  assert.equal(requests.length, 2);
});

for (const [label, options, error] of [
  ['an inaccessible Epic', { jiraEpic: response({}, 403) }, /HTTP 403/],
  ['a regular Jira issue', { jiraEpic: response({ fields: { issuetype: { hierarchyLevel: 0 } } }) }, /Epic hierarchy/],
  ['a paginated response', { jiraSearch: response({ issues: [child], nextPageToken: 'next' }) }, /complete audit/],
  ['a seventh issue', { jiraSearch: response({ issues: Array(7).fill(child), isLast: true }) }, /at most 6/],
  ['an inaccessible PRD', { confluence: response({}, 404) }, /HTTP 404/],
  ['an empty visible Epic', { jiraSearch: response({ issues: [], isLast: true }) }, /one to 6/],
]) {
  test(`Forge surfaces ${label} without partial analysis`, async () => {
    const { load } = mock(options);
    assert.match((await load({ payload, context })).error, error);
  });
}

test('Forge requires the selected acceptance field on each visible ticket', async () => {
  const { load } = mock();
  assert.match((await load({ payload: { ...payload, acceptanceField: 'customfield_123' }, context })).error, /every child/);
});
