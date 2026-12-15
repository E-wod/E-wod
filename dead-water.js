(() => {
  const voyage = document.getElementById("voyage");
  const shots = Array.from(voyage.querySelectorAll("video"));
  const cue = voyage.querySelector(".voyage-cue");
  const stage = voyage.querySelector(".voyage-stage");
  const outreach = voyage.querySelector(".index-outreach");
  const sceneNotes = Array.from(voyage.querySelectorAll(".index-scene-note"));
  const isIndex = document.body.classList.contains("index-page");
  const phone = matchMedia("(max-width: 699px), (max-height: 480px) and (pointer: coarse)");
  const crest = voyage.querySelector(".voyage-crest");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const header = document.querySelector(".header");
  const last = shots.length - 1;
  const duration = 1150;

  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);
  function updateOutreach() {
    if (!outreach) return;
    const opacity = 1 - ease(clamp(position / .48));
    outreach.style.setProperty("--index-copy-opacity", opacity);
    outreach.style.setProperty("--index-copy-offset", (opacity - 1) * 18 + "px");
    if (header) {
      header.style.opacity = opacity;
      header.inert = opacity < .1;
    }
    outreach.classList.toggle("is-visible", opacity > 0.01);
  }
  function updateSceneNotes() {
    if (!isIndex) return;
    sceneNotes.forEach(note => {
      const local = position - Number(note.dataset.scene);
      const reveal = ease(clamp(1 + local / .48));
      const fade = ease(clamp(1 - local / .48));
      const opacity = reveal * fade;
      const mask = opacity;
      const maskEnd = clamp(mask * 1.15);
      const maskStart = clamp(maskEnd - 0.15);
      note.style.setProperty("--scene-opacity", String(opacity));
      note.style.setProperty("--scene-offset", (20 * (1 - reveal) + 16 * (1 - fade)) + "px");
      note.style.setProperty("--scene-blur", ((1 - reveal) * 14 + (1 - fade) * 8) + "px");
      note.style.setProperty("--scene-mask-start", (maskStart * 100) + "%");
      note.style.setProperty("--scene-mask-end", (maskEnd * 100) + "%");
      note.classList.toggle("is-visible", opacity > 0.01);
    });
  }
  // Keep the existing clips available if the GPU or an image fails.
  let live = null;
  let loading = false;
  let useLive = isIndex && stage.hasAttribute("data-live-voyage");

  function fallback() {
    live?.dispose();
    live = null;
    useLive = false;
    loading = false;
    crest.hidden = true;
    schedule();
  }

  function startLive() {
    loading = true;
    import("./index-voyage.js?v=swells2")
      .then(module => module.createVoyage(stage, fallback))
      .then(renderer => {
        live = renderer;
        loading = false;
        schedule();
      })
      .catch(fallback);
  }

  let target = 0;
  let position = 0;
  let previous = null;
  let clock = 0;
  let pending = false;
  let failed = false;
  let restarting = false;
  let transition = null;

  function schedule() {
    if (pending || document.hidden || reduced.matches || failed || restarting) return;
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
    const camera = live ? { x: .5, y: .5, start: 1 } : cameras[index];
    const phase = now / 850;
    const amplitude = Math.min(0.065, 0.09 * innerWidth / innerHeight);
    const rim = 160 / innerHeight;
    const edge = [];
    const upper = [];
    const lower = [];
    const height = amplitude * Math.sin(Math.PI * progress);
    for (let point = 0; point <= 64; point++) {
      const x = point / 64;
      const wave = Math.sin(x * 8 + phase) * 0.66
        + Math.sin(x * 15 - phase * 1.4) * 0.25
        + Math.sin(x * 29 + phase * 2) * 0.09;
      const y = 1 - progress + height * wave;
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

  function drawClips(index, local, reveal, now) {
    load(index);
    if (local > 0) load(index + 1);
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
  }

  function draw(now) {
    pending = false;
    if (document.hidden || reduced.matches || failed || restarting) return;
    // Use the same bounded frame delta for the ocean, poses, wipe and text.
    // Background tabs and long GPU stalls must not jump to the next scene.
    const elapsed = previous === null ? 0 : Math.max(0, Math.min(50, now - previous));
    clock += elapsed;
    previous = now;
    if (transition) {
      const progress = clamp((clock - transition.start) / duration);
      position = transition.from + (target - transition.from) * progress;
      if (progress === 1) {
        position = target;
        transition = null;
      }
      updateOutreach();
      updateSceneNotes();
    }

    const index = Math.min(shots.length - 1, Math.floor(position));
    const local = position - index;
    const reveal = .5 - .5 * Math.cos(Math.PI * local);
    if (live) {
      const edge = index < shots.length - 1 ? reveal : 0;
      crest.hidden = !edge;
      try {
        live.paint(index, edge, elapsed, edge ? waveMask(index + 1, edge, clock) : "");
      } catch {
        fallback();
      }
    } else if (!loading) {
      drawClips(index, local, reveal, clock);
    }

    const end = position === last && !transition;
    cue.hidden = Boolean(transition);
    if (cue.classList.contains("restart") !== end) {
      cue.classList.toggle("restart", end);
      cue.setAttribute("aria-label", end ? "Back to top" : "Next scene");
    }
    if (live || transition) schedule();
  }

  // A gesture selects a destination. Neither distance nor wheel momentum
  // controls how far the reveal progresses.
  function active() {
    return !failed && !reduced.matches && !document.querySelector(".splash-screen");
  }

  function advance(direction) {
    if (!active() || transition || restarting || loading) return;
    const next = position + direction;
    if (next < 0 || next > last) return;
    if (!live) {
      load(next);
      previous = null;
    }
    target = next;
    transition = { from: position, start: clock };
    schedule();
  }

  let wheelTime = -Infinity;
  let wheelDelta = 0;
  let consumed = false;
  addEventListener("wheel", event => {
    if (!active() || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    event.preventDefault();
    if (event.timeStamp - wheelTime > 180) {
      consumed = false;
      wheelDelta = 0;
    }
    wheelTime = event.timeStamp;
    if (consumed) return;
    wheelDelta += event.deltaY * (event.deltaMode ? 40 : 1);
    if (Math.abs(wheelDelta) >= 8) {
      consumed = true;
      advance(Math.sign(wheelDelta));
    }
  }, { passive: false });

  let touch;
  addEventListener("touchstart", event => {
    touch = active() && !transition && event.touches.length === 1
      ? event.touches[0] : null;
  }, { passive: true });
  addEventListener("touchcancel", () => { touch = null; });
  addEventListener("touchend", event => {
    if (!touch) return;
    const end = event.changedTouches[0];
    const dy = touch.clientY - end.clientY;
    const dx = touch.clientX - end.clientX;
    touch = null;
    if (Math.abs(dy) > Math.max(28, Math.abs(dx))) advance(Math.sign(dy));
  }, { passive: true });

  addEventListener("keydown", event => {
    if (!active() || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === " " && event.target.closest("button, a")) return;
    const key = event.key;
    const forward = key === "ArrowDown" || key === "PageDown" || (key === " " && !event.shiftKey);
    const back = key === "ArrowUp" || key === "PageUp" || (key === " " && event.shiftKey);
    if (!forward && !back) return;
    event.preventDefault();
    if (!event.repeat) advance(forward ? 1 : -1);
  });

  function updateMode() {
    previous = null;
    voyage.classList.toggle("playing", !failed && !reduced.matches);
    if (failed || reduced.matches) {
      if (header) {
        header.style.opacity = "";
        header.inert = false;
      }
      transition = null;
      position = target = 0;
      updateOutreach();
      updateSceneNotes();
    }
    if (failed || reduced.matches || document.hidden) {
      shots.forEach(shot => shot.pause());
      return;
    }
    if (useLive && !loading && !live) startLive();
    schedule();
  }

  function restartIndex() {
    if (restarting) return;
    restarting = true;
    const duration = reduced.matches ? 0 : 450;
    const fadeOut = stage.animate(
      [{ opacity: 1 }, { opacity: 0 }],
      { duration, easing: "ease-in", fill: "forwards" }
    );
    fadeOut.onfinish = () => {
      fadeOut.cancel();
      position = 0;
      target = 0;
      previous = performance.now();
      if (!useLive) shots.forEach((shot, index) => {
        shot.style.clipPath = "none";
        shot.style.opacity = index === 0 ? "1" : "0";
        if (index === 0) frameShot(0, 0);
        else if (!shot.paused) shot.pause();
      });
      crest.hidden = true;
      cue.hidden = true;
      cue.classList.remove("restart");
      cue.setAttribute("aria-label", "Next scene");
      updateOutreach();
      updateSceneNotes();

      if (live) live.paint(0, 0, 0, "");
      else if (!useLive) play(shots[0]);

      const fadeIn = stage.animate(
        [{ opacity: 0 }, { opacity: 1 }],
        { duration: reduced.matches ? 0 : 550, easing: "ease-out" }
      );
      fadeIn.onfinish = () => {
        restarting = false;
        schedule();
      };
    };
  }

  shots.forEach(shot => {
    shot.addEventListener("loadeddata", schedule);
    shot.addEventListener("error", () => {
      failed = true;
      updateMode();
    });
  });
  cue.addEventListener("click", () => {
    if (position === last && !transition) restartIndex();
    else advance(1);
  });
  function resume() {
    if (failed || reduced.matches || useLive) return;
    shots.forEach(shot => {
      if (Number(shot.style.opacity) > 0) play(shot);
    });
  }
  addEventListener("pointerdown", resume, { passive: true });
  addEventListener("keydown", resume);
  addEventListener("resize", schedule);
  document.addEventListener("visibilitychange", updateMode);
  phone.addEventListener("change", schedule);
  reduced.addEventListener("change", updateMode);
  updateOutreach();
  updateMode();
})();
