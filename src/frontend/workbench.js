import { analyze, analyzeEpic, labels } from '../engine/index.js';
import { createAuditReport } from '../engine/artifacts.js';

const wb = id => document.getElementById(`wb-${id}`);
const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
};

function highlight(target, source, spans) {
  target.replaceChildren();
  let cursor = 0;
  for (const span of spans.filter(row => row.quote).sort((a, b) => a.start - b.start)) {
    if (span.start < cursor) continue;
    target.append(document.createTextNode(source.slice(cursor, span.start)),
      node('mark', source.slice(span.start, span.end), span.role === 'quote' ? '' : 'wb-context-mark'));
    cursor = span.end;
  }
  target.append(document.createTextNode(source.slice(cursor)));
  const mark = target.querySelector('mark');
  if (mark) target.scrollTop = Math.max(0, mark.offsetTop - 24);
  else target.scrollTop = 0;
}

function findingId(finding) {
  return JSON.stringify([finding.type, ...finding.sources.map(span => [span.document, span.quote, span.start])]);
}

export function mountWorkbench({ scenarios = [], loadEpic, issueKey, pageId } = {}) {
  let data, result, report, selection, activeScenario;
  let mode = 'epic';
  let current = 0;
  let loading = false;
  const editor = wb('editor');
  const picker = wb('issue');
  const dashboard = wb('audit');
  const exportButtons = [...wb('export-title').closest('section').querySelectorAll('[data-export]')];

  function refreshSources() {
    const issue = data.issues[current];
    const focused = selection?.sources ?? [];
    picker.querySelectorAll('option').forEach((option, index) => { option.selected = index === current; });
    if (editor.value !== issue.jira) editor.value = issue.jira;
    wb('repair').hidden = !data.conflict || !issue.jira.includes(data.conflict);
    wb('prd-heading').textContent = data.prdTitle ?? 'Approved PRD';
    wb('jira-heading').textContent = issue.title;
    highlight(wb('prd'), data.prd, focused.filter(span => span.document === 'prd'));
    highlight(wb('jira'), issue.jira, focused.filter(span => span.document === issue.key));
  }

  function selectFinding(finding, chooseTicket) {
    selection = finding;
    const evidence = wb('evidence');
    evidence.replaceChildren();
    for (const button of wb('findings').querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(Boolean(finding) && button.dataset.finding === findingId(finding)));
    }
    if (finding) {
      const index = data.issues.findIndex(issue => issue.key === finding.issueKeys[0]);
      if (chooseTicket && index >= 0) current = index;
      evidence.append(node('h3', labels[finding.type]), node('p', finding.message));
      for (const span of finding.sources) {
        const isPrd = span.document === 'prd';
        const citation = node('div', undefined, 'wb-citation');
        const title = isPrd ? 'Confluence PRD' : `Jira · ${span.document}`;
        const role = { quote: 'Evidence', scope_context: 'Scope context', absence_context: 'Absence context', empty_document: 'Empty source' }[span.role];
        const label = node(isPrd ? 'span' : 'button', title, 'wb-citation-label');
        if (!isPrd) {
          label.type = 'button';
          label.addEventListener('click', () => {
            current = data.issues.findIndex(issue => issue.key === span.document);
            refreshSources();
          });
        }
        citation.append(label, node('small', `${role} · [${span.start}, ${span.end})`));
        if (span.quote) {
          const quote = node('blockquote');
          quote.append(node('mark', span.quote, span.role === 'quote' ? '' : 'wb-context-mark'));
          citation.append(quote);
        }
        evidence.append(citation);
      }
    } else {
      evidence.append(node('p', 'No supported drift patterns were detected.'));
    }
    refreshSources();
  }

  function metric(container, value, title, tone) {
    const item = node('div', undefined, 'wb-stat');
    if (tone) item.dataset.tone = tone;
    item.append(node('strong', String(value)), node('span', title));
    container.append(item);
  }

  function render({ chooseTicket = false, resetFinding = false } = {}) {
    const issue = data.issues[current];
    const epic = mode === 'epic';
    try {
      if (epic) result = analyzeEpic(data);
      else {
        const single = analyze({ prd: data.prd, jira: issue.jira });
        result = {
          ...single,
          findings: single.findings.map(finding => ({
            ...finding, issueKeys: [issue.key],
            sources: [{ ...finding.prd, document: 'prd' }, { ...finding.jira, document: issue.key }],
          })),
        };
      }
    } catch (error) {
      wb('status').textContent = error.message;
      wb('findings').replaceChildren();
      wb('evidence').replaceChildren();
      wb('metrics').replaceChildren();
      wb('trace').replaceChildren();
      wb('find-count').textContent = 'Audit unavailable';
      wb('coverage').hidden = true;
      report = undefined;
      exportButtons.forEach(button => { button.disabled = true; });
      return;
    }
    const risk = result.level === 'Clear' ? 'Clear' : `${result.level} risk`;
    wb('title').textContent = data.title ?? `${data.epicKey} scope audit`;
    wb('context').textContent = [epic ? data.epicKey : issue.key, data.team, data.domain].filter(Boolean).join(' / ');
    wb('summary').textContent = epic
      ? `1 approved PRD · ${data.issues.length} Jira child issues${loadEpic ? ' visible to you' : ''}`
      : '1 approved PRD · 1 Jira child issue';
    const metrics = wb('metrics');
    metrics.replaceChildren();
    metric(metrics, result.score, risk, result.level.toLowerCase());
    const counts = {};
    for (const finding of result.findings) counts[finding.type] = (counts[finding.type] ?? 0) + 1;
    if (epic) {
      metric(metrics, counts.cross_ticket_conflict ?? 0, 'Cross-ticket conflicts');
      metric(metrics, counts.orphaned_requirement ?? 0, 'Orphaned requirements');
      metric(metrics, counts.unauthorized_scope ?? 0, 'Potential additions');
    } else metric(metrics, result.findings.length, 'Findings');
    const findings = [...result.findings].sort((a, b) => b.weight - a.weight);
    const selected = !resetFinding && selection && findings.find(finding => findingId(finding) === findingId(selection));
    wb('find-count').textContent = `${findings.length} ${findings.length === 1 ? 'finding' : 'findings'}`;
    wb('findings').replaceChildren();
    for (const finding of findings) {
      const button = node('button', undefined, 'wb-finding');
      button.type = 'button';
      button.dataset.finding = findingId(finding);
      button.append(node('strong', labels[finding.type]),
        node('small', finding.issueKeys.join(' ↔ ') || 'Confluence only'),
        node('span', `+${finding.weight}`, 'wb-points'));
      button.addEventListener('click', () => selectFinding(finding, true));
      wb('findings').append(button);
    }
    selectFinding(selected || findings[0], chooseTicket);
    const coverage = result.coverage ?? [];
    wb('coverage').hidden = !epic;
    wb('coverage-title').textContent = `Requirement coverage · ${coverage.filter(row => row.issueKeys.length).length}/${coverage.length} mapped`;
    wb('trace').replaceChildren(...coverage.map(row => {
      const item = node('li');
      item.append(node('strong', row.requirement.quote),
        node('span', row.issueKeys.join(', ') || 'No matching child', row.issueKeys.length ? '' : 'wb-unmapped'));
      return item;
    }));
    report = createAuditReport(result, epic ? data.epicKey : issue.key);
    wb('comment').hidden = true;
    wb('export-status').textContent = '';
    exportButtons.forEach(button => { button.disabled = false; });
    dashboard.hidden = false;
    wb('status').textContent = 'Audit up to date';
  }

  function setData(next) {
    data = { ...next, issues: next.issues.map(issue => ({ ...issue })) };
    current = 0;
    selection = undefined;
    editor.closest('details').open = false;
    wb('coverage').open = false;
    picker.replaceChildren(...data.issues.map((issue, index) => {
      const option = node('option', `${issue.key} · ${issue.title}`);
      option.value = String(index);
      return option;
    }));
    render({ chooseTicket: true });
  }

  function setMode(next) {
    mode = next;
    for (const view of ['epic', 'single']) wb(view).setAttribute('aria-pressed', String(view === mode));
    if (data) render({ resetFinding: true });
  }

  for (const view of ['epic', 'single']) wb(view).addEventListener('click', () => setMode(view));
  picker.addEventListener('change', () => {
    current = Number(picker.value);
    if (mode === 'single') render({ resetFinding: true });
    else refreshSources();
  });
  editor.addEventListener('input', () => {
    data.issues[current].jira = editor.value;
    render();
  });
  wb('repair').addEventListener('click', () => {
    data.issues[current].jira = editor.value.replace(data.conflict, data.limit);
    render();
  });
  wb('reset').addEventListener('click', () => setData(activeScenario));

  for (const scenario of scenarios) {
    const button = node('button', scenario.title);
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => {
      activeScenario = scenario;
      for (const item of wb('scenarios').children) item.setAttribute('aria-pressed', String(item === button));
      setData(scenario);
    });
    wb('scenarios').append(button);
  }
  if (scenarios.length) {
    wb('reset').hidden = false;
    wb('scenarios').hidden = false;
    wb('scenarios').firstElementChild.click();
  }
  if (loadEpic) {
    wb('modes').hidden = true;
    wb('load').hidden = false;
    if (issueKey) { wb('key').value = issueKey; wb('key').readOnly = true; }
    if (pageId) { wb('page').value = pageId; wb('page').readOnly = true; }
    wb('load').addEventListener('submit', async event => {
      event.preventDefault();
      if (loading) return;
      loading = true;
      dashboard.hidden = true;
      wb('status').textContent = 'Reading Jira and Confluence…';
      try {
        const next = await loadEpic({
          epicKey: wb('key').value, pageId: wb('page').value, acceptanceField: wb('field').value.trim(),
        });
        if (next.error) throw new Error(next.error);
        setData(next);
      } catch (error) {
        wb('status').textContent = error.message || 'The Epic could not be loaded.';
      } finally {
        loading = false;
      }
    });
  }

  for (const button of exportButtons) button.addEventListener('click', async () => {
    if (!report) return;
    const format = button.dataset.export;
    const content = report[format];
    const key = mode === 'epic' ? data.epicKey : data.issues[current].key;
    const status = wb('export-status');
    if (format === 'jiraComment') {
      try {
        await navigator.clipboard.writeText(content);
        status.textContent = 'Jira comment copied.';
      } catch {
        const field = wb('comment');
        field.value = content;
        field.hidden = false;
        field.focus();
        field.select();
        status.textContent = 'Jira comment selected. Copy it to your clipboard.';
      }
      return;
    }
    const extension = format === 'html' ? 'html' : 'md';
    const url = URL.createObjectURL(new Blob([content], { type: format === 'html' ? 'text/html' : 'text/markdown' }));
    const link = node('a');
    link.href = url;
    link.download = `ScopeGuard-${key}.${extension}`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `${format === 'html' ? 'HTML' : 'Markdown'} report prepared.`;
  });
}
