import phrases from './driver-phrases.js';

/** @param {string} text */
function normalize(text) {
  return ' ' + text.toLowerCase().replaceAll('’', "'").replace(/[^a-z0-9']+/g, ' ').trim() + ' ';
}

/** @type {[string, string[]][]} */
const rules = Object.entries(phrases).map(([name, cues]) => [name, cues.map(normalize)]);

/**
 * @param {readonly string[]} comments One entry per comment.
 * @returns {string[]} Distinct matching driver names in catalogue order.
 */
export function detectDrivers(comments) {
  const clauses = comments.flatMap(comment => comment.split(/[.;!?\n]/).map(normalize));
  return rules.filter(([, cues]) =>
    clauses.some(clause => cues.some(cue => clause.includes(cue)))
  ).map(([name]) => name);
}
