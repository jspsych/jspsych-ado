/** One small chart per parameter: posterior mean (line) and +/- 1 SD (band) after each trial of ado.history. */
export function posteriorCharts(history) {
  const [W, H, left, right, top, bottom] = [340, 170, 66, 10, 26, 24];
  const [width, height] = [W - left - right, H - top - bottom];
  const short = (v) => String(+v.toPrecision(3));
  const text = (x, y, anchor, size, ink, content) =>
    `<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="${size}" fill="${ink}">${content}</text>`;
  const chart = (name) => {
    const at = history.map((h) => h.estimate[name]);
    // The first estimates are too uncertain to set the scale, so the last one does; what is outside of it is cut off.
    const last = at.at(-1);
    const [lo, hi] = [last.mean - 3 * last.sd, last.mean + 3 * last.sd];
    const x = (i) => left + (width * i) / Math.max(1, at.length - 1);
    const y = (v) => top + (height * (hi - v)) / (hi - lo || 1);
    const path = (f) => at.map((e, i) => `${x(i).toFixed(1)},${y(f(e)).toFixed(1)}`);
    const band = [...path((e) => e.mean + e.sd), ...path((e) => e.mean - e.sd).reverse()].join(" ");
    const hover = at.map(
      (e, i) =>
        `<circle cx="${x(i).toFixed(1)}" cy="${y(e.mean).toFixed(1)}" r="8" fill="transparent"><title>trial ${i + 1}: ${short(e.mean)}, SD ${short(e.sd)}</title></circle>`,
    );
    return `<svg width="${W}" height="${H}" role="img" aria-label="${name}: mean ${short(last.mean)}, SD ${short(last.sd)}">
      ${text(left, 14, "start", 13, "#191919", `${name} = ${short(last.mean)} (SD ${short(last.sd)})`)}
      ${[lo, hi].map((v) => `<line x1="${left}" x2="${W - right}" y1="${y(v)}" y2="${y(v)}" stroke="#e5e5e5"/>${text(left - 5, y(v) + 4, "end", 11, "#666", short(v))}`).join("")}
      ${text(left, H - 6, "start", 11, "#666", "trial 1")}${text(W - right, H - 6, "end", 11, "#666", at.length)}
      <svg x="${left}" y="${top}" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}">
      <polygon points="${band}" fill="#257de0" fill-opacity="0.15"/>
      <polyline points="${path((e) => e.mean).join(" ")}" fill="none" stroke="#257de0" stroke-width="2" stroke-linejoin="round"/>
      ${hover.join("")}</svg></svg>`;
  };
  return Object.keys(history[0]?.estimate ?? {})
    .map(chart)
    .join("");
}
