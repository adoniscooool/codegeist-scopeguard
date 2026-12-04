# ScopeGuard for Jira & Confluence

**Team** · AI CEO  
**Category** · Apps for Software Teams  
**Bonus prizes** · None selected  
**Submission deadline** · December 22, 2026 at noon PST, December 23 at 00:00 in Dubai. [Official Codegeist rules](https://codegeist2026.devpost.com/rules)

## Inspiration

The scope approved in a Confluence PRD can change as it becomes Jira work. A product manager can approve a CSV export, then discover during QA that the Jira issue also asks for scheduled email delivery. The same gap can hide an earlier launch date, a contradictory retention limit, or a test case that disappeared on the way to implementation. We built ScopeGuard to make those differences visible before a team commits to the work.

## What it does

ScopeGuard compares an approved Confluence PRD with the description and acceptance criteria of a Jira issue. Reviewers open the Jira issue panel or the Confluence byline, load the Jira text, paste the approved PRD, and analyze the pair.

Each finding carries a risk weight and displays the original line from each document with UTF-16 offsets. When a requirement is absent, ScopeGuard labels the Jira quote as context for the missing criterion. When a new deliverable matches an explicit PRD exclusion, the exclusion itself appears as evidence. Reviewers can copy a Jira scope-change comment or a Confluence change-log table and paste it into the appropriate editor.

| Rule | Points |
| --- | ---: |
| Potential unapproved deliverable | 25 |
| Earlier date for the same milestone | 25 |
| Incompatible numeric constraints | 30 |
| Explicit opposite acceptance requirements | 30 |
| Missing PRD acceptance criterion | 20 |
| Ambiguous wording | 10 |

The total sums finding weights and caps the result at 100. A score of 0 is Clear, 1–24 is Low, 25–59 is Medium, and 60–100 is High. Scores are reproducible review priorities. Reviewers decide which changes are approved.

## How we built it with Forge

The manifest declares a Jira issue panel, a Confluence content byline item, a shared Custom UI resource, and a resolver on Forge’s hosted Node.js runtime. Jira is the required app and Confluence is the optional companion. The resolver loads the Jira issue and its remote links as the current user, and the UI can open same-site Confluence page links found in Jira. ScopeGuard projects Jira’s Atlassian Document Format into reviewable plain text, including acceptance criteria in the description or an optional custom field. The Confluence summary scope requires reviewers to supply the page body by pasting it. [Forge app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/), [Confluence product scopes](https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-confluence/)

A dependency-free JavaScript engine compares sectioned text. It matches candidate lines by shared terms, normalizes supported numeric units, checks whether numeric bounds overlap, and compares valid ISO dates for matching milestones. Offsets refer to the exact editor text submitted for analysis, including the plain-text projection for Jira data. The offline simulator bundles this same engine and provides five editable fixture pairs.

The rules work best with English requirements, a heading on its own line, and one requirement per line. Numeric checks work on a single supported quantity per line and compare explicit bounds or equality. Deadline checks use YYYY-MM-DD dates for matching milestones. Human review remains part of the workflow when language or scope is open to interpretation.

## Architecture

```mermaid
flowchart LR
    C["Confluence PRD text"] -->|"Reviewer pastes approved text"| U["Shared Forge Custom UI"]
    JP["Jira issue panel"] --> U
    CP["Confluence content byline"] --> U
    U <-->|"Forge Bridge invoke"| R["Forge hosted resolver"]
    R <-->|"Current user GET"| J["Jira Cloud issue and remote links"]
    R --> E["Deterministic JavaScript engine"]
    S["Offline HTML simulator"] -->|"Same engine source bundled at build time"| E
    E --> O["Score, exact quotes, and change drafts"]
    O --> U
    O --> S
```

## Judge installation and testing

**Forge installation link** · [Insert production sharing link after registration and deployment]  
**Public YouTube demo** · [Insert public URL after recording]

1. Open the Forge installation link as an administrator of a site with Jira and Confluence. Install ScopeGuard in Jira first, then connect or install it in Confluence on the same site. Use an account that can view the Confluence test page and edit the Jira test issue so the Jira panel is visible.
2. Open [the standalone simulator](demo/index.html) and choose **Catalog search**. Copy the PRD and Jira source texts from the two editors. Create a Confluence page with the PRD sample. Create a Jira issue with the Jira sample in its description, and link the Confluence page in the description or as a Jira web link. Keep **Acceptance criteria** as its own heading or line. Keep the Jira key assigned by your project.
3. Open the Jira issue and select **Apps → ScopeGuard**. The issue text loads automatically. If you store acceptance criteria in a separate Jira text field, enter its `customfield_…` ID and select **Load Jira issue**. The sample needs no field configuration.
4. Paste the approved PRD text and select **Analyze drift**. With the sample unchanged, expect **85/100 High** and four findings. Inspect the evidence on both sides. Select **Copy Jira comment** and paste the draft into the Jira comment editor. Leave it as a draft or publish under your own account.
5. Open the Confluence page and select **ScopeGuard** in the byline. Enter the Jira issue key, load the issue, and paste the same PRD text. Analyze again and copy the change-log table into the Confluence editor. If Jira loading is unavailable from this surface, paste the issue text from the Jira panel. The table also has a plain-text Markdown representation if rich clipboard access is unavailable.
6. For a quick local walkthrough, open `demo/index.html` directly in a modern browser. Each of the five scenario buttons fills both documents and runs the analysis immediately. No web server or Atlassian account is needed for the simulator.

## 3-minute demo script

| Time | Show | Say |
| --- | --- | --- |
| 0:00–0:25 | Open the approved catalog search PRD and its linked Jira issue on a test site. | “The PRD excludes personalized ranking and sets a 300-millisecond response limit. The linked Jira issue is where the team will build and test the work. Let’s see whether it still reflects the agreement.” |
| 0:25–1:10 | Open ScopeGuard in Jira, paste the PRD, and analyze. Highlight the 85/100 score and both quote spans for the latency finding. | “The ticket asks for at least one second. The engine converts the units and checks the two bounds. Both quotes stay attached to the finding, so the reviewer can see exactly where the rules disagree.” |
| 1:10–1:45 | Show the ranking exclusion, “fast enough” wording, and missing keyboard criterion. | “Ranking is explicitly out of scope. ‘Fast enough’ leaves the pass condition open. Jira’s criteria are missing the keyboard interaction, so the app shows the PRD requirement and labels the Jira quote as context.” |
| 1:45–2:15 | Copy the comment into Jira’s editor. Open the Confluence byline and copy the change-log table. | “Both drafts include the score and paired evidence. A reviewer can carry the same facts back to the Jira discussion and the Confluence record.” |
| 2:15–2:45 | Open the offline simulator and click **Mobile onboarding**. Change the Jira date to match the PRD and rerun. | “The earlier rollout date scores 25. Once the dates agree, the score returns to zero. The simulator uses the same rules as the installed app.” |
| 2:45–3:00 | Return to the installed Jira finding. | “ScopeGuard gives engineers, PMs, and QA a shared evidence trail for resolving requirement changes before delivery.” |

## Privacy and security

ScopeGuard reads Jira through Forge `asUser()`, which applies the current user’s Jira permissions. The manifest declares `read:jira-work`, `read:confluence-content.summary`, and `storage:app`. The current implementation does not write to Forge storage, send document text to third parties, log document text, or modify Jira and Confluence records. The Forge invocation processes pasted or loaded text for the current comparison. The offline simulator processes text in the browser. Result text renders as text nodes, and clipboard generation starts with an explicit user action.

## Production release steps

With an authenticated Forge CLI, register the checkout once to replace the template app ID, then build, test, validate, and deploy.

```sh
npm ci
npm run build
npm test
forge register scopeguard
forge lint
forge deploy --environment production
forge install --environment production --product jira --site YOUR-SITE.atlassian.net
forge install --environment production --product confluence --site YOUR-SITE.atlassian.net
```

Smoke-test both modules with the judge walkthrough. Enable **Sharing** in the developer console and include Jira and Confluence in the distribution configuration. Replace the installation placeholder with the generated sharing link after verifying the link from the judge’s point of view. [Forge register](https://developer.atlassian.com/platform/forge/cli-reference/register/), [Forge distribution](https://developer.atlassian.com/platform/forge/distribute-your-apps/#start-sharing-your-app)

Record the English demo on the installed Forge app using the synthetic sample above. Publish the video publicly on YouTube, replace the video placeholder, and submit through Devpost under **Apps for Software Teams**. Final materials must use footage and assets the team has permission to include. The team’s authorized representative must confirm eligibility and submit before the deadline. [Official Codegeist rules](https://codegeist2026.devpost.com/rules)
