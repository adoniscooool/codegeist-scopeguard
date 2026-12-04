const datePattern = /\b(\d{4}-\d{2}-\d{2})\b/;
const milestoneWords = /\b(?:due|deadline|ship|launch|release|rollout|deploy|delivery|deliver|by|before|no later than)\b/i;

function dateFor(line) {
  if (!['timeline', 'deadlines'].includes(line.section) && !milestoneWords.test(line.quote)) return null;
  const date = datePattern.exec(line.quote)?.[1];
  if (!date) return null;
  const stamp = Date.parse(date);
  return Number.isFinite(stamp) && new Date(stamp).toISOString().startsWith(date) ? date : null;
}

function milestone(line) {
  return line.quote.toLowerCase().replace(datePattern, '').replace(
    /\b(?:the|must|shall|should|will|due|deadline|date|on|by|before|no later than)\b/g, '',
  ).match(/[a-z]+/g)?.join(' ') ?? '';
}

export function compareDates(ticket, baseline) {
  const date = dateFor(ticket);
  if (!date) return null;
  const key = milestone(ticket);
  const candidates = baseline.filter(line => dateFor(line) && milestone(line) === key);
  return candidates.length === 1 && date < dateFor(candidates[0]) ? candidates[0] : null;
}

const units = {
  ms: ['time', 1], millisecond: ['time', 1], milliseconds: ['time', 1],
  second: ['time', 1000], seconds: ['time', 1000], s: ['time', 1000],
  minute: ['time', 60000], minutes: ['time', 60000],
  hour: ['time', 3600000], hours: ['time', 3600000],
  day: ['time', 86400000], days: ['time', 86400000],
  kb: ['size', 1000], mb: ['size', 1e6], gb: ['size', 1e9],
  '%': ['percent', 1], percent: ['percent', 1],
};
const operators = 'no more than|no less than|at most|at least|up to|less than|more than|greater than|maximum of|minimum of|maximum|minimum|under|over|exactly';
const constraintPattern = new RegExp(
  `(?:\\b(?:${operators})\\s+|(?:<=|>=|≤|≥|<|>|=)\\s*)?\\b(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)\\s*(${Object.keys(units).filter(unit => unit !== '%').sort((a, b) => b.length - a.length).join('|')}|%|[a-z]{2,})(?![\\w-])`,
  'gi',
);

export function constraint(line) {
  if (/\b(?:about|around|approximately|roughly|between|from)\b|\d\s*[-–]\s*\d|\d\s+to\s+\d/i.test(line.quote)) return null;
  const matches = [...line.quote.matchAll(constraintPattern)];
  if (matches.length !== 1) return null;
  const [raw, amount, unit] = matches[0];
  if (/[-−]$/.test(line.quote.slice(0, matches[0].index))) return null;
  const token = unit.toLowerCase();
  const [dimension, factor] = units[token] || [token.replace(/s$/, ''), 1];
  const value = Number(amount.replaceAll(',', '')) * factor;
  if (!Number.isFinite(value)) return null;
  const operator = raw.slice(0, raw.indexOf(amount)).trim().toLowerCase();
  const prefix = line.quote.slice(0, matches[0].index);
  const metric = (prefix + ' ' + line.quote.slice(matches[0].index + raw.length)).trim();
  if (!operator && !units[token] && !/[:=]\s*$/.test(prefix)) return null;
  if (/^(?:no more than|at most|up to|maximum(?: of)?|<=|≤)$/.test(operator)) return { dimension, metric, low: -Infinity, high: value };
  if (/^(?:less than|under|<)$/.test(operator)) return { dimension, metric, low: -Infinity, high: value, openHigh: true };
  if (/^(?:no less than|at least|minimum(?: of)?|>=|≥)$/.test(operator)) return { dimension, metric, low: value, high: Infinity };
  if (/^(?:more than|greater than|over|>)$/.test(operator)) return { dimension, metric, low: value, high: Infinity, openLow: true };
  return { dimension, metric, low: value, high: value };
}

function disjoint(a, b) {
  return a.high < b.low || b.high < a.low ||
    (a.high === b.low && (a.openHigh || b.openLow)) ||
    (b.high === a.low && (b.openHigh || a.openLow));
}

export function incompatibleConstraints(a, b, similarity) {
  return a && b && a.dimension === b.dimension && disjoint(a, b) && similarity(a.metric, b.metric) >= 0.72;
}

export function conflictingConstraint(ticket, baseline, similarity) {
  const current = constraint(ticket);
  if (!current) return null;
  const candidates = baseline.flatMap(line => {
    const approved = constraint(line);
    if (!approved || approved.dimension !== current.dimension) return [];
    const confidence = similarity(approved.metric, current.metric);
    return confidence >= 0.72 ? [{ approved, line, confidence }] : [];
  }).sort((a, b) => b.confidence - a.confidence);
  const best = candidates[0];
  if (!best || (candidates[1]?.confidence === best.confidence && candidates.some(candidate =>
    candidate.confidence === best.confidence && !disjoint(candidate.approved, current)))) return null;
  return disjoint(best.approved, current) ? best.line : null;
}
