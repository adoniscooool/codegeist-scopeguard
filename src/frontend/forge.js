import { invoke, router, view } from '@forge/bridge';
import { mount } from './app.js';

async function start() {
  const { extension } = await view.getContext();
  mount({
    context: { issueKey: extension?.issue?.key, pageId: extension?.content?.id },
    loadIssue: payload => invoke('loadIssue', payload),
    compare: payload => invoke('compare', payload),
    openLink: path => router.open(path),
  });
}

start().catch(() => {
  document.getElementById('status').textContent = 'ScopeGuard could not connect to Atlassian. Reopen the panel to retry.';
});
