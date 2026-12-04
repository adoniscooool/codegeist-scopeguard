import { asUser, route } from '@forge/api';
import { makeResolver } from '@forge/resolver';
import { analyze, createArtifacts, issueKeyPattern } from '../engine/index.js';
import { confluenceLinks, issueDocument } from './issue.js';

import { compareEpic, createLoadEpic } from './epic.js';
const fieldPattern = /^customfield_\d{1,12}$/;

async function loadIssue({ payload, context }) {
  const requestedKey = context.extension?.issue?.key ?? payload?.issueKey;
  const issueKey = typeof requestedKey === 'string' ? requestedKey.trim().toUpperCase() : '';
  const acceptanceField = payload?.acceptanceField || '';
  if (!issueKeyPattern.test(issueKey)) return { error: 'Enter a Jira issue key, for example BILL-184.' };
  if (typeof acceptanceField !== 'string' || (acceptanceField && !fieldPattern.test(acceptanceField))) return { error: 'Use a field ID such as customfield_10200.' };
  const fields = ['description', ...(acceptanceField ? [acceptanceField] : [])].join(',');
  const user = asUser();
  const headers = { Accept: 'application/json' };
  const response = await user.requestJira(route`/rest/api/3/issue/${issueKey}?fields=${fields}`, { headers });
  if (!response.ok) return { error: `Jira returned HTTP ${response.status}. Check your issue key and access, or paste the issue text.` };
  const issue = await response.json();
  if (acceptanceField && !Object.hasOwn(issue.fields, acceptanceField)) {
    return { error: 'Jira did not return that acceptance criteria field. Check the field ID and your access.' };
  }
  const jira = issueDocument(issue.fields, acceptanceField);
  let links = [];
  let linkLookupUnavailable = false;
  try {
    const remote = await user.requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, { headers });
    if (remote.ok) links = await remote.json();
    else linkLookupUnavailable = true;
  } catch {
    linkLookupUnavailable = true;
  }
  return {
    issueKey: issue.key, jira, linkLookupUnavailable,
    prdLinks: confluenceLinks(links, issue.fields.description, context.siteUrl ?? context.extension?.location),
  };
}

function compare({ payload, context }) {
  const { prd, jira } = payload ?? {};
  const requestedKey = context.extension?.issue?.key ?? payload?.issueKey ?? '';
  const issueKey = issueKeyPattern.test(requestedKey) ? requestedKey : 'Jira issue';
  try {
    const result = analyze({ prd, jira });
    return { result, artifacts: createArtifacts(result, issueKey) };
  } catch (error) {
    if (error instanceof TypeError || error instanceof RangeError) return { error: error.message };
    throw error;
  }
}

export const handler = makeResolver({ loadIssue, compare, compareEpic, loadEpic: createLoadEpic(asUser, route) });
