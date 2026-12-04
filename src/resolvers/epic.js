import { analyzeEpic, issueKeyPattern, maxEpicIssues } from '../engine/index.js';
import { createAuditReport } from '../engine/artifacts.js';
import { confluenceLinks, issueDocument, jiraText } from './issue.js';

const fieldPattern = /^customfield_\d{1,12}$/;
const pagePattern = /^[1-9]\d{0,19}$/;
const headers = { Accept: 'application/json' };

export function compareEpic({ payload }) {
  const { epicKey, prd, issues } = payload ?? {};
  if (typeof epicKey !== 'string' || !issueKeyPattern.test(epicKey)) return { error: 'Enter a valid Jira Epic key.' };
  try {
    const result = analyzeEpic({ prd, issues });
    return { result, report: createAuditReport(result, epicKey) };
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return { error: error.message };
    throw error;
  }
}

function linkedPageIds(links, description, siteUrl) {
  return [...new Set(confluenceLinks(links, description, siteUrl).map(value => {
    const url = new URL(value);
    return /\/pages\/(\d+)(?:\/|$)/.exec(url.pathname)?.[1] ?? url.searchParams.get('pageId');
  }).filter(id => pagePattern.test(id)))];
}

export function createLoadEpic(asUser, route) {
  return async function loadEpic({ payload, context }) {
    const requestedKey = context.extension?.issue?.key ?? payload?.epicKey;
    const epicKey = typeof requestedKey === 'string' ? requestedKey.trim().toUpperCase() : '';
    const acceptanceField = payload?.acceptanceField ?? '';
    let pageId = String(context.extension?.content?.id ?? payload?.pageId ?? '').trim();
    if (!issueKeyPattern.test(epicKey)) return { error: 'Enter a valid Jira Epic key.' };
    if (acceptanceField !== '' && (typeof acceptanceField !== 'string' || !fieldPattern.test(acceptanceField))) {
      return { error: 'Use a field ID such as customfield_10200.' };
    }
    if (pageId && !pagePattern.test(pageId)) return { error: 'Enter a numeric Confluence page ID.' };

    const user = asUser();
    try {
      const epicResponse = await user.requestJira(route`/rest/api/3/issue/${epicKey}?fields=description,issuetype`, { headers });
      if (!epicResponse.ok) return { error: `Could not read Epic ${epicKey} (HTTP ${epicResponse.status}).` };
      const epic = await epicResponse.json();
      if (epic.fields?.issuetype?.hierarchyLevel !== 1) return { error: `${epicKey} is outside Jira’s Epic hierarchy level.` };

      if (!pageId) {
        const remote = await user.requestJira(route`/rest/api/3/issue/${epicKey}/remotelink`, { headers });
        const ids = linkedPageIds(remote.ok ? await remote.json() : [], epic.fields?.description,
          context.siteUrl ?? context.extension?.location);
        if (ids.length !== 1) return { error: 'Enter the approved Confluence PRD page ID or link exactly one same-site page to the Epic.' };
        [pageId] = ids;
      }
      const jql = `parent = "${epicKey}" ORDER BY key ASC`;
      const fields = ['summary', 'description', acceptanceField].filter(Boolean).join(',');
      const [childrenResponse, pageResponse] = await Promise.all([
        user.requestJira(route`/rest/api/3/search/jql?jql=${jql}&fields=${fields}&maxResults=${maxEpicIssues + 1}`, { headers }),
        user.requestConfluence(route`/wiki/api/v2/pages/${pageId}?body-format=atlas_doc_format`, { headers }),
      ]);
      if (!childrenResponse.ok) return { error: `Could not read Jira child issues (HTTP ${childrenResponse.status}).` };
      if (!pageResponse.ok) return { error: `Could not read Confluence page ${pageId} (HTTP ${pageResponse.status}).` };
      const [children, page] = await Promise.all([childrenResponse.json(), pageResponse.json()]);
      if (!Array.isArray(children.issues) || children.nextPageToken || children.isLast === false || children.issues.length > maxEpicIssues) {
        return { error: `A complete audit requires a Jira search result with at most ${maxEpicIssues} visible child issues.` };
      }
      if (acceptanceField && children.issues.some(issue => !Object.hasOwn(issue.fields ?? {}, acceptanceField))) {
        return { error: 'Jira did not return the configured acceptance criteria field for every child.' };
      }
      const body = page.body?.atlas_doc_format?.value;
      const prd = jiraText(typeof body === 'string' ? JSON.parse(body) : body);
      const issues = children.issues.map(issue => ({
        key: issue.key, title: issue.fields?.summary ?? issue.key, jira: issueDocument(issue.fields ?? {}, acceptanceField),
      }));
      const audit = compareEpic({ payload: { epicKey, prd, issues } });
      if (audit.error) return audit;
      return { epicKey, pageId, prdTitle: page.title, prd, issues };
    } catch {
      return { error: 'Could not read the Jira Epic or Confluence PRD. Check access and try again.' };
    }
  };
}
