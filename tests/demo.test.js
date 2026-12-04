import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { parseHTML } from 'linkedom';
import { analyze, createArtifacts } from '../src/engine/index.js';
import { scenarios } from '../src/engine/scenarios.js';

test('standalone HTML runs every one-click scenario and copies both drafts', async () => {
  const html = await readFile(new URL('../demo/index.html', import.meta.url), 'utf8');
  const { document, Event } = parseHTML(html);
  assert.equal(document.querySelectorAll('script[src], link[rel=stylesheet]').length, 0);
  const copied = [];
  class ClipboardItem {
    constructor(data) { this.data = data; }
  }
  const clipboard = { writeText: async value => copied.push(value), write: async items => copied.push(items[0].data) };
  for (const field of document.querySelectorAll('textarea')) field.select = () => {};
  runInNewContext(document.querySelector('script').textContent, { document, navigator: { clipboard }, ClipboardItem, Blob });
  const buttons = [...document.querySelectorAll('#scenarios button')];
  assert.equal(buttons.length, 5);
  for (const [index, button] of buttons.entries()) {
    const scenario = scenarios[index];
    button.click();
    await Promise.resolve();
    const result = analyze(scenario);
    const drafts = createArtifacts(result, scenario.key);
    assert.equal(document.getElementById('score').textContent, `${result.score}/100`);
    assert.equal(document.querySelectorAll('article.finding').length, result.findings.length);
    assert.equal(document.getElementById('comment').value, drafts.jiraComment);
    assert.equal(document.getElementById('table').value, drafts.confluenceTable);
    assert.deepEqual([...document.querySelectorAll('blockquote')].map(node => node.textContent),
      result.findings.flatMap(finding => [finding.prd.quote, finding.jira.quote]));
  }
  document.getElementById('copy-comment').click();
  document.getElementById('copy-table').click();
  await Promise.resolve();
  assert.equal(copied[0], document.getElementById('comment').value);
  assert.equal(await copied[1]['text/plain'].text(), document.getElementById('table').value);
  assert.match(await copied[1]['text/html'].text(), /<table>.*<thead>/);
  const jira = document.getElementById('jira');
  jira.value = '';
  jira.dispatchEvent(new Event('input'));
  assert.equal(document.getElementById('results').hidden, true);
  document.getElementById('analyze').click();
  assert.match(document.getElementById('status').textContent, /Enter both/);
});
