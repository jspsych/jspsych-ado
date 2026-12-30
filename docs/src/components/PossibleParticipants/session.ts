// A session with the built-in model `hyperbolic`, calculated exactly on a grid of parameter values instead of with Stan.
// scripts/check-session.mjs compares it with the library.

/** This much money today, or $80 after so many days? */
export type Question = { now: number; days: number };
export type Answer = Question & { waited: boolean };

const STEP = 0.03; // with 0.1, the ratings are wrong by up to 0.1 for a very consistent participant
const LOG_K = Array.from({ length: 601 }, (_, i) => -13 + STEP * i); // the discount rate, for up to ten equal answers
const LOG_TAU = Array.from({ length: 11 }, (_, i) => i - 6); // how consistent the choices are
const PAIRS = LOG_K.flatMap((log_k) =>
  LOG_TAU.map((log_tau) => ({ k: Math.exp(log_k), tau: Math.exp(log_tau) })),
);
type Pair = (typeof PAIRS)[number];

/** The same questions as in the experiment on the first page. */
const QUESTIONS = [2, 7, 14, 30, 60, 90, 180, 365].flatMap((days) =>
  Array.from({ length: 38 }, (_, i) => ({ now: 2 * (i + 2), days })),
);

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const normalize = (weights: number[]) => {
  const total = sum(weights);
  return weights.map((weight) => weight / total);
};
const bell = (x: number, mean: number, sd: number) => Math.exp(-0.5 * ((x - mean) / sd) ** 2);

/** The probability of each pair of parameters before the first answer. */
export const PRIOR = normalize(
  LOG_K.flatMap((log_k) => LOG_TAU.map((log_tau) => bell(log_k, -4, 2) * bell(log_tau, -1, 1.5))),
);

/** Enough for the first question, which would take a slow phone half a second with all values of k. */
export const FIRST = PRIOR.map((weight, i) =>
  Math.floor(i / LOG_TAU.length) % 5 ? 0 : 5 * weight,
);

/** The probability that somebody with these parameters waits for the $80. */
const waits = ({ now, days }: Question, { k, tau }: Pair) =>
  1 / (1 + Math.exp(-tau * (80 / (1 + k * days) - now)));

/** Bayes' rule: each pair counts as much as before, times the probability that it gave to the answer. */
export const learn = (belief: number[], answer: Answer) =>
  normalize(
    belief.map((weight, i) => {
      const p = waits(answer, PAIRS[i]);
      return weight * (answer.waited ? p : 1 - p);
    }),
  );

const entropy = (p: number) =>
  p <= 0 || p >= 1 ? 0 : -p * Math.log(p) - (1 - p) * Math.log(1 - p);

/** How open the answer to a question is, in nats: now, and on average if you knew the parameters. */
export function openness(belief: number[], question: Question) {
  let average = 0;
  let known = 0;
  belief.forEach((weight, i) => {
    if (weight < 1e-7) return; // most pairs, after a few answers
    const p = waits(question, PAIRS[i]);
    average += weight * p;
    known += weight * entropy(p);
  });
  return { now: entropy(average), known };
}

/** The rating of a question: how much its answer is expected to teach. */
export function rate(belief: number[], question: Question) {
  const { now, known } = openness(belief, question);
  return now - known;
}

/** One of the best questions, by the rule of the library. */
export function choose(belief: number[], last?: Question): Question {
  const rated = QUESTIONS.map((question) => ({ question, rating: rate(belief, question) }));
  const [best, , third] = rated.map(({ rating }) => rating).sort((a, b) => b - a);
  const enough = Math.min(0.9 * best, Math.max(0.5 * best, third));
  const good = rated.filter(({ rating }) => rating >= enough).map(({ question }) => question);
  const others = good.filter(({ now, days }) => now !== last?.now || days !== last.days);
  const from = others.length > 1 ? others : good;
  return from[Math.floor(from.length * Math.random())];
}

/** This many values of log k, each for the same share of the weights. */
function quantiles(weights: number[], count: number) {
  const n = LOG_TAU.length;
  const marginal = LOG_K.map((_, i) => sum(weights.slice(n * i, n * (i + 1))));
  const share = sum(marginal) / count;
  let below = 0;
  let at = 0;
  return Array.from({ length: count }, (_, i) => {
    const target = (i + 0.5) * share;
    while (below + marginal[at] < target) below += marginal[at++];
    return LOG_K[at] + STEP * ((target - below) / marginal[at] - 0.5);
  });
}

/** 100 possible participants: log k, and whether each would wait. */
export function participants(belief: number[], question: Question) {
  const later = belief.map((weight, i) => weight * waits(question, PAIRS[i]));
  const today = belief.map((weight, i) => weight - later[i]);
  const waiting = Math.round(100 * sum(later));
  return [
    ...quantiles(later, waiting).map((log_k) => ({ log_k, waits: true })),
    ...quantiles(today, 100 - waiting).map((log_k) => ({ log_k, waits: false })),
  ];
}

/** The probability that somebody with this log k waits. */
export function chance(belief: number[], question: Question, log_k: number) {
  const at = LOG_K.findIndex((value) => value > log_k - STEP / 2) * LOG_TAU.length;
  const own = belief.slice(at, at + LOG_TAU.length);
  return sum(own.map((weight, i) => weight * waits(question, PAIRS[at + i]))) / sum(own);
}

/** Between which values k is with a probability of 95%. */
export function range(belief: number[]) {
  const values = quantiles(belief, 20);
  return [values[0], values[19]].map(Math.exp);
}
