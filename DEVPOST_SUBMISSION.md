# ScopeGuard for Jira & Confluence

**Team** · AI CEO  
**Category** · Apps for Software Teams  
**Version** · 2.0

- [Judge sandbox](https://scopestudio.site/scopeguard/)
- [Public GitHub repository](https://github.com/adoniscooool/codegeist-scopeguard)
- [Offline judge sandbox](dist/ScopeGuardDemo.html)

## The problem

A product manager approves an invoice CSV export in Confluence. By sprint planning, one Jira ticket says download links expire in 24 hours, another says 72, nobody owns the audit-log requirement, and a fourth ticket adds scheduled email that the PRD explicitly excludes. Each ticket looks plausible on its own. ScopeGuard exposes the gaps while the team can still resolve them in planning.

## What ScopeGuard does

Open the **Single-Issue Panel** to check a ticket against its PRD. Open the **Epic Rollup Dashboard** to audit one approved PRD against up to six direct Jira children in one pass. The dashboard shows which tickets cover each requirement and surfaces three questions before implementation.

- **Do tickets disagree?** Compare incompatible numeric constraints and explicit opposing requirements across child issues. Both Jira keys and exact quotes stay attached to the finding.
- **What work has no owner?** Flag an orphan when no child in the audit has matching text. Inspect the requirement and the coverage map across the Epic.
- **What did Jira add?** Flag potentially unauthorized scope, including explicit exclusions and deliverables without a matching approved line. The evidence viewer distinguishes a quoted exclusion from related PRD context.

The offline sandbox runs five editable SaaS, fintech, and mobile cases without an Atlassian account. Choose an issue or finding to inspect the original wording, edit a ticket to watch the findings update, and export an Executive Scope Audit as HTML, Markdown, or a Jira comment.

## How it works

```mermaid
flowchart LR
    JUI["Jira issue panel"] --> UI["Forge Custom UI"]
    CUI["Confluence page byline"] --> UI
    UI -->|"Forge Bridge invoke"| R["Forge resolver · Node.js 22"]
    R -->|"asUser · parent JQL"| J["Jira Epic and direct children"]
    R -->|"asUser · REST v2 ADF"| C["Approved Confluence PRD"]
    J --> A["ADF to normalized text"]
    C --> A
    A --> UI
    UI --> E["Shared deterministic scope engine"]
    R --> E
    S["Standalone sandbox · five editable fixtures"] --> E
    E --> O["Findings · coverage · exact spans · audit exports"]
```

Forge reads Jira and Confluence using the current user’s permissions. From a Jira Epic, use the single linked same-site Confluence page or supply its page ID. From the Confluence byline, enter the Jira Epic key. Teams can optionally supply a Jira custom field ID for acceptance criteria. The sandbox embeds the same engine in one HTML file. [Jira enhanced JQL search](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issue-search/#api-rest-api-3-search-jql-get), [Confluence Get page by ID](https://developer.atlassian.com/cloud/confluence/rest/v2/api-group-page/#api-pages-id-get)

Scores cap at 100. The rules use textual overlap, supported units, explicit obligations, and ISO dates. Coverage is a traceability signal, so a ticket can map to a PRD requirement while implementing it incorrectly. Results reflect the children visible to the signed-in user. Analysis and edits are read-only with respect to Jira and Confluence. Report copying and downloading are initiated by the reviewer.

## 2:45 judge walkthrough

| Time | On screen | Narration |
| --- | --- | --- |
| 0:00–0:20 | Open **Invoice export** in the sandbox. Point to the Confluence PRD and the four Jira children. | “The Revenue Platform team approved CSV export. ScopeGuard checks whether four Jira tickets still implement that agreement before engineering picks up the work.” |
| 0:20–0:45 | Open the first **Cross-ticket contradiction**. Select the two Jira citations in turn. | “BILL-182 expires invoice downloads after 24 hours. BILL-183 says 72. Each citation opens the exact wording in its source ticket. Here, two teams would build incompatible policies.” |
| 0:45–1:10 | Open **Orphaned PRD requirement**, then **Potential unauthorized scope**. Expand requirement coverage. | “The PRD requires an audit event on download. None of the four tickets covers it. Scheduled email goes the other way. Jira asks for it, and the approved PRD explicitly excludes it.” |
| 1:10–1:35 | Choose **Single-Issue Panel** and select **BILL-183**. Open the numeric finding. | “Here’s the handoff to the engineer. The panel shows the PRD’s 24-hour limit beside the 72-hour ticket, with the original words highlighted.” |
| 1:35–2:05 | Return to **Epic Rollup Dashboard**, open **Edit ticket wording**, and change `72 hours` to `24 hours` in BILL-183. | “As soon as I correct the wording, the cross-ticket contradiction and PRD mismatch disappear. Risk drops from 100 to 45. The remaining two findings are the decisions our team still needs to make.” |
| 2:05–2:35 | Download **HTML**, point to **Markdown** and **Copy Jira Comment**, and open the HTML report. | “The export records the reviewed issues, unmatched requirement, and exact evidence. Product can keep the HTML audit. Engineering can paste the same evidence into a Jira comment.” |
| 2:35–2:45 | Click **Refund workflow**. | “The same workflow finds a retry-policy contradiction in Payments. Every scenario on this page is interactive.” |

## Test locally or in Forge

Open `dist/ScopeGuardDemo.html` directly in a browser. To regenerate it and run the tests:

```sh
npm ci
npm run build
npm test
```

For a tenant smoke test, register and deploy with an authenticated Forge CLI, install on a site with Jira and Confluence, and create an Epic with four to six children and a linked approved PRD. Open **ScopeGuard → Open Epic Rollup Dashboard** on the Epic, select **Load Epic**, and check the result against the linked source documents. Repeat from the approved PRD’s Confluence byline using the Epic key. [Forge deployment](https://developer.atlassian.com/platform/forge/cli-reference/deploy/)

**Release status** · The supplied hosted sandbox URL failed TLS hostname verification during this build. Use the local HTML to rehearse. Production Forge installation and the Devpost submission video still require live deployment and recording.
