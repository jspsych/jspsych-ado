// Expected information gain (nats) of candidate designs, from the log probabilities that the Stan program reports.
const xlogx = (x) => (x > 0 ? x * Math.log(x) : 0);

/** The responses to consider: a list, or the midpoints of `steps` equal intervals between min and max. */
export function responseGrid(responses) {
  if (Array.isArray(responses)) return { values: responses, width: 1 };
  const { min, max, steps = 100 } = responses;
  const width = (max - min) / steps;
  return { values: Array.from({ length: steps }, (_, k) => min + (k + 0.5) * width), width };
}

/**
 * What each design can teach: the entropy of the average prediction minus the average entropy of the predictions. All
 * other responses together count as one more, so a range that is too narrow does not hide what a design is worth.
 *
 * @param {{count: number, values: Float64Array}[]} chains - log_lik of `count` rows per draw, one draw after another.
 * @param {number} first - The row of the first design's first response.
 * @param {object[]} designs - Each has one row per response.
 * @param {{values: number[], width: number}} responses - From responseGrid().
 * @returns {{design: object, information: number, chances: Float64Array, outside: number, failed: number, total: number}[]}
 *   `chances`: proportional to the average probability of each response. `outside`: the probability of all others.
 *   `failed`: the share of draws for which log_lik is not a number (they are left out). `total`: the mean sum of the
 *   probabilities.
 */
export function scoreDesigns(chains, first, designs, responses) {
  const K = responses.values.length;
  const logWidth = Math.log(responses.width);
  const p = new Float64Array(K + 1); // the probability of each response, and of all others together
  const sums = designs.map(() => ({ used: 0, total: 0, own: 0, mean: new Float64Array(K + 1) }));
  let draws = 0;
  for (const { count, values } of chains) {
    for (let row = first; row < values.length; row += count, draws++) {
      for (let d = 0; d < designs.length; d++) {
        const sum = sums[d];
        let total = 0;
        let own = 0; // the sum of p * log(p)
        for (let k = 0; k < K; k++) {
          const log = values[row + d * K + k] + logWidth;
          total += p[k] = Math.exp(log);
          if (p[k] > 0) own += p[k] * log;
        }
        if (Number.isNaN(total)) continue;
        p[K] = Math.max(0, 1 - total);
        sum.used++;
        sum.total += Math.min(total, 2); // a density can have a very sharp peak in the middle of a step
        sum.own += own + xlogx(p[K]);
        for (let k = 0; k <= K; k++) sum.mean[k] += p[k];
      }
    }
  }
  return sums.map(({ used, total, own, mean }, d) => ({
    design: designs[d],
    information:
      Math.max(
        0,
        mean.reduce((sum, x) => sum - xlogx(x / used), own / used),
      ) || 0, // || 0: all failed
    chances: mean.subarray(0, K),
    outside: mean[K] / used,
    failed: 1 - used / draws,
    total: total / used,
  }));
}

const moments = (x) => {
  const mean = x.reduce((a, b) => a + b) / x.length;
  return { mean, variance: x.reduce((a, b) => a + (b - mean) ** 2, 0) / (x.length - 1) };
};

/** Mean and sd over all chains, and split R-hat: near 1 when the chains (and their halves) agree. */
export function summarize(chains) {
  const all = moments(chains.flatMap((x) => Array.from(x)));
  const halves = chains
    .flatMap((x) => [x.subarray(0, x.length >> 1), x.subarray(x.length >> 1)])
    .map(moments);
  const within = moments(halves.map((h) => h.variance)).mean;
  const between = moments(halves.map((h) => h.mean)).variance;
  return {
    mean: all.mean,
    sd: Math.sqrt(all.variance),
    rhat: Math.sqrt(1 + between / within) || 1,
  }; // || 1: a constant
}
