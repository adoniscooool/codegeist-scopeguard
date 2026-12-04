# ScopeGuard v2.0 build receipt

- **Epic Rollup Dashboard** reads one Confluence PRD and one to six visible direct Jira children through Forge. It reports cross-ticket contradictions, orphaned requirements, and potential unauthorized scope with source quotes and Jira keys.
- **Judge sandbox** ships as [one offline HTML file](dist/ScopeGuardDemo.html) with Single-Issue and Epic views, five scenarios, exact highlights, live editing, and HTML, Markdown, and Jira comment exports.
- **Devpost draft** includes the requested hosted and GitHub links, a Mermaid architecture diagram, and a timed 2:45 walkthrough. [Submission draft](DEVPOST_SUBMISSION.md)
- **Verification** ran `npm run build` and `npm test`. All **78 tests passed**, covering the analysis engine, full-size Epic inputs, ADF, mocked Forge API responses, and sandbox interactions and exports in a DOM test harness. The GitHub URL returned HTTP 200.
- **Release status** · The hosted sandbox URL failed TLS hostname verification from this environment. The local HTML is ready. Production Forge deployment and tenant smoke testing remain unverified.
