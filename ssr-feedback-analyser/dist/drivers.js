import phrases from './driver-phrases.js';

function normalize(text) {
  return ' ' + text.toLowerCase().replaceAll('’', "'").replace(/[^a-z0-9']+/g, ' ').trim() + ' ';
}

const rules = Object.entries(phrases).map(([name, cues]) => [name, cues.map(normalize)]);

export function detectDrivers(comments) {
  const clauses = comments.flatMap(comment => comment.split(/[.;!?\n]/).map(normalize));
  return rules.filter(([, cues]) =>
    clauses.some(clause => cues.some(cue => clause.includes(cue)))
  ).map(([name]) => name);
}
