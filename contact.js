const stage = document.querySelector(".contact-harbor");
const header = document.querySelector(".header");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let paint, frame, previous, loading = false;
let seconds = 0, clearance = 0;

function measure() {
  clearance = Math.min(.43, (header.offsetHeight + 8) / innerHeight);
}

function draw(now) {
  // Keep the waves continuous through repeated beacon sweeps and ship rolls.
  if (previous !== undefined) seconds += Math.min(now - previous, 50) / 1000;
  previous = now;
  paint(seconds, clearance);
  frame = requestAnimationFrame(draw);
}

async function update() {
  cancelAnimationFrame(frame);
  previous = undefined;
  if (reduced.matches || document.hidden) {
    stage.replaceChildren();
    return;
  }
  if (loading) return;
  if (!paint) {
    loading = true;
    try {
      const { createHarbor } = await import("./index-voyage.js?v=harbor");
      paint = await createHarbor(canvas);
    } catch {
      // The CSS poster stays visible on unsupported hardware or failed loads.
      return;
    } finally {
      loading = false;
    }
    if (reduced.matches || document.hidden) return;
  }
  measure();
  stage.append(canvas);
  frame = requestAnimationFrame(draw);
}

const canvas = document.createElement("canvas");
canvas.addEventListener("webglcontextlost", event => {
  event.preventDefault();
  cancelAnimationFrame(frame);
  canvas.remove();
  paint = null;
});
canvas.addEventListener("webglcontextrestored", update);
new ResizeObserver(measure).observe(header);
addEventListener("resize", measure);
document.addEventListener("visibilitychange", update);
reduced.addEventListener("change", update);
update();
