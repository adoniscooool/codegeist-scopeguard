const fixtures = [
  {
    key: 'BILL-180', title: 'Invoice export', team: 'Revenue Platform', domain: 'Enterprise SaaS',
    scope: 'Export invoices as CSV.',
    shared: 'CSV contains invoice ID, date, and amount.',
    limit: 'Invoice downloads must expire in exactly 24 hours.',
    conflict: 'Invoice downloads must expire in exactly 72 hours.',
    orphan: 'Record invoice downloads in the tenant audit log.',
    addition: 'Add scheduled email delivery.',
    exclusion: 'Scheduled email delivery.',
    titles: ['Build CSV export', 'Protect download links', 'Define link policy in gateway', 'Build export admin controls'],
  },
  {
    key: 'MOB-70', title: 'Mobile onboarding', team: 'Mobile Growth', domain: 'Consumer mobile',
    scope: 'Build the signup tour.',
    shared: 'Returning users skip the signup tour.',
    limit: 'The app must retain onboarding progress.',
    conflict: 'The app must not retain onboarding progress.',
    orphan: 'Support screen reader announcements for step transitions.',
    addition: 'Add biometric login during signup.',
    titles: ['Build welcome screens', 'Persist tour progress', 'Wire client session storage', 'Add rollout settings', 'QA returning user entry'],
  },
  {
    key: 'OPS-260', title: 'Audit retention', team: 'Trust & Compliance', domain: 'Enterprise SaaS',
    scope: 'Provide tenant audit event downloads.',
    shared: 'Administrators can download audit events.',
    limit: 'Audit retention must be at least 90 days.',
    conflict: 'Audit retention must be at most 30 days.',
    orphan: 'Notify administrators before retention settings change.',
    addition: 'Build a public audit event feed.',
    titles: ['Implement audit download', 'Define compliance retention policy', 'Configure archive lifecycle', 'Build audit admin controls', 'Validate tenant downloads', 'Validate lifecycle expiry'],
  },
  {
    key: 'PAY-90', title: 'Refund workflow', team: 'Payments Operations', domain: 'Fintech',
    scope: 'Allow operators to initiate card refunds.',
    shared: 'Mark refunded orders as closed.',
    limit: 'Refund retry limit must be exactly 3 attempts.',
    conflict: 'Refund retry limit must be exactly 5 attempts.',
    orphan: 'Notify the customer by email after refunds.',
    addition: 'Enable refunds to cryptocurrency wallets.',
    titles: ['Build card refund submission', 'Specify retry policy', 'Configure queue retry settings', 'Build settlement controls', 'Verify order closure'],
  },
  {
    key: 'SRCH-40', title: 'Catalog search', team: 'Commerce Discovery', domain: 'Enterprise SaaS',
    scope: 'Build catalog search.',
    shared: 'Keyboard users can select search results.',
    limit: 'Search latency must be at most 300 ms.',
    conflict: 'Search latency must be at least 1 second.',
    orphan: 'Provide translated zero-result messages.',
    addition: 'Add personalized product ranking.',
    exclusion: 'Personalized product ranking.',
    titles: ['Build searchable catalog', 'Set storefront latency budget', 'Configure search gateway', 'Add ranking controls'],
  },
];

export const epicScenarios = fixtures.map(fixture => {
  const { key, scope, shared, limit, conflict, orphan, addition, exclusion, titles } = fixture;
  const prefix = key.split('-')[0];
  const issueText = [
    `# Approved scope\n- ${scope}\n# Acceptance criteria\n- ${shared}`,
    `# Acceptance criteria\n- ${limit}`,
    `# Acceptance criteria\n- ${conflict}`,
    `# Requirements\n- ${addition}`,
    `# Acceptance criteria\n- ${shared}`,
    `# Acceptance criteria\n- ${limit}`,
  ];
  return {
    ...fixture, epicKey: key, prdTitle: `${fixture.title} · Approved PRD`,
    prd: `# Approved scope\n- ${scope}\n# Acceptance criteria\n- ${shared}\n- ${limit}\n- ${orphan}` +
      (exclusion ? `\n# Out of scope\n- ${exclusion}` : ''),
    issues: titles.map((title, index) => ({ key: `${prefix}-${Number(key.split('-')[1]) + index + 1}`, title, jira: issueText[index] })),
  };
});
