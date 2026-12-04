import { labels } from '../engine/index.js';

const byId = id => document.getElementById(id);

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const sourceRole = {
  quote: 'Evidence',
  scope_context: 'Related scope context',
  absence_context: 'Context for missing criterion',
  empty_document: 'Source is empty',
};

function evidenceBlock(name, span) {
  const block = el('div', undefined, 'evidence');
  block.append(el('div', `${name} · ${sourceRole[span.role]} · [${span.start}, ${span.end})`, 'meta'));
  if (span.quote) block.append(el('blockquote', span.quote));
  return block;
}

function htmlTable(artifacts) {
  const table = el('table');
  const head = el('thead');
  const header = el('tr');
  header.append(...artifacts.headers.map(name => el('th', name)));
  head.append(header);
  const body = el('tbody');
  for (const values of artifacts.tableRows) {
    const row = el('tr');
    row.append(...values.map(value => el('td', value)));
    body.append(row);
  }
  table.append(head, body);
  return table.outerHTML;
}

async function copyArtifact(text, html) {
  try {
    if (html && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([text], { type: 'text/plain' }),
        'text/html': new Blob([html], { type: 'text/html' }),
      })]);
    } else {
      await navigator.clipboard.writeText(text);
    }
    return true;
  } catch {
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    }
  }
}

export function mount({ compare, loadIssue, context, openLink, scenarios = [] }) {
  const prd = byId('prd');
  const jira = byId('jira');
  const key = byId('issue-key');
  const run = byId('analyze');
  const results = byId('results');
  const status = byId('status');
  const scenarioList = byId('scenarios');
  const editorInputs = [prd, jira, key];
  let revision = 0;

  function invalidate(message = '') {
    revision++;
    results.hidden = true;
    status.textContent = message;
  }

  for (const input of editorInputs) input.addEventListener('input', () => {
    invalidate('Sources changed. Run analysis to refresh the results.');
    for (const button of scenarioList.children) button.setAttribute('aria-pressed', 'false');
  });

  function render({ result, artifacts }) {
    byId('score').textContent = `${result.score}/100`;
    byId('level').textContent = `${result.level} risk`;
    byId('level').dataset.level = result.level.toLowerCase();
    const findings = byId('findings');
    findings.replaceChildren();
    if (!result.findings.length) findings.append(el('p', 'No supported drift patterns were detected.'));
    for (const finding of result.findings) {
      const card = el('article', undefined, 'finding');
      const heading = el('h3', labels[finding.type]);
      heading.append(el('span', `+${finding.weight}`, 'points'));
      card.append(heading, el('p', finding.message), evidenceBlock('Confluence PRD', finding.prd),
        evidenceBlock('Jira issue', finding.jira));
      findings.append(card);
    }
    for (const [id, value, html] of [
      ['comment', artifacts.jiraComment],
      ['table', artifacts.confluenceTable, htmlTable(artifacts)],
    ]) {
      const field = byId(id);
      field.value = value;
      byId(`copy-${id}`).onclick = async () => {
        field.focus();
        field.select();
        const copied = await copyArtifact(value, html);
        byId('copy-status').textContent = copied ? 'Copied to clipboard.' : 'Text selected. Press Ctrl+C or Command+C to copy.';
      };
    }
    byId('copy-status').textContent = '';
    results.hidden = false;
  }

  async function review() {
    invalidate();
    if (!prd.value.trim() || !jira.value.trim()) {
      status.textContent = 'Enter both the PRD and Jira text to compare.';
      return;
    }
    const requested = revision;
    status.textContent = 'Comparing documents…';
    try {
      const data = await compare({ prd: prd.value, jira: jira.value, issueKey: key.value.trim().toUpperCase() });
      if (requested !== revision) return;
      if (data.error) throw new Error(data.error);
      render(data);
      status.textContent = `Analysis complete. ${data.result.findings.length} finding(s).`;
    } catch (error) {
      if (requested === revision) status.textContent = error.message || 'The comparison could not be completed.';
    }
  }

  run.addEventListener('click', review);
  for (const scenario of scenarios) {
    const button = el('button', scenario.title);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.append(el('small', `${scenario.key} · ${scenario.focus}`));
    button.addEventListener('click', () => {
      for (const item of scenarioList.children) item.setAttribute('aria-pressed', String(item === button));
      key.value = scenario.key;
      prd.value = scenario.prd;
      jira.value = scenario.jira;
      review();
    });
    scenarioList.append(button);
  }
  byId('examples').hidden = scenarios.length === 0;

  if (!loadIssue) return;
  const load = byId('load-issue');
  const source = byId('source');
  const links = byId('links');
  byId('forge-tools').hidden = false;
  if (context?.issueKey) {
    key.value = context.issueKey;
    key.readOnly = true;
  }
  if (context?.pageId) {
    source.textContent = `Confluence page ${context.pageId}. Paste its PRD text with section headings on separate lines, then load the paired Jira issue.`;
  }
  load.addEventListener('click', async () => {
    load.disabled = true;
    const requestedKey = key.value;
    const originalText = jira.value;
    links.replaceChildren();
    status.textContent = 'Reading Jira issue…';
    try {
      const issue = await loadIssue({ issueKey: requestedKey, acceptanceField: byId('acceptance-field').value.trim() });
      if (issue.error) throw new Error(issue.error);
      if (requestedKey !== key.value || originalText !== jira.value) {
        status.textContent = 'Issue input changed while loading. Load again to use the current key.';
        return;
      }
      key.value = issue.issueKey;
      jira.value = issue.jira;
      invalidate(issue.jira ? 'Jira issue loaded.' : 'This issue has no description or acceptance criteria text.');
      if (issue.linkLookupUnavailable) links.append(el('p', 'Jira remote links were unavailable.'));
      for (const url of issue.prdLinks) {
        const link = el('button', url, 'link');
        link.type = 'button';
        link.addEventListener('click', async () => {
          try { await openLink(url); } catch { status.textContent = 'The linked page could not be opened.'; }
        });
        links.append(link);
      }
    } catch (error) {
      status.textContent = error.message || 'The Jira issue could not be loaded.';
    } finally {
      load.disabled = false;
    }
  });
  if (context?.issueKey) load.click();
}
