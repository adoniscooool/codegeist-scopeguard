import { compareDates, conflictingConstraint } from './constraints.js';

import { weights } from './rules.js';

export { labels, weights } from './rules.js';

const sectionKind = /^(?:(?:jira|prd)\s+)?(acceptance criteria|definition of done|out of scope|non-goals|approved scope|in scope|scope|deliverables|requirements|constraints|timeline|deadlines|description)$/i;
const filler = new Set('a an the must should shall will to of at be by on for and or is are with within than no not exactly least most per under over less more maximum minimum before after as this that from in support add include implement deliver build provide enable create generate ship launch release deploy export at most maximum minimum greater exactly about around approximately roughly ensure require'.split(' '));

function keywords(value) {
  return new Set((value.toLowerCase().match(/[\p{L}]+/gu) || [])
    .filter(word => !filler.has(word) && !['ms', 'seconds', 'minutes', 'hours', 'days', 'mb', 'gb', 'kb', 'bps'].includes(word))
    .map(word => word.length > 4 ? word.replace(/s$/, '') : word));
}

function createSimilarity() {
  const cache = new Map();
  function lookup(value) {
    if (!cache.has(value)) cache.set(value, keywords(value));
    return cache.get(value);
  }
  return (left, right) => {
    const a = lookup(left);
    const b = lookup(right);
    let shared = 0;
    for (const word of a) if (b.has(word)) shared++;
    return shared ? 2 * shared / (a.size + b.size) : 0;
  };
}

function sourceLines(source) {
  let section = 'description';
  return Array.from(source.matchAll(/[^\r\n]+/g), match => {
    const quote = match[0].trim();
    const start = match.index + match[0].indexOf(quote);
    return { start, end: start + quote.length, quote };
  }).filter(line => line.quote).map(line => {
    const heading = /^(?:#{1,6}\s+)(.+)$/.exec(line.quote);
    const title = (heading?.[1] ?? line.quote).replace(/:\s*$/, '');
    const known = sectionKind.exec(title);
    if (known || heading) section = known?.[1].toLowerCase() ?? 'other';
    return { ...line, section, heading: Boolean(known || heading) };
  });
}

function evidence(line, role = 'quote') {
  return { start: line?.start ?? 0, end: line?.end ?? 0, quote: line?.quote ?? '', role: line ? role : 'empty_document' };
}

const criteria = line => ['acceptance criteria', 'definition of done'].includes(line.section);
const excluded = line => ['out of scope', 'non-goals'].includes(line.section);
const deliverable = /^(?:[-*•]\s+|\d+[.)]\s+)?(?:(?:the (?:app|system|service|team) (?:must|shall|will))\s+)?(?:add|include|implement|deliver|build|provide|enable|create|generate|support|ship|export|send|publish|allow)\b/i;
const vague = /\b(?:as soon as possible|as needed|where possible|when feasible|if practical|if possible|reasonable|user-friendly|fast enough|performant|quickly|seamless|TBD|ASAP)\b/i;

export function analyze({ prd, jira }) {
  if (typeof prd !== 'string' || typeof jira !== 'string') throw new TypeError('Both documents must be strings.');
  if (prd.length > 40_000 || jira.length > 40_000) throw new RangeError('Each document must be at most 40,000 characters.');
  const prdLines = sourceLines(prd);
  const jiraLines = sourceLines(jira);
  const baseline = prdLines.filter(line => !line.heading && !excluded(line));
  const exclusions = prdLines.filter(line => !line.heading && excluded(line));
  const ticket = jiraLines.filter(line => !line.heading && !excluded(line));
  if (prdLines.length > 400 || jiraLines.length > 400) throw new RangeError('Each document must have at most 400 nonblank lines.');
  const findings = [];
  const similarity = createSimilarity();

  function bestMatch(line, candidates) {
    let best = null;
    let bestScore = 0;
    for (const candidate of candidates) {
      const score = similarity(line.quote, candidate.quote);
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    return best;
  }

  function add(type, message, prdLine, jiraLine, prdRole, jiraRole) {
    findings.push({ type, message, weight: weights[type], prd: evidence(prdLine, prdRole), jira: evidence(jiraLine, jiraRole) });
  }

  for (const line of ticket) {
    const match = bestMatch(line, baseline);
    const sameTopic = match && similarity(match.quote, line.quote) >= 0.5;
    const exclusion = bestMatch(line, exclusions);
    const explicitlyExcluded = exclusion && similarity(exclusion.quote, line.quote) >= 0.66;
    if (deliverable.test(line.quote) && (explicitlyExcluded || (!sameTopic && baseline.length))) {
      add('added_deliverable', explicitlyExcluded
        ? 'Jira introduces work that the PRD lists out of scope.'
        : 'Jira introduces a deliverable with no matching PRD line.',
      explicitlyExcluded ? exclusion : match || prdLines.find(row => row.heading) || baseline[0], line,
      explicitlyExcluded ? 'quote' : 'scope_context');
    }
    const dateMatch = compareDates(line, baseline);
    if (dateMatch) {
      add('tightened_deadline', 'Jira requests an earlier date for the matched milestone.', dateMatch, line);
    }
    const conflict = conflictingConstraint(line, baseline, similarity);
    if (conflict) {
      add('numeric_conflict', 'The matched numeric constraints admit no common value.', conflict, line);
    }
    if (vague.test(line.quote) && !/^\s*(?:[-*•]\s+)?(?:https?:\/\/|Confluence PRD:)/i.test(line.quote)) {
      add('ambiguous_wording', 'The Jira wording leaves completion open to interpretation.',
        match || prdLines[0], line, sameTopic ? 'quote' : 'scope_context');
    }
  }

  for (const line of baseline.filter(row => vague.test(row.quote))) {
    const match = bestMatch(line, ticket);
    if (match && vague.test(match.quote) && similarity(match.quote, line.quote) >= 0.5) continue;
    add('ambiguous_wording', 'The PRD wording leaves completion open to interpretation.',
      line, match || jiraLines[0], 'quote', match ? 'quote' : 'scope_context');
  }

  const ticketCriteria = ticket.filter(criteria);
  for (const line of baseline.filter(criteria)) {
    const match = bestMatch(line, ticketCriteria);
    if (match && similarity(match.quote, line.quote) >= 0.66) {
      const obligation = /\b(?:must|shall)(\s+not)?\b/i;
      const approved = obligation.exec(line.quote);
      const current = obligation.exec(match.quote);
      if (approved && current && Boolean(approved[1]) !== Boolean(current[1]) &&
          similarity(line.quote, match.quote) === 1 && !/[0-9]/.test(line.quote + match.quote)) {
        add('opposite_requirement', 'The PRD and Jira explicitly require and prohibit the same behavior.', line, match);
      }
      continue;
    }
    const context = match || jiraLines.find(row => row.heading && criteria(row)) ||
      bestMatch(line, ticket) || jiraLines[0];
    add('missing_criterion', 'No matching criterion appears in the Jira acceptance criteria section.',
      line, context, 'quote', 'absence_context');
  }
  const score = Math.min(100, findings.reduce((sum, finding) => sum + finding.weight, 0));
  return { score, level: score >= 60 ? 'High' : score >= 25 ? 'Medium' : score ? 'Low' : 'Clear', findings };
}

export { createArtifacts } from './artifacts.js';
