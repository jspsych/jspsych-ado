// What a running experiment has learned: a pile of 100 dots for each parameter, and every answer moves some of them.
// For whoever tests the experiment, not for participants. README.md (Recipes) says how to turn it on.
const COLUMNS = 45;
const ROWS = 19;

const STYLE = `
  :host {
    position: sticky; bottom: 0; z-index: 9999; order: 1; flex: none; box-sizing: border-box; max-height: 45vh; overflow: auto;
    display: flex; flex-wrap: wrap; justify-content: center; align-items: end; gap: 8px 20px; padding: 8px 16px;
    border-top: 1px solid GrayText; background: Canvas; color: CanvasText;
    font: 12px/1.4 system-ui, sans-serif !important; text-align: left; direction: ltr;
  }
  section { flex: 1 1 200px; max-width: 260px; overflow-wrap: anywhere; }
  div { min-height: 2.8em; }
  figure { flex: 1 1 150px; min-width: 0; max-width: 240px; margin: 0; overflow-wrap: anywhere; }
  svg { display: block; overflow: visible; }
  path { stroke: GrayText; stroke-linecap: round; }
  rect { fill: #14804f; transform-box: fill-box; transform-origin: center; }
  .moved { fill: #dc7009; rx: 0; rotate: 45deg; scale: 0.85; }
  i { color: #dc7009; font-style: normal; }
  small { display: flex; justify-content: space-between; gap: 4px; white-space: nowrap; font-size: 11px; }
  small :nth-child(2) { overflow: hidden; text-overflow: ellipsis; }
  @media (prefers-reduced-motion: no-preference) { rect { transition: x 0.6s, y 0.6s; } }
`;

/** The two ends of a range, with three digits or as many as it takes to tell them apart. */
const ends = (...range) =>
  range.map((value) => {
    const size = 1 + Math.floor(Math.log10(Math.abs(value))); // the digits before the point
    const apart = Math.floor(Math.log10((range[1] - range[0] || Infinity) / 2));
    return +value.toPrecision(Math.min(17, Math.max(3, size, size - apart)));
  });
const tidy = (value) =>
  typeof value === "number" ? +value.toPrecision(6) : String(value).slice(0, 40);

/** Show the dots while a procedure runs. This only reads `ado`, so nothing in the experiment depends on it. */
export function posteriorDots(ado) {
  const host = document.createElement("posterior-dots");
  const root = host.attachShadow({ mode: "open" }); // most styles of the experiment stay outside
  root.innerHTML = `<style>${STYLE}</style><section><b></b><div></div>Each dot is 1% of the probability. An answer moves
    dots to the values that made it more likely. <i>&#9670;</i> just moved, from the small points; about a dozen always
    do, by chance.</section>`;
  const [title, about] = root.querySelectorAll("b, div");
  const piles = {};
  let shown;
  setInterval(() => {
    const draws = ado.trial_count !== shown && ado.draws();
    if (!draws) return;
    shown = ado.trial_count;
    const { trial, design = {}, response, error } = ado.history.at(-1) ?? {};
    const answer = `Trial ${trial}: y = ${tidy(response)}`;
    title.textContent = `${ado.label ?? ""} ${trial ? answer : "Before the first answer: the priors"}`;
    const values = Object.entries(design).map(([name, value]) => `${name}\u00a0${tidy(value)}`);
    about.textContent = error ? `The fit failed: ${error}` : values.join(", ");
    for (const name in draws) (piles[name] ??= addPile(root, name))(draws[name]);
    if (!host.isConnected)
      (document.querySelector(".jspsych-display-element") ?? document.body).append(host);
    const [r, g, b] = getComputedStyle(host.parentNode).color.match(/[\d.]+/g);
    host.style.colorScheme = +r + +g + +b > 384 ? "dark" : "light"; // light text: a dark page
  }, 100);
}

