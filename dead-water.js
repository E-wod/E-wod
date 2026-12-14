(() => {
  const voyage = document.getElementById("voyage");
  const shots = Array.from(voyage.querySelectorAll("video"));
  const cue = voyage.querySelector(".voyage-cue");
  const progress = voyage.querySelector(".voyage-progress");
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

  // The camera follows scroll. The native video clocks always run forward.
  function frameShot(index, amount) {
    const shot = shots[index];
    const ratio = innerWidth / innerHeight / (16 / 9);
    const focusX = [0.62, 0.53, 0.5, 0.67][index];
    const focusY = [0.5, 0.32, 0.5, 0.31][index];
    const x = clamp(0.5 + (focusX - 0.5) / Math.max(0.01, 1 - ratio));
    const y = clamp(0.5 + (focusY - 0.5) / Math.max(0.01, 1 - 1 / ratio));
    shot.style.objectPosition = x * 100 + "% " + y * 100 + "%";
    const zoom = [0.16, 0.19, 0.14, 0.24][index];
    const dolly = index === 3 ? 1 - amount : amount;
    shot.style.transformOrigin = focusX * 100 + "% " + focusY * 100 + "%";
    shot.style.transform = "scale(" + (1 + zoom * dolly) + ")";
  }

  function load(index) {
    const shot = shots[index];
    if (shot && !shot.hasAttribute("src")) {
      shot.preload = "auto";
      shot.src = shot.dataset.src;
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
    const blend = ease(clamp((local - 0.72) / 0.28));
    load(index);
    if (local > 0.15) load(index + 1);
    if (index && local < 0.3) load(index - 1);

    // Keep the previous moving image visible while a new clip buffers.
    if (shots[index].readyState >= 2) {
      shots.forEach((shot, i) => {
        const incoming = i === index + 1 && blend > 0 && shot.readyState >= 2;
        if (i === index || incoming) {
          play(shot);
          frameShot(i, incoming ? 0 : ease(local));
          shot.style.opacity = incoming ? blend : 1;
        } else {
          shot.style.opacity = 0;
          if (!shot.paused) shot.pause();
        }
      });
    }

    progress.style.transform = "scaleX(" + position / shots.length + ")";
    const end = position === shots.length && target === position;
    cue.hidden = !end && target > 0.02;
    if (cue.classList.contains("restart") !== end) {
      cue.classList.toggle("restart", end);
      cue.textContent = end ? "Back to top" : "Scroll to begin";
    }
    if (position !== target) schedule();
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
  reduced.addEventListener("change", updateMode);
  updateMode();
})();
