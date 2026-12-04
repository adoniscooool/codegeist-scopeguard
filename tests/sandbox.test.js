import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { parseHTML } from 'linkedom';
import { epicScenarios } from '../src/engine/epic-scenarios.js';

const html = await readFile(new URL('../dist/ScopeGuardDemo.html', import.meta.url), 'utf8');

function open({ clipboard = true } = {}) {
  const { document, Event } = parseHTML(html);
  const downloads = [];
  const copied = [];
  const scripts = document.querySelectorAll('script');
  assert.equal(scripts.length, 1);
  assert.equal(document.querySelectorAll('script[src], link[href], img[src]').length, 0);
  runInNewContext(scripts[0].textContent, {
    document, Blob,
    navigator: clipboard ? { clipboard: { writeText: async value => copied.push(value) } } : {},
    URL: { createObjectURL: blob => { downloads.push(blob); return 'blob:audit'; }, revokeObjectURL() {} },
    setTimeout: callback => callback(),
  });
  const get = id => document.getElementById(`wb-${id}`);
  get('comment').select = () => { get('comment').dataset.selected = 'true'; };
  return { document, Event, get, downloads, copied };
}

for (const [index, scenario] of epicScenarios.entries()) {
  test(`offline sandbox supports both views and exact evidence for ${scenario.key}`, () => {
    const { get } = open();
    get('scenarios').children[index].click();
    assert.match(get('context').textContent, new RegExp(scenario.key));
    assert.equal(get('issue').querySelectorAll('option').length, scenario.issues.length);
    assert.equal(get('jira').querySelector('mark').textContent, `- ${scenario.limit}`);
    assert.deepEqual([...get('evidence').querySelectorAll('mark')].map(mark => mark.textContent),
      [`- ${scenario.limit}`, `- ${scenario.conflict}`]);
    get('evidence').querySelectorAll('button')[1].click();
    assert.equal(get('jira').querySelector('mark').textContent, `- ${scenario.conflict}`);
    get('single').click();
    assert.equal(get('single').getAttribute('aria-pressed'), 'true');
    assert.equal(get('coverage').hidden, true);
    assert.match(get('context').textContent, new RegExp(scenario.issues[2].key));
    get('epic').click();
    const orphan = [...get('findings').children].find(button => button.textContent.includes('Orphaned PRD requirement'));
    orphan.click();
    assert.equal(get('prd').querySelector('mark').textContent, `- ${scenario.orphan}`);
  });
}

test('live edits clear cross-ticket drift and reset restores the original fixture', () => {
  const { get, Event } = open();
  const scenario = epicScenarios[0];
  get('evidence').querySelectorAll('button')[1].click();
  const editor = get('editor');
  editor.value = editor.value.replace(scenario.conflict, scenario.limit);
  editor.dispatchEvent(new Event('input'));
  assert.doesNotMatch(get('findings').textContent, /Cross-ticket contradiction/);
  assert.match(get('findings').textContent, /Orphaned PRD requirement/);
  assert.equal(get('metrics').querySelector('strong').textContent, '45');
  get('reset').click();
  assert.match(get('findings').textContent, /Cross-ticket contradiction/);
});

test('edits can assign orphaned work and remove unauthorized scope from the same child', () => {
  const { get, Event } = open();
  const scenario = epicScenarios[0];
  [...get('findings').children].find(button => button.textContent.includes('Potential unauthorized scope')).click();
  const editor = get('editor');
  editor.value = editor.value.replace(scenario.addition, scenario.orphan);
  editor.dispatchEvent(new Event('input'));
  assert.doesNotMatch(get('findings').textContent, /Orphaned PRD requirement|Potential unauthorized scope/);
  assert.match(get('coverage-title').textContent, /4\/4 mapped/);
});

test('all three exports contain the current audit after a live repair', async () => {
  const { get, document, copied, downloads } = open();
  get('evidence').querySelectorAll('button')[1].click();
  get('repair').click();
  const buttons = document.querySelectorAll('[data-export]');
  for (const button of buttons) button.click();
  await Promise.resolve();
  assert.deepEqual(downloads.map(blob => blob.type), ['text/html', 'text/markdown']);
  const [htmlReport, markdown] = await Promise.all(downloads.map(blob => blob.text()));
  for (const content of [htmlReport, markdown, ...copied]) {
    assert.match(content, /Executive Scope Audit · BILL-180/);
    assert.match(content, /BILL-184/);
    assert.doesNotMatch(content, /72 hours|Cross-ticket contradiction/);
  }
  assert.equal(copied.length, 1);
});

test('offline clipboard fallback shows a selected Jira comment', async () => {
  const { get, document } = open({ clipboard: false });
  document.querySelector('[data-export="jiraComment"]').click();
  assert.equal(get('comment').hidden, false);
  assert.equal(get('comment').dataset.selected, 'true');
  assert.match(get('comment').value, /Cross-ticket contradiction/);
});
