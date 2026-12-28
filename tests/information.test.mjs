// Expected information gain against results known in closed form.
import test from "node:test";
import assert from "node:assert/strict";
import { focus, responseGrid, scoreDesigns, summarize } from "../src/information.js";

const near = (value, expected, tolerance = 1e-12) =>
  assert.ok(Math.abs(value - expected) < tolerance, `${value} is not ${expected}`);
const entropy = (...p) => -p.reduce((sum, x) => sum + (x > 0 ? x * Math.log(x) : 0), 0);

/** The information of one design, from one list of response probabilities per posterior draw. */
const gain = (draws, grid = responseGrid(draws[0].map((_, k) => k))) =>
  scoreDesigns(
    [{ count: draws[0].length, values: Float64Array.from(draws.flat(), Math.log) }],
    0,
    [{}],
    [grid],
  )[0];

test("certain but different predictions carry ln K, identical predictions carry nothing", () => {
  near(gain([[1, 0], [0, 1]]).information, Math.log(2)); // prettier-ignore
  near(gain([[1, 0, 0], [0, 1, 0], [0, 0, 1]]).information, Math.log(3)); // prettier-ignore
  const { information } = gain([[0.2, 0.8], [0.2, 0.8], [0.2, 0.8]]); // prettier-ignore
  assert.ok(information >= 0 && information < 1e-12, `${information}`); // rounding gives -1e-16, and no design has 90% of that
});

test("two equally likely values, in two chains, after the rows of two answered trials", () => {
  const chain = (p) => ({ count: 4, values: Float64Array.from([0.5, 0.5, 1 - p, p], Math.log) });
  const [{ information }] = scoreDesigns([chain(0.9), chain(0.2)], 2, [{}], [responseGrid([0, 1])]);
  near(information, entropy(0.55, 0.45) - (entropy(0.9, 0.1) + entropy(0.2, 0.8)) / 2);
});

test("responses that are not listed count together as one more", () => {
  const listed = gain([[0.6, 0.1], [0.2, 0.5]]); // prettier-ignore
  near(listed.information, gain([[0.6, 0.1, 0.3], [0.2, 0.5, 0.3]]).information); // prettier-ignore
  near(listed.outside, 0.3);
});

test("a number: two normal densities that hardly overlap carry ln 2", () => {
  const steps = responseGrid({ min: 0, max: 10, steps: 5 });
  assert.deepEqual(steps, { values: [1, 3, 5, 7, 9], width: 2 });
  const grid = responseGrid({ min: -16, max: 16, steps: 400 });
  const density = (mean) =>
    grid.values.map((y) => Math.exp(-((y - mean) ** 2) / 2) / Math.sqrt(2 * Math.PI));
  const { information, total } = gain([density(-6), density(6)], grid);
  near(information, Math.log(2), 1e-7);
  near(total, 1);

  const sharp = grid.values.map((_, k) => (k === 200 ? 1e6 : 0));
  assert.ok(gain([sharp, ...Array(9).fill(density(0))], grid).total < 2);
});

test("a number: the steps go where the responses are expected", () => {
  const range = { min: 0, max: 100, steps: 5 };
  const next = (chances, grid) => {
    const { values, width } = focus({ chances, grid: responseGrid(grid ?? range) }, range);
    return [values[0] - width / 2, values.at(-1) + width / 2, values.length];
  };
  assert.deepEqual(next([0.001, 0.001, 1, 0.001, 0.001]), [10, 90, 5]);
  assert.deepEqual(next([0, 1, 1, 0, 0]), [0, 100, 5]); // the margin ends with the range
  assert.deepEqual(next([0, 0, 0, 0, 0]), [0, 100, 5]);
  // What is expected at an end of narrow steps may go on beyond it.
  const narrow = { min: 40, max: 50, steps: 5 };
  assert.deepEqual(next([0, 0, 1, 1, 0], narrow), [39, 53, 5]);
  assert.deepEqual(next([1, 0, 0, 0, 0], narrow), [0, 45, 5]);
  assert.deepEqual(next([0, 0, 0, 0, 1], narrow), [45, 100, 5]);
});

test("draws for which the model fails are left out, and counted", () => {
  const { information, failed } = gain([[0.9, 0.1], [NaN, 0.5], [0.2, 0.8], [0.5, 0.5]]); // prettier-ignore
  near(information, gain([[0.9, 0.1], [0.2, 0.8], [0.5, 0.5]]).information); // prettier-ignore
  near(failed, 0.25);
  assert.equal(gain([[NaN, 0.5]]).information, 0);
});

test("mean, standard deviation and R-hat", () => {
  const { mean, sd } = summarize([Float64Array.of(1, 2), Float64Array.of(3, 6)]);
  assert.deepEqual([mean, sd], [3, Math.sqrt(14 / 3)]);
  const wave = (shift) => Float64Array.from({ length: 400 }, (_, i) => Math.sin(i * 7.3) + shift);
  const agree = summarize([wave(0), wave(0)]);
  near(agree.rhat, 1, 0.01);
  assert.ok(summarize([wave(0), wave(1)]).rhat > 1.2);
  assert.ok(summarize([Float64Array.of(...wave(0), ...wave(1))]).rhat > 1.2);
  assert.equal(summarize([Float64Array.from([2, 2, 2, 2])]).rhat, 1); // a constant
});
