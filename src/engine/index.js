import { compareDates, conflictingConstraint, constraint, incompatibleConstraints } from './constraints.js';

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
  if (typeof source !== 'string') throw new TypeError('Both documents must be strings.');
  if (source.length > 40_000) throw new RangeError('Each document must be at most 40,000 characters.');
  let count = 0;
  let section = 'description';
  return Array.from(source.matchAll(/[^\r\n]+/g), match => {
    const quote = match[0].trim();
    const start = match.index + match[0].indexOf(quote);
    return { start, end: start + quote.length, quote };
  }).filter(line => line.quote).map(line => {
    if (++count > 400) throw new RangeError('Each document must have at most 400 nonblank lines.');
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
  return compareLines(sourceLines(prd), sourceLines(jira), createSimilarity());
}

function compareLines(prdLines, jiraLines, similarity, epic = false) {
  const baseline = prdLines.filter(line => !line.heading && !excluded(line));
  const exclusions = prdLines.filter(line => !line.heading && excluded(line));
  const ticket = jiraLines.filter(line => !line.heading && !excluded(line));
  const findings = [];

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
    const unsupported = epic ? isRequirement(line) && !baseline.some(row => covers(line, row, similarity, 0.8)) : deliverable.test(line.quote) && !sameTopic;
    if ((epic ? isRequirement(line) : deliverable.test(line.quote)) && (explicitlyExcluded || (unsupported && baseline.length))) {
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
    const opposite = epic && baseline.find(row => oppositeRequirement(row, line, similarity));
    if (opposite) add('opposite_requirement', 'The PRD and Jira explicitly require and prohibit the same behavior.', opposite, line);
    const conflict = conflictingConstraint(line, baseline, similarity);
    if (conflict) {
      add('numeric_conflict', 'The matched numeric constraints admit no common value.', conflict, line);
    }
    if (vague.test(line.quote) && !/^\s*(?:[-*•]\s+)?(?:https?:\/\/|Confluence PRD:)/i.test(line.quote)) {
      add('ambiguous_wording', 'The Jira wording leaves completion open to interpretation.',
        match || prdLines[0], line, sameTopic ? 'quote' : 'scope_context');
    }
  }

  for (const line of epic ? [] : baseline.filter(row => vague.test(row.quote))) {
    const match = bestMatch(line, ticket);
    if (match && vague.test(match.quote) && similarity(match.quote, line.quote) >= 0.5) continue;
    add('ambiguous_wording', 'The PRD wording leaves completion open to interpretation.',
      line, match || jiraLines[0], 'quote', match ? 'quote' : 'scope_context');
  }

  const ticketCriteria = ticket.filter(criteria);
  for (const line of epic ? [] : baseline.filter(criteria)) {
    const match = bestMatch(line, ticketCriteria);
    if (match && similarity(match.quote, line.quote) >= 0.66) {
      if (oppositeRequirement(line, match, similarity)) {
        add('opposite_requirement', 'The PRD and Jira explicitly require and prohibit the same behavior.', line, match);
      }
      continue;
    }
    const context = match || jiraLines.find(row => row.heading && criteria(row)) ||
      bestMatch(line, ticket) || jiraLines[0];
    add('missing_criterion', 'No matching criterion appears in the Jira acceptance criteria section.',
      line, context, 'quote', 'absence_context');
  }
  return summarize(findings);
}

function summarize(findings) {
  const score = Math.min(100, findings.reduce((sum, finding) => sum + finding.weight, 0));
  return { score, level: score >= 60 ? 'High' : score >= 25 ? 'Medium' : score ? 'Low' : 'Clear', findings };
}

export { createArtifacts } from './artifacts.js';

export const issueKeyPattern = /^[A-Z][A-Z0-9_]{0,39}-[1-9]\d{0,14}$/;
export const maxEpicIssues = 6;

function oppositeRequirement(a, b, similarity) {
  const obligation = /\b(?:must|shall)(\s+not)?\b/i;
  const left = obligation.exec(a.quote);
  const right = obligation.exec(b.quote);
  return left && right && Boolean(left[1]) !== Boolean(right[1]) &&
    similarity(a.quote, b.quote) === 1 && !/[0-9]/.test(a.quote + b.quote);
}

const formatPattern = /\b(?:csv|pdf|xlsx|json|xml|parquet)\b/g;
const formats = value => value.toLowerCase().match(formatPattern) ?? [];

const active = line => !line.heading && !excluded(line) &&
  !/^(?:[-*•]\s+)?(?:https?:\/\/|Confluence PRD:)/i.test(line.quote);
const isRequirement = line => active(line) && (deliverable.test(line.quote) ||
  ['approved scope', 'in scope', 'scope', 'deliverables', 'requirements'].includes(line.section) ||
  /\b(?:must|shall)\b/i.test(line.quote) || (criteria(line) && !vague.test(line.quote)));

// Coverage measures traceability. A contradictory implementation can still trace to the PRD.
function covers(requirement, implementation, similarity, threshold) {
  if (requirement.quote === implementation.quote) return true;
  const requiredFormats = formats(requirement.quote);
  const suppliedFormats = formats(implementation.quote);
  if (requiredFormats.length && !requiredFormats.every(format => suppliedFormats.includes(format))) return false;
  return similarity(requirement.quote, implementation.quote) >= threshold;
}

export function analyzeEpic({ prd, issues }) {
  const approved = sourceLines(prd);
  if (!approved.some(active)) throw new TypeError('Enter an approved PRD with scope text.');
  if (!Array.isArray(issues) || !issues.length || issues.length > maxEpicIssues) {
    throw new RangeError(`Provide one to ${maxEpicIssues} Jira child issues.`);
  }
  const seen = new Set();
  const children = Array.from(issues, issue => {
    if (typeof issue?.key !== 'string' || !issueKeyPattern.test(issue.key)) throw new TypeError('Each Jira child needs a valid issue key.');
    if (seen.has(issue.key)) throw new TypeError(`Duplicate child issue ${issue.key}.`);
    seen.add(issue.key);
    return { key: issue.key, lines: sourceLines(issue.jira).filter(active).map(line => ({ ...line, numeric: constraint(line) })) };
  });

  const similarity = createSimilarity();
  const requirements = approved.filter(line => isRequirement(line) || (active(line) && criteria(line)));
  const coverage = requirements.map(line => {
    const issueKeys = children.filter(child => child.lines.some(row => covers(line, row, similarity, 0.66))).map(child => child.key);
    return { requirement: evidence(line), issueKeys };
  });
  const findings = [];
  const add = (type, message, sources, issueKeys) => findings.push({
    type, message, weight: weights[type], sources, issueKeys,
  });
  for (const row of coverage.filter(row => !row.issueKeys.length)) {
    add('orphaned_requirement', 'No matching work was found in any child issue in this audit.',
      [{ ...row.requirement, document: 'prd' }], []);
  }
  for (const child of children) {
    for (const finding of compareLines(approved, child.lines, similarity, true).findings) {
      const type = finding.type === 'added_deliverable' ? 'unauthorized_scope' : finding.type;
      add(type, finding.message, [
        { ...finding.prd, document: 'prd' },
        { ...finding.jira, document: child.key },
      ], [child.key]);
    }
  }
  for (const [index, left] of children.entries()) {
    for (const right of children.slice(index + 1)) {
      for (const line of left.lines) {
        const conflicts = right.lines.filter(row =>
          incompatibleConstraints(line.numeric, row.numeric, similarity) || oppositeRequirement(line, row, similarity));
        for (const row of conflicts) {
          add('cross_ticket_conflict', 'These child issues specify mutually exclusive behavior or constraints.',
            [{ ...evidence(line), document: left.key }, { ...evidence(row), document: right.key }], [left.key, right.key]);
        }
      }
    }
  }
  return { ...summarize(findings), coverage, issueKeys: [...seen] };
}
