/** Draws dots for a comparison of numbers (Halberda, Mazzocco & Feigenson, 2008) on a canvas of 800 x 600 pixels. */
export function drawDots(canvas, { n_blue, n_yellow, control_mode }) {
  const dots = [];
  // There is always room for one more: up to 32 dots, each at least 50 px from the others.
  while (dots.length < n_blue + n_yellow) {
    const dot = { x: 70 + 660 * Math.random(), y: 70 + 460 * Math.random() };
    if (dots.every(({ x, y }) => Math.hypot(x - dot.x, y - dot.y) > 50)) dots.push(dot);
  }
  const context = canvas.getContext("2d");
  dots.forEach(({ x, y }, i) => {
    const [n, color] = i < n_blue ? [n_blue, "#1f77b4"] : [n_yellow, "#f2c230"];
    // Either the dots of both colors are equally large on average, or both colors cover the same area.
    const radius =
      control_mode === "size_control"
        ? 6 + 10 * Math.random()
        : (30 / Math.sqrt(n)) * (0.85 + 0.3 * Math.random());
    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  });
}
