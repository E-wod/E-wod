(() => {
  const voyage = document.getElementById("voyage");
  const shots = Array.from(voyage.querySelectorAll("video"));
  const cue = voyage.querySelector(".voyage-cue");
  const phone = matchMedia("(max-width: 699px), (max-height: 480px) and (pointer: coarse)");
  const crest = voyage.querySelector(".voyage-crest");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const travel = Math.min(7200, Math.max(3200, innerHeight * 6));
  voyage.style.setProperty("--travel", travel + "px");

  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);
  let target = 0;
  let position = 0;
  let previous = 0;
  let pending = false;
  let failed = false;

  function schedule() {
    if (pending || document.hidden || reduced.matches || failed) return;
    pending = true;
    requestAnimationFrame(draw);
  }

  // Each shot has its own horizon and framing. Hold the island wide throughout.
  const cameras = [
    { x: 0.50, y: 0.46, start: 1, end: 1.018 },
    { x: 0.50, y: 0.17, start: 1, end: 1 },
    { x: 0.50, y: 0.51, start: 1, end: 1 },
    { x: 0.46, y: 0.43, start: 1.04, end: 1 }
  ];

  function frameShot(index, amount) {
    const shot = shots[index];
    const camera = cameras[index];
    const zoom = camera.start + (camera.end - camera.start) * amount;
    const focusY = phone.matches && shot.dataset.phoneSrc ? 0.36 : camera.y;
    shot.style.objectPosition = camera.x * 100 + "% " + focusY * 100 + "%";
    shot.style.transformOrigin = shot.style.objectPosition;
    shot.style.transform = "scale(" + zoom + ")";
  }

  // The new shot rises from the bottom. Use the same edge for the reveal and rim.
  function waveMask(index, progress, now) {
    const camera = cameras[index];
    const phase = now / 850;
    const amplitude = Math.min(0.065, 0.09 * innerWidth / innerHeight);
    const rim = 160 / innerHeight;
    const edge = [];
    const upper = [];
    const lower = [];
    for (let point = 0; point <= 96; point++) {
      const x = point / 96;
      const wave = Math.sin(x * 8 + phase) * 0.66
        + Math.sin(x * 15 - phase * 1.4) * 0.25
        + Math.sin(x * 29 + phase * 2) * 0.09;
      const y = 1 - progress + amplitude * wave * Math.sin(Math.PI * progress);
      // Undo the incoming camera zoom so the rim stays on the cut.
      const localY = camera.y + (y - camera.y) / camera.start;
      const localX = camera.x + (x - camera.x) / camera.start;
      edge.push(localX * 100 + "% " + localY * 100 + "%");
      upper.push(x * 100 + "% " + (y * 100 - rim) + "%");
      lower.push(x * 100 + "% " + y * 100 + "%");
    }
    crest.style.clipPath = "polygon(" + upper.concat(lower.reverse()).join(",") + ")";
    return "polygon(0% 100%," + edge.join(",") + ",100% 100%)";
  }

  function load(index) {
    const shot = shots[index];
    if (!shot) return;
    const src = phone.matches && shot.dataset.phoneSrc ? shot.dataset.phoneSrc : shot.dataset.src;
    if (shot.getAttribute("src") !== src) {
      const time = shot.currentTime;
      shot.preload = "auto";
      shot.src = src;
      if (time > 0) shot.currentTime = time;
    }
  }

  function play(shot) {
    if (shot.paused) shot.play().catch(() => {
      // A touch or key press can unlock inline playback on mobile.
    });
  }

  function draw(now) {
    pending = false;
    if (document.hidden || reduced.matches || failed) return;
    const elapsed = Math.min(50, now - previous);
    previous = now;
    const gap = target - position;
    const step = Math.min(elapsed / 1450, Math.abs(gap) * (1 - Math.exp(-elapsed / 85)));
    position = Math.abs(gap) < 0.001 ? target : position + Math.sign(gap) * step;

    const index = Math.min(shots.length - 1, Math.floor(position));
    const local = position - index;
    const reveal = ease(clamp((local - 0.58) / 0.42));
    load(index);
    if (local > 0.15) load(index + 1);
    if (index && local < 0.3) load(index - 1);

    // Keep the previous moving image visible while a new clip buffers.
    if (shots[index].readyState >= 2) {
      const transitioning = reveal > 0 && shots[index + 1]?.readyState >= 2;
      crest.hidden = !transitioning;
      shots.forEach((shot, i) => {
        const incoming = i === index + 1 && transitioning;
        if (i === index || incoming) {
          play(shot);
          frameShot(i, incoming ? 0 : ease(local));
          shot.style.clipPath = incoming ? waveMask(i, reveal, now) : "none";
          shot.style.opacity = 1;
        } else {
          shot.style.opacity = 0;
          if (!shot.paused) shot.pause();
        }
      });
    }

    const end = position === shots.length && target === position;
    cue.hidden = !end && target > 0.02;
    if (cue.classList.contains("restart") !== end) {
      cue.classList.toggle("restart", end);
      cue.setAttribute("aria-label", end ? "Back to top" : "Scroll to begin");
    }
    if (position !== target || !crest.hidden) schedule();
  }

  function readScroll() {
    const distance = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    target = shots.length * clamp(scrollY / distance);
    schedule();
  }

  function updateMode() {
    voyage.classList.toggle("playing", !failed && !reduced.matches);
    if (failed || reduced.matches || document.hidden) {
      shots.forEach(shot => shot.pause());
      return;
    }
    readScroll();
  }

  shots.forEach(shot => {
    shot.addEventListener("loadeddata", schedule);
    shot.addEventListener("error", () => {
      failed = true;
      updateMode();
    });
  });
  cue.addEventListener("click", () => {
    if (position === shots.length) {
      position = 0;
      scrollTo({ top: 0, behavior: "instant" });
      readScroll();
    } else {
      scrollTo({ top: travel * 0.13, behavior: "smooth" });
    }
  });
  function resume() {
    if (failed || reduced.matches) return;
    shots.forEach(shot => {
      if (Number(shot.style.opacity) > 0) play(shot);
    });
  }
  addEventListener("pointerdown", resume, { passive: true });
  addEventListener("keydown", resume);
  addEventListener("scroll", readScroll, { passive: true });
  addEventListener("resize", readScroll);
  document.addEventListener("visibilitychange", updateMode);
  phone.addEventListener("change", schedule);
  reduced.addEventListener("change", updateMode);
  updateMode();
})();
