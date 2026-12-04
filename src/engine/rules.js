export const weights = Object.freeze({
  cross_ticket_conflict: 35,
  orphaned_requirement: 20,
  unauthorized_scope: 25,
  added_deliverable: 25,
  tightened_deadline: 25,
  numeric_conflict: 30,
  opposite_requirement: 30,
  missing_criterion: 20,
  ambiguous_wording: 10,
});

export const labels = Object.freeze({
  cross_ticket_conflict: 'Cross-ticket contradiction',
  orphaned_requirement: 'Orphaned PRD requirement',
  unauthorized_scope: 'Potential unauthorized scope',
  added_deliverable: 'Potential unapproved deliverable',
  tightened_deadline: 'Tightened deadline',
  numeric_conflict: 'Conflicting numeric constraint',
  opposite_requirement: 'Opposite acceptance requirements',
  missing_criterion: 'Missing acceptance criterion',
  ambiguous_wording: 'Ambiguous wording',
});
