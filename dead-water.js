(() => {
  const voyage = document.getElementById("voyage");
  const film = voyage.querySelector("video");
  const cue = voyage.querySelector(".voyage-cue");
  const progress = voyage.querySelector(".voyage-progress");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = value => Math.max(0, Math.min(1, value));

  // Skip the black fades at either end so both resting frames show the scene.
  const first = 20;
  const last = 460;
  const fps = 24;
  const travel = Math.min(7200, Math.max(3200, innerHeight * 6));
  voyage.style.setProperty("--travel", travel + "px");
  let frame = first;
  let target = first;
  let requested = -1;
  let pending = false;
  let previous = 0;

  function schedule() {
    if (!pending && voyage.classList.contains("playing")) {
      pending = true;
      requestAnimationFrame(draw);
    }
  }

  function updateCue() {
    const end = target === last && requested === last && !film.seeking;
    cue.hidden = !end && target > first + 2;
    if (cue.classList.contains("restart") !== end) {
      cue.classList.toggle("restart", end);
      cue.textContent = end ? "Back to top" : "Scroll to begin";
    }
  }

  function readScroll() {
    const distance = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    target = Math.round(first + (last - first) * clamp(scrollY / distance));
    updateCue();
    schedule();
  }

  function draw(now) {
    pending = false;
    if (!film.readyState || !voyage.classList.contains("playing")) return;
    const dt = Math.min(50, now - previous);
    previous = now;
    const delta = target - frame;
    // Limit fast swipes to three times normal speed and ease into the final frame.
    const step = Math.min(dt * fps * 3 / 1000, Math.abs(delta) * (1 - Math.exp(-dt / 75)));
    frame = Math.abs(delta) < 0.45 ? target : frame + Math.sign(delta) * step;
    const next = Math.round(frame);
    if (!film.seeking && requested !== next) {
      requested = next;
      film.currentTime = (next + 0.25) / fps;
    }
    if (frame !== target) schedule();
  }

  // Track the bow, captain, cave and beacon when the viewport crops the film.
  function reframe() {
    const time = film.currentTime;
    let x = 0.5;
    let y = 0.5;
    if (time < 5.25) {
      x = 0.62 - time * 0.007;
    } else if (time < 8.92) {
      x = 0.53;
      y = 0.34;
    } else if (time > 13) {
      x += 0.17 * Math.min(1, (time - 13) / 5);
      y = 0.33;
    }
    const ratio = innerWidth / innerHeight / (16 / 9);
    const left = clamp(0.5 + (x - 0.5) / Math.max(0.01, 1 - ratio));
    const top = clamp(0.5 + (y - 0.5) / Math.max(0.01, 1 - 1 / ratio));
    film.style.objectPosition = left * 100 + "% " + top * 100 + "%";
  }

  film.addEventListener("seeked", () => {
    reframe();
    progress.style.transform = "scaleX(" + (requested - first) / (last - first) + ")";
    updateCue();
    if (requested !== Math.round(frame)) schedule();
  });
  film.addEventListener("loadedmetadata", schedule);
  film.addEventListener("error", () => voyage.classList.remove("playing"));
  cue.addEventListener("click", () => {
    if (target === last) {
      frame = first;
      scrollTo({ top: 0, behavior: "instant" });
      readScroll();
    } else {
      scrollTo({ top: travel * 0.13, behavior: "smooth" });
    }
  });

  function updateMode() {
    const active = !reduced.matches && !film.error;
    voyage.classList.toggle("playing", active);
    if (!active) return;
    if (!film.hasAttribute("src")) {
      film.preload = "auto";
      film.src = "video/black-tide.mp4";
    }
    readScroll();
  }

  addEventListener("scroll", readScroll, { passive: true });
  addEventListener("resize", () => {
    reframe();
    readScroll();
  });
  reduced.addEventListener("change", updateMode);
  updateMode();
})();
