# ScopeGuard build report

**Verified locally on December 4, 2026** · Node.js v24.15.0

- `npm run build` succeeded. The build generated the Forge Custom UI resource and the standalone HTML simulator.
- `npm test` passed **23 of 23 tests (100%)** with zero failures or skips.
- Atlassian’s manifest validator accepted both Forge modules, the compatibility configuration, and the three requested scopes.
- Tests covered all five scenarios, score and engine parity, exact UTF-16 evidence offsets, missing-criterion context, numeric and deadline edge cases, Jira ADF conversion, resolver dispatch, and both clipboard drafts in the simulator’s DOM.

| Scenario | Expected and observed score |
| --- | ---: |
| BILL-184 · Invoice export | 25/100 |
| MOB-73 · Mobile onboarding | 25/100 |
| OPS-267 · Audit retention | 30/100 |
| PAY-92 · Refund workflow | 20/100 |
| SRCH-41 · Catalog search | 85/100 |

Open [the simulator](demo/index.html) and choose a scenario to run it immediately. Forge loads Jira in the current user’s context and uses pasted PRD text because the requested Confluence scope excludes page bodies. Jira and Confluence changes are copyable drafts for manual publication.

Registration, hosted installation and browser clipboard permissions remain unverified on a live Atlassian site. The manifest has a template app ID. The [submission draft](DEVPOST_SUBMISSION.md) contains the steps to verify both surfaces, create the production sharing link, and record the public demo.
