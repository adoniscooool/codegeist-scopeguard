import { invoke, router, view } from '@forge/bridge';
import { mount } from './app.js';
import { mountWorkbench } from './workbench.js';

async function start() {
  const { extension } = await view.getContext();
  mountWorkbench({
    issueKey: extension?.issue?.key, pageId: extension?.content?.id,
    loadEpic: payload => invoke('loadEpic', payload),
  });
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
