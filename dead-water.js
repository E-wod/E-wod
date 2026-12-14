(() => {
  const voyage = document.getElementById("voyage");
  const shots = Array.from(voyage.querySelectorAll("video"));
  const cue = voyage.querySelector(".voyage-cue");
  const progress = voyage.querySelector(".voyage-progress");
  const captions = voyage.querySelectorAll(".voyage-copy p");
  const contact = voyage.querySelector(".voyage-copy a");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const travel = Math.min(7200, Math.max(3200, innerHeight * 6));
  voyage.style.setProperty("--travel", travel + "px");

  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);
  showCaption(0, 0);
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
    const ratio = innerWidth / innerHeight;
    const wide = ease(clamp((ratio - 0.78) / 0.86));
    const focusX = [0.565, 0.52, 0.5, 0.635][index];
    const focusY = [0.54, 0.44, 0.52, 0.46][index];
    const x = clamp(0.5 + (focusX - 0.5) / Math.max(0.01, 1 - ratio));
    shot.style.objectPosition = x * 100 + "% " + focusY * 100 + "%";

    // The square masters include extra sky and foreground surf for tall displays.
    const push = [0.055, 0.09, 0.075, 0.045][index];
    const dolly = index === 3 ? 1 - amount : amount;
    const zoom = 1 + wide * push + dolly * (0.035 + 0.04 * wide);
    shot.style.transformOrigin = focusX * 100 + "% " + focusY * 100 + "%";
    shot.style.transform = "scale(" + zoom + ")";
  }

  function showCaption(index, blend) {
    const last = shots.length - 1;
    const next = index < last && blend > 0.5;
    const visible = next ? index + 1 : index;
    const opacity = index === last ? 1 : Math.abs(1 - 2 * blend);
    captions.forEach((caption, i) => {
      caption.hidden = i !== visible;
      if (i === visible) {
        caption.style.opacity = opacity;
        caption.style.transform = "translateY(" + (1 - opacity) * (next ? 9 : -9) + "px)";
      }
    });
    contact.hidden = visible !== last;
    contact.style.opacity = opacity;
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
      const ready = shots[index + 1]?.readyState >= 2;
      showCaption(index, ready ? blend : 0);
      shots.forEach((shot, i) => {
        const incoming = i === index + 1 && blend > 0 && ready;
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
