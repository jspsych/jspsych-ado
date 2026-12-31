/**
 * One small chart per parameter: posterior mean (line) and +/- 1 SD (band) after each trial.
 * To use it, copy this file and show what posteriorCharts(ado.history) returns. There is no need to read it.
 */
export function posteriorCharts(history) {
  const short = (v) => String(+v.toPrecision(3));
  const chart = (name) => {
    const at = history.map((h) => h.estimate[name]);
    // The first estimates are too uncertain to set the scale, so y counts SDs of the last one; the rest is cut off.
    const { mean, sd } = at.at(-1);
    const title = `${name} = ${short(mean)} (SD ${short(sd)})`;
    const path = (k) => at.map((e, i) => `${i},${short((mean - e.mean - k * e.sd) / (sd || 1))}`);
    return `<svg width="340" viewBox="0 0 340 170" font-size="11" fill="#666" role="img" aria-label="${title}">
      <text x="66" y="14" font-size="13" fill="#191919">${title}</text>
      <text x="61" y="30" text-anchor="end">${short(mean + 3 * sd)}</text>
      <text x="61" y="150" text-anchor="end">${short(mean - 3 * sd)}</text>
      <text x="66" y="164">trial 1</text><text x="330" y="164" text-anchor="end">${at.length}</text>
      <path d="M66 26h264M66 146h264" stroke="#e5e5e5"/>
      <svg x="66" y="26" width="264" height="120" viewBox="0 -3 ${at.length - 1 || 1} 6" preserveAspectRatio="none">
      <polygon points="${[...path(1), ...path(-1).reverse()].join(" ")}" fill="#257de0" fill-opacity="0.15"/>
      <polyline points="${path(0).join(" ")}" fill="none" stroke="#257de0" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <g fill="transparent">${at.map((e, i) => `<rect x="${i - 0.5}" y="-3" width="1" height="6"><title>trial ${i + 1}: ${short(e.mean)}, SD ${short(e.sd)}</title></rect>`).join("")}</g></svg></svg>`;
  };
  const names = Object.keys(history[0]?.estimate ?? {});
  return names.map(chart).join("");
}
