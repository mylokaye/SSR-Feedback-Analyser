/** @param {number[]} left @param {number[]} right */
function dot(left, right) {
  return left.reduce((sum, value, index) => sum + value * right[index], 0);
}

// SSR at temperature 1 and epsilon 0 for the eleven recommendation statements.
/** @param {number[]} response @param {number[][]} references */
function distribution(response, references) {
  const similarities = references.map(reference => (1 + dot(response, reference)) / 2);
  const minimum = Math.min(...similarities);
  const weights = similarities.map(similarity => similarity - minimum);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  return weights.map(weight => total > 0 ? weight / total : 1 / weights.length);
}

// The modal rating preserves extremes that a weighted mean would compress.
/** @param {number[]} response @param {number[][]} references */
export function nearestRating(response, references) {
  const weights = distribution(response, references);
  const best = Math.max(...weights);
  const rating = weights.indexOf(best);
  return rating === weights.lastIndexOf(best) ? rating : null;
}

/** @param {number[]} ratings */
export function summarizeRatings(ratings) {
  const promoters = ratings.filter(score => score >= 9).length;
  const detractors = ratings.filter(score => score <= 6).length;
  const passives = ratings.length - promoters - detractors;
  const nps = Math.round(100 * (promoters - detractors) / ratings.length);
  return { promoters, passives, detractors, nps };
}
