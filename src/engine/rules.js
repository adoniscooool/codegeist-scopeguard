export const weights = Object.freeze({
  added_deliverable: 25,
  tightened_deadline: 25,
  numeric_conflict: 30,
  opposite_requirement: 30,
  missing_criterion: 20,
  ambiguous_wording: 10,
});

export const labels = Object.freeze({
  added_deliverable: 'Potential unapproved deliverable',
  tightened_deadline: 'Tightened deadline',
  numeric_conflict: 'Conflicting numeric constraint',
  opposite_requirement: 'Opposite acceptance requirements',
  missing_criterion: 'Missing acceptance criterion',
  ambiguous_wording: 'Ambiguous wording',
});