/** Add the pile of one number. Returns the function that shows its new draws. */
function addPile(root, name) {
  const figure = root.appendChild(document.createElement("figure"));
  figure.innerHTML = `<svg viewBox="-4 0 188 77" aria-hidden="true"><path stroke-width="1.6" />
      <path d="M2 76.5H178" />${'<rect width="3.6" height="3.6" rx="1.8" />'.repeat(100)}</svg>
    <small><span></span><span></span><span></span></small><b>${name}</b><br>95%: <span></span>`;
  const [svg, origins] = figure.querySelectorAll("svg, path");
  const [left, middle, right, range] = figure.querySelectorAll("span");
  const dots = [...figure.querySelectorAll("rect")].map((element) => ({ element, moved: false }));
  let scale, low, high; // the axis: Number or Math.log, and its ends

  const column = (value) => {
    const c = Math.round(((scale(value) - low) / (high - low || 1)) * (COLUMNS - 1));
    return c >= 0 ? Math.min(c, COLUMNS) : -1; // beyond an end of the axis: one more column there
  };

  /** Pile up the dots, those that have moved on top. */
  function stack() {
    dots.sort((a, b) => a.moved - b.moved);
    const count = {};
    for (const dot of dots) {
      dot.column = column(dot.value);
      dot.row = count[dot.column] = (count[dot.column] ?? 0) + 1;
    }
    const height = Math.min(4, (4 * ROWS - 4) / (Math.max(...Object.values(count)) - 1)); // of a row
    for (const dot of dots) {
      const x = 4 * dot.column + 0.2;
      const y = 4 * ROWS - 4 - height * (dot.row - 1);
      const curve = y < dot.y ? "ease-out" : "ease-in"; // over the pile
      dot.element.classList.toggle("moved", dot.moved);
      dot.element.style = `x: ${x}px; y: ${y}px; transition-timing-function: ease-in-out, ${curve}`;
      Object.assign(dot, { x, y });
    }
    return count;
  }

  return (draws) => {
    const sorted = draws.filter(Number.isFinite).sort();
    figure.hidden = !sorted.length;
    if (figure.hidden) return;
    const at = (percent) => sorted[Math.floor((percent / 100) * sorted.length)];
    const values = dots.map((_, i) => at(i + 0.5));
    const isFirst = !scale;
    if (isFirst) dots.forEach((dot, i) => (dot.value = values[i]));

    // The axis stays, so that a pile gets narrower only by learning, until the pile does not fit any more.
    const columns = isFirst ? [] : values.map(column);
    const isTooTall = columns.some((c, i) => c === columns[i + ROWS]);
    const before = `${low} ${high}`;
    if (isFirst || low === high || columns[5] < 0 || columns[94] === COLUMNS || isTooTall) {
      // On a linear axis, half of the dots of a positive number with a long tail would be in the first fifth.
      scale = at(0) > 0 && at(50) - at(0) < (at(99.5) - at(0)) / 5 ? Math.log : Number;
      const [q1, q3] = [scale(at(25)), scale(at(75))];
      const reach = 4 * (q3 - q1) || Infinity; // or a few extreme draws would set the axis
      low = Math.max(scale(at(0)), q1 - reach);
      high = Math.min(scale(sorted.at(-1)), q3 + reach);
      // First the last pile on the new axis, at once. So what moves is only what the answer has changed.
      stack();
      for (const move of svg.getAnimations({ subtree: true })) move.finish();
    }
    const isNew = !isFirst && `${low} ${high}` !== before;

    // As many dots as possible stay in their columns. The others go to the free places, in the same order.
    for (const dot of dots) {
      const i = values.findIndex((value) => column(value) === dot.column);
      dot.moved = i < 0;
      if (!dot.moved) [dot.value] = values.splice(i, 1);
    }
    const movers = dots.filter((dot) => dot.moved).sort((a, b) => a.value - b.value);
    origins.setAttribute("d", movers.map(({ x, y }) => `M${x + 1.8} ${y + 1.8}h0`).join(""));
    movers.forEach((dot, i) => (dot.value = values[i]));
    const count = stack();

    const isLog = scale === Math.log;
    const back = isLog ? Math.exp : Number;
    const [first, last] = ends(back(low), back(high));
    left.textContent = (count[-1] ? "\u2190 " : "") + first; // an arrow if there are dots beyond the end
    right.textContent = last + (count[COLUMNS] ? " \u2192" : "");
    middle.textContent = [isNew && "new axis", isLog && "log"].filter(Boolean).join(", ");
    range.textContent = ends(at(2.5), at(97.5)).join(" to ");
    const missing = Math.ceil(100 - (100 * sorted.length) / draws.length);
    if (missing) range.textContent += ` (${missing}% NaN)`;
    if (isFirst) figure.append(document.createElement("br"), `at first: ${range.textContent}`);
  };
}
