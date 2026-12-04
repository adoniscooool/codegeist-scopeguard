import { analyze, createArtifacts } from '../engine/index.js';
import { scenarios } from '../engine/scenarios.js';
import { mount } from './app.js';

mount({
  scenarios,
  compare: ({ prd, jira, issueKey }) => {
    const result = analyze({ prd, jira });
    return { result, artifacts: createArtifacts(result, issueKey || 'Jira issue') };
  },
});
