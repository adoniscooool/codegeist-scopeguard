export const scenarios = [
  {
    key: 'BILL-184', title: 'Invoice export', focus: 'Scope creep',
    prd: '# Approved scope\n- Export invoices as CSV.\n# Out of scope\n- Scheduled email delivery.\n# Acceptance criteria\n- CSV contains invoice ID, date, and amount.',
    jira: '# Description\n- Export invoices as CSV.\n- Add scheduled email delivery.\n# Acceptance criteria\n- CSV contains invoice ID, date, and amount.',
    expected: ['added_deliverable'], score: 25,
  },
  {
    key: 'MOB-73', title: 'Mobile onboarding', focus: 'Deadline moved',
    prd: '# Timeline\nMobile rollout due 2026-12-18.\n# Acceptance criteria\n- Returning users skip the signup tour.',
    jira: '# Description\nMobile rollout due 2026-12-11.\n# Acceptance criteria\n- Returning users skip the signup tour.',
    expected: ['tightened_deadline'], score: 25,
  },
  {
    key: 'OPS-267', title: 'Audit retention', focus: 'Numeric conflict',
    prd: '# Acceptance criteria\n- Audit retention must be at least 90 days.\n- Administrators can download audit events.',
    jira: '# Acceptance criteria\n- Audit retention must be at most 30 days.\n- Administrators can download audit events.',
    expected: ['numeric_conflict'], score: 30,
  },
  {
    key: 'PAY-92', title: 'Refund workflow', focus: 'Missing criterion',
    prd: '# Acceptance criteria\n- Mark refunded orders as closed.\n- Notify the customer by email after refunds.',
    jira: '# Description\nRefunds appear in order history.\n# Acceptance criteria\n- Mark refunded orders as closed.',
    expected: ['missing_criterion'], score: 20,
  },
  {
    key: 'SRCH-41', title: 'Catalog search', focus: 'Combined drift',
    prd: '# Approved scope\n- Build catalog search.\n# Out of scope\n- Personalized product ranking.\n# Acceptance criteria\n- Search latency must be at most 300 ms.\n- Keyboard users can select search results.',
    jira: '# Description\n- Build catalog search.\n- Add personalized product ranking.\n# Acceptance criteria\n- Search latency must be at least 1 second.\n- Search should feel fast enough.',
    expected: ['added_deliverable', 'numeric_conflict', 'ambiguous_wording', 'missing_criterion'], score: 85,
  },
];
