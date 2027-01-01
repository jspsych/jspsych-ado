// Blue and yellow dots, to compare their numbers (Halberda, Mazzocco & Feigenson, 2008).
// The canvas has 800 x 600 pixels.
export function drawDots(canvas, design) {
  const context = canvas.getContext("2d");
  const dots = [];
  let distance = 50; // from one dot to the next, in pixels

  while (dots.length < design.n_blue + design.n_yellow) {
    // Try a random place. If there is hardly any room left, the dots may be closer together.
    const x = 70 + 660 * Math.random();
    const y = 70 + 460 * Math.random();
    if (dots.some((dot) => Math.hypot(dot.x - x, dot.y - y) < distance)) {
      distance -= 0.01;
      continue; // too close to another dot
    }
    dots.push({ x: x, y: y });

    // First all blue dots, then all yellow ones.
    let color = "#1f77b4";
    let n = design.n_blue;
    if (dots.length > design.n_blue) {
      color = "#f2c230";
      n = design.n_yellow;
    }

    // On average, the dots of both colors are equally large, or both colors cover the same area.
    let radius = 6 + 10 * Math.random();
    if (design.control_mode === "area_control") {
      radius = (30 / Math.sqrt(n)) * (0.85 + 0.3 * Math.random());
    }

    context.fillStyle = color;
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.fill();
  }
}
