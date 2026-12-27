(() => {
  "use strict";
  // Resolve shared assets against this script even on subdirectory deployments.
  const scriptURL = document.currentScript.src;
  const assetURL = (path) => new URL(path, scriptURL).href;

  if (document.querySelector(".splash-screen")) startSplash();
  if (document.querySelector(".hold-photo-preview")) initGalleryPreview();
  if (document.getElementById("voyage"))
    initVoyage(createRenderer().createVoyage);
  if (document.querySelector(".storm-sea"))
    initStorm(createRenderer().createStorm);

  document.addEventListener("DOMContentLoaded", () => {
    // Keep the original file available when a resized image cannot be served.
    const responsiveImages = 'img[srcset*="/.netlify/images?"]';
    document.addEventListener(
      "error",
      (event) => {
        if (
          event.target instanceof HTMLImageElement &&
          event.target.matches(responsiveImages)
        ) {
          event.target.removeAttribute("srcset");
        }
      },
      true,
    );
    document.querySelectorAll(responsiveImages).forEach((image) => {
      if (image.complete && !image.naturalWidth)
        image.removeAttribute("srcset");
    });
    applyImageReady();
    setupPortfolio();
    observeVideoPreviews();
    function startPageMotion() {
      const logo = document.querySelector(
        ".portfolio-logo img[data-animation]",
      );
      if (logo && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const animation = new Image();
        animation.onload = () => {
          if (!document.hidden && !matchMedia("(prefers-reduced-motion: reduce)").matches)
            logo.src = animation.src;
        };
        animation.src = logo.dataset.animation;
      }
      startImageWheels();
    }

    if (document.querySelector(".splash-screen")) {
      document.addEventListener("splashcomplete", startPageMotion, {
        once: true,
      });
    } else {
      startPageMotion();
    }
  });

  // The navigation stays usable with mouse, keyboard and touch.
  function setupPortfolio() {
    const gallery = document.querySelector(".gallery-page");
    if (!gallery) return;
    const dialog = document.createElement("dialog");
    if (typeof dialog.showModal !== "function") return;
    dialog.className = "project-dialog";
    dialog.setAttribute("aria-labelledby", "project-dialog-title");
    dialog.innerHTML = '<button type="button">Close</button><img alt=""><h2 id="project-dialog-title"></h2>';
    const image = dialog.querySelector("img");
    const heading = dialog.querySelector("h2");
    let trigger;
    gallery.append(dialog);
    dialog.querySelector("button").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      image.removeAttribute("src");
      trigger?.focus();
    });
    gallery.addEventListener("click", (event) => {
      const link = event.target.closest(".project-image");
      if (!link || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      trigger = link;
      image.alt = link.querySelector("img").alt;
      heading.textContent = link.closest("figure").querySelector("h3").textContent;
      image.src = link.href;
      dialog.showModal();
    });
    // Fetch only nearby metadata/first frames. Native controls let visitors
    // decide when to play, pause, seek or enable audio.
    const videos = gallery.querySelectorAll("video[data-gallery-video]");
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        for (const {target: video, isIntersecting} of entries) {
          if (isIntersecting && video.preload === "none") video.preload = "metadata";
          if (!isIntersecting && !video.paused) video.pause();
        }
      }, {rootMargin: "0px", threshold: 0.01});
      videos.forEach((video) => observer.observe(video));
    }
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) videos.forEach((video) => video.pause());
    });
  }

  /* IMAGE READY / FADE-IN HANDLING */
  function applyImageReady(scope = document) {
    scope.querySelectorAll("img").forEach((img) => {
      if (img.closest(".wallPaper, .navLogo, .beNook, .wheel-card, .portfolio-logo, .gallery-page, .about-page")) {
        img.classList.remove("fade-img");
        img.classList.add("loaded");
        return;
      }

      img.classList.add("fade-img");

      if (img.complete) {
        img.classList.add("loaded");
      } else {
        img.addEventListener("load", () => img.classList.add("loaded"), {
          once: true,
        });
        img.addEventListener("error", () => img.classList.add("loaded"), {
          once: true,
        });
      }
    });
  }

  function observeVideoPreviews() {
    const videos = document.querySelectorAll("video[data-loop-preview]");
    if (!videos.length) return;

    if (
      !("IntersectionObserver" in window) ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      videos.forEach((video) => {
        video.controls = true;
      });
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      for (const { target: video, isIntersecting } of entries) {
        if (!isIntersecting) {
          video.pause();
        } else {
          video.play().catch((error) => {
            if (error.name !== "AbortError") video.controls = true;
          });
        }
      }
    });
    videos.forEach((video) => observer.observe(video));
  }

  /* HOMEPAGE IMAGE WHEEL */
  function startImageWheels() {
    const wheelRows = Array.from(document.querySelectorAll(".wheel-row"));
    if (
      !wheelRows.length ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;

    const supportsHover = window.matchMedia("(hover: hover)");

    const visibleRows = new Set();
    const wheelState = [];
    let animationId = null;
    let resizeTimer = null;
    let lastTime = performance.now();
    let lastWindowWidth = window.innerWidth;
    let scrollBoost = 1;

    const buildWheelTrack = (row) => {
      const track = row.querySelector(".wheel-track");
      if (!track) return null;

      track.querySelectorAll("[data-copy]").forEach((copy) => copy.remove());
      const originals = Array.from(track.children);
      if (!originals.length) return null;

      // Repeat just enough cards to cover the visible width after one full cycle.
      const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
      const cycleWidth = track.getBoundingClientRect().width + gap;
      if (!cycleWidth) return null;
      const extraCards =
        Math.ceil((row.clientWidth * originals.length) / cycleWidth) + 1;
      const fragment = document.createDocumentFragment();
      for (let i = 0; i < extraCards; i++) {
        const copy = originals[i % originals.length].cloneNode(true);
        copy.dataset.copy = "";
        copy.setAttribute("aria-hidden", "true");
        fragment.appendChild(copy);
      }
      track.appendChild(fragment);

      return { row, track, cycleWidth };
    };

    const initializeWheels = () => {
      wheelState.length = 0;

      wheelRows.forEach((row) => {
        const built = buildWheelTrack(row);
        if (!built) return;

        const speed = parseFloat(built.track.dataset.speed || "0.04");
        const direction = built.track.dataset.direction === "right" ? 1 : -1;
        const startOffset = direction === 1 ? -built.cycleWidth : 0;

        row.classList.add("is-animating");
        built.track.style.setProperty("--wheel-x", `${startOffset}px`);

        wheelState.push({
          row: built.row,
          track: built.track,
          cycleWidth: built.cycleWidth,
          speed,
          direction,
          offset: startOffset,
        });
      });
    };

    const animateWheels = (now) => {
      const delta = Math.min(now - lastTime, 32);
      lastTime = now;

      scrollBoost += (1 - scrollBoost) * 0.035;

      wheelState.forEach((item) => {
        if (!visibleRows.has(item.row)) return;
        const paused = document.hidden || (supportsHover.matches && item.row.matches(":hover, :focus-within"));
        const speed = paused ? 0 : item.speed * scrollBoost;
        const movement = item.direction * speed * delta;

        item.offset += movement;

        if (item.direction < 0 && item.offset <= -item.cycleWidth) {
          item.offset += item.cycleWidth;
        }

        if (item.direction > 0 && item.offset >= 0) {
          item.offset -= item.cycleWidth;
        }

        item.track.style.setProperty("--wheel-x", `${item.offset}px`);
      });

      animationId = requestAnimationFrame(animateWheels);
    };

    const restartWheels = () => {
      if (!active) return;
      if (!wheelState.length) initializeWheels();

      if (animationId) {
        cancelAnimationFrame(animationId);
      }

      lastTime = performance.now();
      animationId = requestAnimationFrame(animateWheels);
    };

    window.addEventListener(
      "wheel",
      () => {
        scrollBoost = 2.2;
      },
      { passive: true },
    );

    window.addEventListener(
      "resize",
      () => {
        clearTimeout(resizeTimer);

        resizeTimer = setTimeout(() => {
          const currentWidth = window.innerWidth;

          if (Math.abs(currentWidth - lastWindowWidth) < 40) return;

          lastWindowWidth = currentWidth;
          wheelState.length = 0;
          restartWheels();
        }, 450);
      },
      { passive: true },
    );

    let active = false;
    const updateVisibility = (visible) => {
      if (active === visible) return;
      active = visible;
      if (active) {
        restartWheels();
      } else {
        cancelAnimationFrame(animationId);
        animationId = null;
      }
    };
    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) visibleRows.add(entry.target);
          else visibleRows.delete(entry.target);
        }
        updateVisibility(visibleRows.size > 0);
      });
      wheelRows.forEach((row) => observer.observe(row));
    } else {
      wheelRows.forEach((row) => visibleRows.add(row));
      updateVisibility(true);
    }
  }

  function startSplash() {
    const splash = document.querySelector(".splash-screen");
    const video = splash.querySelector("video");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");

    // Play once per session (add ?splash=1 to preview it again), and never
    // for visitors who prefer reduced motion.
    let seen = false;
    try {
      seen = sessionStorage.getItem("bbg-splash-seen") === "1";
      sessionStorage.setItem("bbg-splash-seen", "1");
    } catch (error) {
      seen = false;
    }
    let forced = false;
    try {
      forced = sessionStorage.getItem("bbg-splash-force") === "1";
      sessionStorage.removeItem("bbg-splash-force");
    } catch (error) {}
    if (reduced.matches || (seen && !forced && !new URLSearchParams(location.search).has("splash"))) {
      splash.remove();
      document.dispatchEvent(new Event("splashcomplete"));
      return;
    }

    // Responsive cut: portrait phones, tablets, then desktop. Each variant
    // is framed for its screen and ends on the pirate-ship homepage
    // background, with a matching poster still behind it, so the splash
    // crossfades seamlessly into the page.
    const ratio = innerWidth / Math.max(1, innerHeight);
    const variant = ratio >= 1.25 ? "desktop" : ratio <= 0.78 ? "mobile" : "tablet";
    splash.classList.add("splash-" + variant);
    video.poster = assetURL(`img/splash-first-${variant}.jpg`);
    video.src = assetURL(`video/splash-${variant}.mp4?v=splash25`);
    let currentVariant = variant;
    addEventListener("resize", () => {
      if (!splash.isConnected) return;
      const r = innerWidth / Math.max(1, innerHeight);
      const next = r >= 1.25 ? "desktop" : r <= 0.78 ? "mobile" : "tablet";
      if (next === currentVariant) return;
      currentVariant = next;
      splash.className = splash.className.replace(/splash-(desktop|tablet|mobile)/, "splash-" + next);
      const t = video.currentTime;
      video.src = assetURL(`video/splash-${next}.mp4?v=splash25`);
      video.addEventListener("loadedmetadata", () => { video.currentTime = t; video.play().catch(() => {}); }, { once: true });
    });

    let timeout = setTimeout(dismiss, 25000);
    function dismiss() {
      if (!splash.isConnected) return;
      clearTimeout(timeout);
      reduced.removeEventListener("change", dismiss);
      video.pause();
      splash.remove();
      document.dispatchEvent(new Event("splashcomplete"));
    }

    // Touching the screen does not cancel the splash; only Escape
    // dismisses it early.
    reduced.addEventListener("change", dismiss);
    addEventListener("keydown", (event) => {
      if (event.key === "Escape") dismiss();
    });
    video.addEventListener("error", dismiss);
    video.addEventListener("ended", dismiss);

    // Split the title into letters for the staggered end-title animation.
    const title = splash.querySelector(".splash-title");
    title.querySelectorAll(".splash-title-main, .splash-title-sub").forEach((line) => {
      const text = line.textContent;
      line.textContent = "";
      [...text].forEach((char, index) => {
        const letter = document.createElement("span");
        letter.className = "splash-letter";
        letter.style.setProperty("--i", index);
        letter.textContent = char;
        line.append(letter);
      });
    });

    video.addEventListener("playing", () => {
      if (!splash.isConnected) return;
      // The animated "Blackbeard Graphics" title lands as the ship settles,
      // then the splash crossfades into the homepage a little sooner,
      // over the held final ship frame.
      const durationMs = Number.isFinite(video.duration) ? video.duration * 1000 : 18000;
      const titleDelay = Math.max(600, durationMs * 0.58);
      const fadeDelay = Math.max(titleDelay + 1500, durationMs * 0.87);
      setTimeout(() => {
        if (splash.isConnected) { title.classList.add("is-in"); splash.classList.add("is-ending"); }
      }, titleDelay);
      const fade = splash.animate([{ opacity: 1 }, { opacity: 0 }], {
        delay: fadeDelay,
        duration: 1200,
        fill: "forwards",
      });
      fade.startTime = document.timeline.currentTime;
      setTimeout(() => {
        if (splash.isConnected) document.dispatchEvent(new Event("splashreveal"));
      }, fadeDelay);
      clearTimeout(timeout);
      timeout = setTimeout(dismiss, fadeDelay + 1400);
    }, { once: true });

    video.play().catch(dismiss);
  }

  // Clicking the homepage button/logo always replays the splash, which
  // covers the page while it loads and hides any loading glitch.
  document.addEventListener("click", (event) => {
    const link = event.target.closest('a.portfolio-logo, a[href="/"]');
    if (!link) return;
    try {
      sessionStorage.setItem("bbg-splash-force", "1");
    } catch (error) {}
    if (location.pathname === "/" || location.pathname.endsWith("/index.html")) {
      event.preventDefault();
      location.href = "/";
    }
  });

  // Homepage headline styled and animated identically to the splash title:
  // Pirata One, muted gold, staggered letter flip-in with alternating tilt.
  (function initHeroTitle() {
    const heading = document.getElementById("outreach-title");
    if (!heading) return;
    // Same treatment for the three scene-note headings (scenes 2-4).
    document.querySelectorAll(".index-scene-note h2").forEach((noteHeading) => {
      const words = noteHeading.textContent.trim().split(/\s+/);
      noteHeading.setAttribute("aria-label", words.join(" "));
      noteHeading.textContent = "";
      noteHeading.classList.add("hero-anim", "scene-anim");
      let i = 0;
      words.forEach((word, wordIndex) => {
        const wordSpan = document.createElement("span");
        wordSpan.className = "hero-word";
        wordSpan.setAttribute("aria-hidden", "true");
        [...word].forEach((char) => {
          const letter = document.createElement("span");
          letter.className = "hero-letter";
          letter.style.setProperty("--i", i++);
          letter.textContent = char;
          wordSpan.append(letter);
        });
        noteHeading.append(wordSpan);
        if (wordIndex < words.length - 1) noteHeading.append(document.createTextNode(" "));
      });
    });
    const words = heading.textContent.trim().split(/\s+/);
    heading.textContent = "";
    heading.classList.add("hero-anim");
    let index = 0;
    words.forEach((word, wordIndex) => {
      const wordSpan = document.createElement("span");
      wordSpan.className = "hero-word";
      [...word].forEach((char) => {
        const letter = document.createElement("span");
        letter.className = "hero-letter";
        letter.style.setProperty("--i", index++);
        letter.textContent = char;
        wordSpan.append(letter);
      });
      heading.append(wordSpan);
      if (wordIndex < words.length - 1) heading.append(document.createTextNode(" "));
    });
    const reveal = () => heading.classList.add("is-in");
    if (document.querySelector(".splash-screen")) {
      document.addEventListener("splashreveal", reveal, { once: true });
      document.addEventListener("splashcomplete", reveal, { once: true });
      setTimeout(reveal, 14000);
    } else {
      requestAnimationFrame(reveal);
    }
  })();

  function initGalleryPreview() {
    const gallery = document.querySelector(".wheels-section");
    const preview = document.querySelector(".hold-photo-preview");
    const previewImage = preview.querySelector("img");
    let heldPointer = null;
    let holdTimer;

    function closeGalleryPreview() {
      clearTimeout(holdTimer);
      heldPointer = null;
      preview.hidden = true;
    }

    gallery.addEventListener("pointerdown", (event) => {
      const image = event.target.closest(".wheel-card")?.querySelector("img");
      if (
        !image ||
        event.button !== 0 ||
        !event.isPrimary ||
        heldPointer !== null
      )
        return;

      gallery.setPointerCapture(event.pointerId);
      heldPointer = event.pointerId;
      holdTimer = setTimeout(() => {
        previewImage.src = image.src;
        preview.hidden = false;
      }, 1000);
    });

    for (const eventName of [
      "pointerup",
      "pointercancel",
      "lostpointercapture",
    ]) {
      gallery.addEventListener(eventName, (event) => {
        if (heldPointer === event.pointerId) closeGalleryPreview();
      });
    }

    gallery.addEventListener("dragstart", (event) => event.preventDefault());
    window.addEventListener("blur", closeGalleryPreview);
  }

  function initVoyage(createVoyage) {
    const voyage = document.getElementById("voyage");
    const shots = Array.from(voyage.querySelectorAll("video"));
    const cue = voyage.querySelector(".voyage-cue");
    const stage = voyage.querySelector(".voyage-stage");
    const outreach = voyage.querySelector(".index-outreach");
    const sceneNotes = Array.from(voyage.querySelectorAll(".index-scene-note"));
    const isIndex = document.body.classList.contains("index-page");
    const phone = matchMedia("(orientation: portrait)");
    const crest = voyage.querySelector(".voyage-crest");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const last = shots.length - 1;
    const duration = 1050;

    const clamp = (value) => Math.max(0, Math.min(1, value));
    const ease = (value) => value * value * (3 - 2 * value);
    function updateOutreach() {
      if (!outreach) return;
      const opacity = 1 - ease(clamp(position / 0.48));
      outreach.style.setProperty("--index-copy-opacity", opacity);
      outreach.style.setProperty(
        "--index-copy-offset",
        (opacity - 1) * 18 + "px",
      );
      outreach.classList.toggle("is-visible", opacity > 0.01);
    }
    function updateSceneNotes() {
      if (!isIndex) return;
      sceneNotes.forEach((note) => {
        const local = position - Number(note.dataset.scene);
        const reveal = ease(clamp(1 + local / 0.48));
        const fade = ease(clamp(1 - local / 0.48));
        const opacity = reveal * fade;
        const maskEnd = clamp(opacity * 1.15);
        const maskStart = clamp(maskEnd - 0.15);
        note.style.setProperty("--scene-opacity", String(opacity));
        note.style.setProperty(
          "--scene-offset",
          20 * (1 - reveal) + 16 * (1 - fade) + "px",
        );
        note.style.setProperty(
          "--scene-blur",
          (1 - reveal) * 14 + (1 - fade) * 8 + "px",
        );
        note.style.setProperty("--scene-mask-start", maskStart * 100 + "%");
        note.style.setProperty("--scene-mask-end", maskEnd * 100 + "%");
        note.classList.toggle("is-visible", opacity > 0.01);
        note.classList.toggle("is-entering", local < -0.05 && opacity > 0.01);
        note.classList.toggle("is-settled", Math.abs(local) <= 0.05);
        note.classList.toggle("is-leaving", local > 0.05 && opacity > 0.01);
        note.style.setProperty("--scene-local", String(local));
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
      createVoyage(stage, fallback)
        .then((renderer) => {
          live = renderer;
          loading = false;
          schedule();
        })
        .catch(fallback);
    }

    let target = 0;
    let position = 0;
    let previous = 0;
    let introPlaying = Boolean(document.querySelector(".splash-screen"));
    function resumeVoyage() {
      introPlaying = false;
      schedule();
    }
    if (introPlaying) {
      document.addEventListener("splashreveal", resumeVoyage, { once: true });
      document.addEventListener("splashcomplete", resumeVoyage, { once: true });
    }
    let pending = false;
    let failed = false;
    let restarting = false;
    let transition = null;

    function schedule() {
      if (pending || document.hidden || reduced.matches || failed || restarting)
        return;
      pending = true;
      requestAnimationFrame(draw);
    }

    // Each shot has its own horizon and framing. Hold the island wide throughout.
    const cameras = [
      { x: 0.5, y: 0.46, start: 1, end: 1.018 },
      { x: 0.5, y: 0.17, start: 1, end: 1 },
      { x: 0.5, y: 0.51, start: 1, end: 1 },
      { x: 0.5, y: 0.5, start: 1, end: 1 },
    ];

    function frameShot(index, amount) {
      const shot = shots[index];
      const camera = cameras[index];
      const zoom = camera.start + (camera.end - camera.start) * amount;
      const focusY = index === 1 && phone.matches ? 0.36 : camera.y;
      shot.style.setProperty(
        "--focus",
        camera.x * 100 + "% " + focusY * 100 + "%",
      );
      shot.style.setProperty("--zoom", "scale(" + zoom + ")");
    }

    // The new shot rises from the bottom. Use the same edge for the reveal and rim.
    function waveMask(index, progress, now) {
      const camera = live ? { x: 0.5, y: 0.5, start: 1 } : cameras[index];
      const phase = now / 850;
      const amplitude = Math.min(0.065, (0.09 * innerWidth) / innerHeight);
      const rim = 160 / innerHeight;
      const edge = [];
      const upper = [];
      const lower = [];
      for (let point = 0; point <= 96; point++) {
        const x = point / 96;
        const wave =
          Math.sin(x * 8 + phase) * 0.66 +
          Math.sin(x * 15 - phase * 1.4) * 0.25 +
          Math.sin(x * 29 + phase * 2) * 0.09;
        const y =
          1 - progress + amplitude * wave * Math.sin(Math.PI * progress);
        // Undo the incoming camera zoom so the rim stays on the cut.
        const localY = camera.y + (y - camera.y) / camera.start;
        const localX = camera.x + (x - camera.x) / camera.start;
        edge.push(localX * 100 + "% " + localY * 100 + "%");
        upper.push(x * 100 + "% " + (y * 100 - rim) + "%");
        lower.push(x * 100 + "% " + y * 100 + "%");
      }
      crest.style.setProperty(
        "--wave-mask",
        "polygon(" + upper.concat(lower.reverse()).join(",") + ")",
      );
      return "polygon(0% 100%," + edge.join(",") + ",100% 100%)";
    }

    function load(index) {
      const shot = shots[index];
      if (!shot) return;
      const src =
        phone.matches && shot.dataset.phoneSrc
          ? shot.dataset.phoneSrc
          : shot.dataset.src;
      if (shot.getAttribute("src") !== src) {
        const time = shot.currentTime;
        shot.preload = "auto";
        shot.src = src;
        if (time > 0) shot.currentTime = time;
      }
    }

    function play(shot) {
      if (shot.paused)
        shot.play().catch(() => {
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
            shot.style.setProperty(
              "--wave-mask",
              incoming ? waveMask(i, reveal, now) : "none",
            );
            shot.classList.add("is-visible");
          } else {
            shot.classList.remove("is-visible");
            if (!shot.paused) shot.pause();
          }
        });
      }
    }

    function draw(now) {
      pending = false;
      if (document.hidden || reduced.matches || failed || restarting) return;
      const elapsed = Math.max(0, Math.min(50, now - previous));
      previous = now;
      if (transition) {
        const progress = clamp((now - transition.start) / duration);
        position = transition.from + (target - transition.from) * progress;
        if (progress === 1) {
          position = target;
          transition = null;
        }
      }
      updateOutreach();
      updateSceneNotes();

      const index = Math.min(shots.length - 1, Math.floor(position));
      const local = position - index;
      const reveal = ease(local);
      if (live) {
        const edge = index < shots.length - 1 ? reveal : 0;
        crest.hidden = !edge;
        try {
          live.paint(
            index,
            edge,
            elapsed,
            edge ? waveMask(index + 1, edge, now) : "",
          );
        } catch {
          fallback();
        }
      } else if (!loading) {
        drawClips(index, local, reveal, now);
      }

      const end = position === last && !transition;
      cue.hidden = Boolean(transition);
      if (cue.classList.contains("restart") !== end) {
        cue.classList.toggle("restart", end);
        cue.setAttribute("aria-label", end ? "Back to top" : "Next scene");
      }
      // Prime the ship behind the opaque intro, then animate it from
      // the first frame of the homepage fade, including on slower GPUs.
      if (live && introPlaying) return;
      if (live || transition) schedule();
    }

    // A gesture selects a destination. Neither distance nor wheel momentum
    // controls how far the reveal progresses.
    function active() {
      return (
        !failed && !reduced.matches && !document.querySelector(".splash-screen")
      );
    }

    function advance(direction) {
      if (!active() || transition || restarting || loading) return;
      const next = position + direction;
      if (next < 0 || next > last) return;
      if (!live) load(next);
      target = next;
      transition = { from: position, start: performance.now() };
      schedule();
    }

    let wheelTime = -Infinity;
    let wheelDelta = 0;
    let consumed = false;
    addEventListener(
      "wheel",
      (event) => {
        if (
          !active() ||
          event.ctrlKey ||
          event.target.closest?.("header") ||
          Math.abs(event.deltaX) > Math.abs(event.deltaY)
        )
          return;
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
      },
      { passive: false },
    );

    let touch;
    addEventListener(
      "touchstart",
      (event) => {
        touch =
          active() && !transition && !event.target.closest?.("header") && event.touches.length === 1
            ? event.touches[0]
            : null;
      },
      { passive: true },
    );
    addEventListener("touchcancel", () => {
      touch = null;
    });
    addEventListener(
      "touchend",
      (event) => {
        if (!touch) return;
        const end = event.changedTouches[0];
        const dy = touch.clientY - end.clientY;
        const dx = touch.clientX - end.clientX;
        touch = null;
        if (Math.abs(dy) > Math.max(28, Math.abs(dx))) advance(Math.sign(dy));
      },
      { passive: true },
    );

    addEventListener("keydown", (event) => {
      if (!active() || event.ctrlKey || event.metaKey || event.altKey || event.target.closest?.("header, input, textarea, select, dialog")) return;
      if (event.key === " " && event.target.closest("button, a")) return;
      const key = event.key;
      const forward =
        key === "ArrowDown" ||
        key === "PageDown" ||
        (key === " " && !event.shiftKey);
      const back =
        key === "ArrowUp" ||
        key === "PageUp" ||
        (key === " " && event.shiftKey);
      if (!forward && !back) return;
      event.preventDefault();
      if (!event.repeat) advance(forward ? 1 : -1);
    });

    function updateMode() {
      voyage.classList.toggle("playing", !failed && !reduced.matches);
      if (failed || reduced.matches) {
        transition = null;
        position = target = 0;
        updateOutreach();
        updateSceneNotes();
      }
      if (failed || reduced.matches || document.hidden) {
        shots.forEach((shot) => shot.pause());
        return;
      }
      if (useLive && !loading && !live) startLive();
      schedule();
    }

    function restartIndex() {
      if (restarting) return;
      restarting = true;
      const duration = reduced.matches ? 0 : 450;
      const fadeOut = stage.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration,
        easing: "ease-in",
        fill: "forwards",
      });
      fadeOut.onfinish = () => {
        fadeOut.cancel();
        position = 0;
        target = 0;
        previous = performance.now();
        if (!useLive)
          shots.forEach((shot, index) => {
            shot.style.setProperty("--wave-mask", "none");
            shot.classList.toggle("is-visible", index === 0);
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

        const fadeIn = stage.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: reduced.matches ? 0 : 550,
          easing: "ease-out",
        });
        fadeIn.onfinish = () => {
          restarting = false;
          schedule();
        };
      };
    }

    shots.forEach((shot) => {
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
      shots.forEach((shot) => {
        if (shot.classList.contains("is-visible")) play(shot);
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
  }

  function initStorm(createStorm) {
    const stage = document.querySelector(".storm-sea");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let paint,
      frame,
      previous,
      loading = false;
    let seconds = 0;

    function draw(now) {
      if (previous !== undefined)
        seconds += Math.min(now - previous, 50) / 1000;
      previous = now;
      paint(seconds);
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
          paint = await createStorm(canvas);
        } catch {
          // The CSS poster stays visible on unsupported hardware or failed loads.
          return;
        } finally {
          loading = false;
        }
        if (reduced.matches || document.hidden) return;
      }
      stage.append(canvas);
      frame = requestAnimationFrame(draw);
    }

    const canvas = document.createElement("canvas");
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      cancelAnimationFrame(frame);
      canvas.remove();
      paint = null;
    });
    canvas.addEventListener("webglcontextrestored", update);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    update();
  }

  function createRenderer() {
    // Dead Reckoning • WebGL 2 renderer for the homepage and open sea.
    const common = `#version 300 es
precision highp float;
precision highp int;
uniform float T,flash,frameRatio,shipScale;
uniform int shot;
uniform vec4 R;
uniform sampler2D plate,weather,clouds;
uniform vec2 screen;
float sat(float k){return clamp(k,0.,1.);}
float sq(float x){return x*x;}
float spot(vec2 p,vec2 rad){p/=rad;return exp(-dot(p,p));}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec2 turn(vec2 p,vec2 center,float angle){
 vec2 ax=vec2(frameRatio,1.);
 return (rot(angle)*((p-center)*ax))/ax+center;
}
vec2 uv(vec2 xy){return (xy-.5)*R.zw+R.xy;}
vec4 screenPos(vec2 p){return vec4(2.*((p-R.xy)/R.zw)*vec2(1,-1),0.,1.);}
float hash(float id){return fract(sin(mod(id,899.3)*14.57)*16519.39);}
// Carry the sea's blue-green midtones into the clouds. Let the
// highlights approach the neutral silver of the breaking foam.
vec3 gradeSky(vec3 bank){
 float l=dot(bank,vec3(.2126,.7152,.0722));
 vec3 tint=mix(vec3(.59,.87,.93),vec3(.96,1.,1.02),smoothstep(.16,.89,l));
 return mix(vec3(l),bank,.54)*tint;
}
// World coordinates are shared by the rocks, reflected rays and spray.
vec2 coveSize(){return vec2(1.02,.99*min(1.,R.w));}
const vec2 coveAnchor=vec2(-.01,.685);
const vec2 coveShore=vec2(0.,.916);
const vec2 cave=vec2(.54,.839);
const vec2 lens=vec2(.501,.162);
const vec2 nearLamp=vec2(.526,.212);
vec2 covePoint(vec2 u){return coveAnchor+coveSize()*(u-coveShore);}
vec2 lampUV(vec2 p){return lens+(p-nearLamp)/vec2(.904,.804);}
float shelf(vec2 uv){
 // Taper both sides of the rock foundation below the palms.
 float edge=abs(uv.x-.5)-.483-.12*(uv.y-.82)+.002*sin(uv.y*95.)+.001*sin(uv.y*217.);
 return 1.-smoothstep(-.004,.004,edge);
}
float sweep(){return .62+T*.78539816;}
vec2 coveUV(vec2 p){return coveShore+(p-coveAnchor)/coveSize();}

float cavePulse(){
 return .88+.11*sin(7.93*T)+.07*sin(16.4*T+sin(T*3.7))+.04*sin(31.*T);
}
float setPhase(float j){
 return j*2.39996+(shot==2?1.8+.61*j:0.);
}
float coast(){return shot==0?.735:shot==2?.685:.764;}
`;
    // A single wind-driven sky behind every silhouette. Only the narrow
    // join between the ends of the panorama needs a feathered overlap.
    const cloudMotion = `
uniform sampler2D lightning;
vec3 cloudBank(float phase,float v,vec2 dx,vec2 dy){
 float x=mod(phase,.88);
 vec3 bank=textureGrad(clouds,vec2(x,v),dx,dy).rgb;
 if(x<.12){
  vec3 tail=textureGrad(clouds,vec2(x+.88,v),dx,dy).rgb;
  bank=mix(tail,bank,smoothstep(0.,.12,x));
 }
 return bank;
}
vec3 stormSky(float horizon){
 vec2 view=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y)/screen;
 float height=clamp(horizon,.38,.85);
 float y=clamp(view.y/height,0.,1.);
 float aspect=screen.x/(screen.y*height*1.5);
 vec2 span=min(vec2(1.),vec2(aspect,1./aspect));
 float v=.57+(y-.57)*span.y;
 // Sample two independent translations. A velocity gradient in the
 // texture coordinates would shear the clouds over a long visit.
 float offset=shot==3?.13:shot==2?.08:shot==1?.28:shot==5?.16:.0;
 float origin=.48+(view.x-.5)*span.x*.86+offset;
 vec2 dx=vec2(.86*span.x/screen.x,0.);
 vec2 dy=vec2(0.,span.y/(height*screen.y));
 vec3 bank=cloudBank(origin+T*.009,v,dx,dy);
 if(v>.68){
  vec3 low=cloudBank(origin+T*.015,v,dx,dy);
  bank=mix(bank,low,smoothstep(.68,.85,v));
 }
 vec3 sky=gradeSky(bank);
 sky=mix(sky,vec3(.20,.307,.338),.78*smoothstep(.78,1.,y));
 if(flash>.001){
  float storm=T+(shot==5?0.:float(shot)*1.17);
  float event=floor(storm/7.89);
  float center=shot==3?.22:shot==2?.69:shot==5?.34:.78;
  center+=.052*sin(4.1*event+float(shot));
  float size=min(.91*height*screen.y,2.42*min(center,1.-center)*screen.x);
  vec2 q=(view-vec2(center,height*.11))*screen/size;
  q.x*=mod(event,2.)<1.?1.:-1.;
  float core=texture(lightning,clamp(q+vec2(.5,0.),0.,1.)).r;
  float halo=spot(q-vec2(0.,.26),vec2(.42,.37));
  sky+=vec3(.74,.91,1.)*flash*(.068+(.15+.64*bank.g)*halo+2.05*core);
 }
 return sky;
}
`;
    const backgroundV =
      common +
      `
layout(location=0) in vec2 a;
out vec2 st;
out vec2 world;
void main(){
 vec2 p=uv(a);
 st=p; world=p;gl_Position=vec4((a-.5)*vec2(2.,-2.),0.,1.);
}
`;
    // The hull and spray must agree about the waterline, even during a resize.
    const hull = `
vec2 shipAt(vec2 p,float t){
 float roll=.036*sin(1.96*t+.73)+.019*sin(2.54*t);
 float dip=.015*sin(2.19*t)+.008*sin(3.33*t+.2);
 vec2 pivot=vec2(.483,.735);
 return turn(mix(pivot,p,shipScale),pivot,roll)+vec2(.008*sin(1.2*t),dip);
}
`;
    const figureV =
      common +
      hull +
      `
layout(location=0) in vec2 a;
out vec2 st;
out vec2 world;
void main(){
 vec2 p=a;
 st=p;
 // Pin the hoist to the mast. The free end carries the full ripple.
 float freeEdge=1.-smoothstep(.382,.449,p.x);
 float cloth=freeEdge*(1.-smoothstep(.189,.199,p.y));
 p.y+=cloth*(.008*sin(p.x*132.+T*9.)+.002*sin(p.x*199.+T*13.));
 p=shipAt(p,T);
 world=p;gl_Position=screenPos(p);
}
`;
    const photoF =
      common + cloudMotion +
      `
in vec2 st;
in vec2 world;
uniform int layer;
out vec4 color;
uniform sampler2D watch;
float cutout(vec2 uv,float a){
 return smoothstep(.18,.93,a)*step(0.,uv.y)*step(uv.y,1.)*step(0.,uv.x)*step(uv.x,1.);
}
// Keep large fracture planes. Rain fills the shallow pits, darkening
// diffuse stone while exposed ledges pick up the broad sky reflection.
vec3 wetGranite(vec3 base,vec3 smoothRock,vec2 uv){
 vec3 body=mix(base,smoothRock,.39);
 float exposed=dot(smoothRock,vec3(.2,.68,.12));
 float ledge=smoothstep(.27,.84,exposed);
 float channel=textureLod(weather,uv*vec2(3.7,.47),1.8).g;
 float flow=textureLod(weather,uv*vec2(3.7,1.54)-vec2(0.,T*.28),1.6).r;
 float film=smoothstep(.49,.79,channel)*smoothstep(.22,.76,flow);
 vec3 stone=body*vec3(.43,.53,.61)*(.72+.38*exposed);
 vec3 sheen=vec3(.49,.71,.82)*(.38*ledge*ledge+.26*film*ledge);
 stone*=1.-.24*smoothstep(.61,.72,uv.y+.042*(channel-.5));
 return stone*(1.+flash*.71)+sheen*(1.+flash*.34);
}
vec3 lighthouse(vec3 sky,vec2 p){
 vec2 uv=lampUV(p);
 vec4 stone=texture(watch,clamp(uv,0.,1.));
 float mask=cutout(uv,stone.a)*shelf(uv);
 vec3 broad=textureLod(watch,clamp(uv,0.,1.),2.5).rgb;
 float warm=smoothstep(.08,.25,stone.r-stone.b);
 vec3 rock=mix(wetGranite(stone.rgb,broad,uv),stone.rgb,warm);
 vec2 l=(p-nearLamp)*vec2(1.777,1.);
 float phase=sweep();
 float front=sin(phase),side=cos(phase);
 float d=l.x*sign(side);
 float reach=1.76*abs(side)+.012;
 float h=sat(d/reach);
 float axis=l.y-.143*front*h;
 float radius=.022+(.118+.048*front)*h;
 float cone=exp(-sq(axis/radius)*1.95)+.19*exp(-sq(axis/(radius*2.8)));
 float fog=textureLod(weather,p*vec2(.8,.51)+vec2(.024*T,0.),3.).r;
 float beam=cone*pow(1.-h,1.52)*smoothstep(.005,.08,d)*(.68+.54*fog);
 float glare=pow(max(front,0.),26.);
 float glass=spot(l,vec2(.056,.037));
 rock+=vec3(1.,.52,.13)*glass*(.38+.44*front);
 vec3 c=mix(sky,mix(rock,vec3(.22,.32,.37),.05),mask);
 vec3 gold=vec3(1.,.714,.387);
 c+=gold*beam*(.74+.47*front)*(1.-mask*step(front,0.));
 c+=gold*spot(l,vec2(.103,.073))*(.31+.93*glare);
 c+=vec3(.62,.46,.22)*glare*spot(l,vec2(.39,.006));
 return c;
}
// Turbulent updraft inside the cave. The fire and reflected
// highlights share the same energy envelope.
vec3 caveLight(vec2 u){
 vec2 q=(u-cave)*vec2(3.55,-1.46);
 float pulse=cavePulse();
 vec3 amber=vec3(1.,.31,.056);
 vec3 glow=amber*spot(q-vec2(0.,.045),vec2(.128,.145))*.39*pulse;
 if(abs(q.x)>.16||q.y<-.045||q.y>.29)return glow;
 vec2 flow=vec2(q.x+.22*q.y,q.y);
 vec2 a=textureLod(weather,flow*vec2(3.8,1.9)-vec2(.09,.29)*T,1.).rg;
 vec2 b=textureLod(weather,flow*vec2(8.7,4.2)+.12*a-vec2(.15,.59)*T,1.).gb;
 float plume=abs(flow.x+.032*(a.x-.5)+.009*sin(62.*q.y-7.*T));
 float fuel=.116*pulse-1.51*plume-.84*q.y+.114*(a.y-.5)+.066*(b.x-.5);
 float heat=smoothstep(-.016,.056,fuel)*smoothstep(-.022,.012,q.y);
 vec3 flame=mix(vec3(1.,.23,.012),vec3(1.3,.98,.59),heat*heat)*heat;
 float soot=spot(flow-vec2(0.,.16),vec2(.047,.088))*a.x*b.y;
 return glow+flame+vec3(.25,.21,.17)*soot;
}
void main(){
 vec2 p=st;
 vec2 u=shot==2?coveUV(p):p;
 // Only the windblown crowns move. Leave the masonry and granite rigid.
 vec2 sampleUV=u;
 if(shot==2){
   float palms=spot(u-vec2(.432,.126),vec2(.068,.054))+
               spot(u-vec2(.68,.345),vec2(.056,.075));
   sampleUV.x+=.0028*palms*sin(T*3.14+u.x*67.+u.y*9.);
 }
 vec4 image=texture(plate,clamp(sampleUV,0.,1.));
 vec3 c=image.rgb;
 float alpha=1.;
 if(layer==1){
  // The ship mip chain was filtered with premultiplied coverage.
  alpha=image.a;
  c/=max(alpha,.00392);
  c*=1.17+.12*flash;
 }else{
  float horizon=.5+(coast()-R.y)/R.w;
  vec3 sky=stormSky(horizon);
  if(shot==2||shot==3)sky*=vec3(.64,.74,.81);
  if(shot==2){
   float alphaRock=cutout(sampleUV,image.a);
   // Moonlight filtered by the moving cloud bank, behind the matte.
   float portrait=1.-smoothstep(.52,.95,R.z);
   vec2 moonPos=vec2(mix(.914,.731,portrait),mix(.242,.112,portrait));
   vec2 lunar=(u-moonPos)*vec2(1.83/min(1.,R.w),1.);
   float d=length(lunar);
   float clouds=smoothstep(.07,.36,sky.g);
   float haze=exp(-sq(d/.126));
   float disc=1.-smoothstep(.033,.036,d);
   float maria=textureLod(weather,lunar*4.8,2.).g;
   sky+=vec3(.8,.89,.97)*(.32*haze+.22*exp(-sq(d/.051)))*(.68+.32*clouds);
   sky=mix(sky,vec3(.92,.958,1.)*(.77+.28*maria),disc*(.72+.25*clouds));
   // Slick stone reflects the sky on its upward-facing planes.
   float ledge=smoothstep(.18,.63,c.g);
   float rain=textureLod(weather,u*vec2(5.8,1.4)-vec2(0.,T*.21),1.).r;
   vec3 rock=c*vec3(.82,.92,1.)*(.96+.82*flash);
   rock+=vec3(.17,.24,.29)*ledge*ledge*rain;
   float gust=textureLod(weather,u*vec2(1.48,2.4)+vec2(.047*T,0.),1.).g;
   float whorl=textureLod(weather,u*vec2(3.4,5.1)+vec2(.071*T,.033*T),1.).r;
   float fog=smoothstep(.29,.79,.67*gust+.33*whorl);
   float bank=spot(u-vec2(.853,.69),vec2(.175,.185))
             +spot(u-vec2(.205,.554),vec2(.104,.115));
   float distanceFog=smoothstep(.654,1.,u.x);
   rock=mix(rock,vec3(.32,.434,.5)*(.86+flash),
       min(.87,.54*distanceFog+bank*(.08+.39*fog)));
   // Reverse view from sea: fire on the threshold, chest and hoard farther in.
   float pulse=cavePulse();
   vec2 throat=(u-cave)*vec2(3.55,1.46);
   float bounce=spot(throat+vec2(0.,.054),vec2(.256,.157));
   vec3 amber=vec3(1.,.408,.081);
   rock+=amber*bounce*pulse*(c.g+.048);
   float vault=spot(u-vec2(.573,.83),vec2(.036,.034));
   float gold=smoothstep(.015,.14,c.r-c.b);
   float glint=textureLod(weather,u*vec2(46.,26.)+vec2(.29,.37)*T,0.).r;
   rock+=vault*(c*(1.22+1.02*pulse)+amber*gold*(.16+.69*glint)*pulse);
   float lamps=spot(u-vec2(.411,.776),vec2(.015,.024))
              +spot(u-vec2(.624,.78),vec2(.016,.026));
   rock+=amber*lamps*(.17+.039*sin(T*8.5+u.x*42.)+.024*sin(T*14.3));
   rock+=caveLight(cave+1.7*(u-cave));
   float smoke=spot(throat+vec2(.018+.04*(gust-.5),.123),vec2(.058,.107));
   float wisp=textureLod(weather,throat*vec2(5.,2.)+vec2(.035,.32)*T,1.).g;
   rock+=vec3(.22,.16,.118)*smoke*wisp*wisp;
   c=mix(sky,rock,alphaRock);
  }else if(shot==3){
   c=lighthouse(sky,p);
  }else c=sky;
 }
 c*=1.+.11*(1.-smoothstep(.0,.52,c.g));
 color=vec4(c,alpha);
}`;
    // A separate sky pass keeps the open sea independent of every voyage plate.
    const stormF = common + cloudMotion + `
out vec4 color;
void main(){
 vec3 sky=stormSky(.5+(.764-R.y)/R.w);
 color=vec4(shot==1?sky*vec3(.64,.74,.81):sky,1.);
}`;
    // Render the captain after the complete ocean. Coordinates below are in
    // the native 1536 x 1024 artwork so joint pivots never depend on viewport.
    const captainF = common + `
uniform sampler2D joints,lids,deck;
// Sample one sharp jaw position per pixel. The lower teeth and chin
// move together below the bite line while the upper teeth stay fixed.
vec2 jawPosition(vec2 p){
 float x=(p.x-825.)/43.;
 float bite=313.2-2.2*x*x;
 float weight=(1.-smoothstep(.48,1.24,abs(x)))*smoothstep(bite-1.3,bite+4.,p.y)
             *(1.-smoothstep(329.,380.,p.y));
 float phase=T*.78539816;
 float strain=.5-.5*cos(3.*phase+.38*sin(phase));
 float opening=2.15*strain*strain+.32*sin(5.*phase);
 return p-vec2(0.,opening*weight);
}
uniform vec3 pose;
uniform vec4 vessel; // roll, heave, lateral shift, crew counterbalance
out vec4 color;
const vec2 extent=vec2(1536.,1024.);
vec4 sampleActor(vec2 p){
 // Explicit LOD keeps seams and subpixel strands from picking up
 // distant mip levels at the edges of the moving joint masks.
 float lod=max(0.,log2(extent.y/min(.942*screen.y,1.16*screen.x)));
 vec4 part=textureLod(plate,clamp(p/extent,0.,1.),lod);
 part.a*=step(0.,p.y)*step(0.,p.x)*step(p.x,extent.x);
 return part;
}
vec3 blink(vec3 face,vec2 p){
 bool left=p.x<823.;
 vec2 e=p-(left?vec2(778.,212.):vec2(870.,211.));
 float x=e.x/24.;
 float weight=1.-smoothstep(.76,1.1,length(vec2(x,e.y/13.)));
 if(weight<=0.||pose.z<=0.)return face;
 // Follow the actual lid margins. The upper lid covers the iris on
 // descent, while the lower lid rises just slightly to meet the lashes.
 float arch=max(0.,1.-x*x);
 float closed=3.8*arch;
 float top=mix(-6.*arch,closed,pose.z);
 float bottom=mix(6.5*arch,closed,pose.z);
 float opening=smoothstep(top-1.,top+1.,e.y)*(1.-smoothstep(bottom-1.,bottom+1.,e.y));
 float margin=e.y<.5*(top+bottom)?top:bottom;
 vec2 uv=(e+vec2(0.,closed-margin))/vec2(280.,136.);
 uv+=vec2(left?.348:.683,.433);
 vec3 lid=texture(lids,uv).rgb;
 return mix(face,lid,weight*smoothstep(0.,.34,pose.z)*(1.-opening*(1.-smoothstep(.86,.99,pose.z))));
}
void main(){
 vec2 view=vec2(gl_FragCoord.x,screen.y-gl_FragCoord.y);
 // Project the entire deck into the same moving frame as the helm.
 // The horizon and water stay in world space. Overscan the deck to
 // keep the frame covered throughout the roll on ultrawide screens.
 float size=min(.942*screen.y,1.16*screen.x);
 vec2 pivot=screen*vec2(.5,.72);
 vec2 local=pivot+rot(vessel.x)*(view-pivot-size*vessel.zy);
 vec2 p=(local-vec2(.5*screen.x,screen.y))*extent.y/size+vec2(792.,944.);
 float ratio=screen.x/screen.y;
 float overscan=1.08+.068*ratio;
 float deckWidth=max(screen.x+.14*screen.y,screen.y*frameRatio*1.08);
 vec2 d=vec2((local.x-.5*screen.x)/deckWidth+.5,
             (local.y-.5*screen.y)/(screen.y*overscan)+.5);
 // Preserve the lantern in the tighter portrait framing.
 d.x-=max(0.,.5-.5*screen.x/deckWidth-.036);
 vec4 rail=texture(deck,d);
 float flame=.82+.11*sin(7.2*T)+.07*sin(13.5*T+.8);
 rail.rgb*=.68+.3*flash+vec3(.18,.08,.025)*flame;
 float glow=spot(d-vec2(.083,.45),vec2(.053,.091))*flame;
 rail.rgb+=vec3(1.,.55,.13)*glow*.31;
 rail.a=max(rail.a,glow*.25);


 // The helm and both grips turn as one solid assembly. The head braces
 // about the neck, independently of the coat and the wheel.
 vec2 hub=vec2(792.,1184.);
 vec2 neck=vec2(811.,379.);
 vec2 grip=hub+rot(pose.x)*(p-hub);
 // The crew leans against the roll while the wheel remains on its axle.
 p=hub+rot(vessel.w)*(p-hub);
 vec2 brace=vec2(3.8*sin(T*2.4),4.5*sin(T*3.4));
 vec2 head=neck+rot(pose.y+.34*vessel.w)*(p-neck-brace);
 float tip=(1.-smoothstep(405.,704.,head.x))*smoothstep(194.,262.,head.y);
 float gust=sin(T*5.2+head.x*.021)+.42*sin(T*8.1+head.x*.053);
 head.y+=tip*gust*8.;
 vec2 rest=texture(joints,p/extent).rg;
 float hand=texture(joints,grip/extent).r;
 float skull=texture(joints,head/extent).g;
 // Reveal the sea behind moving outlines. At internal seams the
 // adjacent stationary cloth extends underneath the moving parts.
 vec2 back=p;
 if(rest.r>hand)back+=normalize(grip-p+vec2(.0001))*min(33.,length(grip-p)+3.);
 if(rest.g>skull)back+=normalize(head-p+vec2(.0001))*min(17.,length(head-p)+2.);
 vec4 base=sampleActor(back);
 vec4 face=sampleActor(jawPosition(head));
 face.rgb=blink(face.rgb,head);
 vec4 c=mix(mix(base,face,skull),sampleActor(grip),hand);

 float rim=.5+.5*sin(3.1*T+.4*sin(6.2*T));
 c.rgb*=vec3(.65,.737,.818)+vec3(.096,.05,.012)*rim*(1.-p.x/extent.x);
 c.rgb+=flash*vec3(.31,.48,.69)*(.13+.87*c.b)*(.26+p.x/extent.x);
 float a=c.a+rail.a*(1.-c.a);
 color=vec4((c.rgb*c.a+rail.rgb*rail.a*(1.-c.a))/max(a,.0001),a);
}`;
    const seaV =
      common +
      `
layout(location=0) in vec2 a;
out vec3 P;
out vec3 N;
out vec2 breaking;
out vec2 proj;
uniform vec2 cells;
void main(){
 // Filter waves by phase change across a projected cell before they alias.
 float span=R.y+.5*R.w-coast()+.43;
 float inv=.075+span*a.y*(.4+.6*a.y);
 float d=5.1/inv;
 float slope=(uv(a).x-.5)*1.777*1.18;
 vec2 point=vec2(slope*d,d);
 float dx=d*R.z*1.777*1.18/cells.x;
 float dz=d*span*(.4+1.2*a.y)/(inv*cells.y);
 float H=0.,compression=0.,wake=0.;
 vec2 grad=vec2(0.),push=vec2(0.);
 // Cross seas with deep-water dispersion and staggered wavelengths.
 for(int i=0;i<16;i++){
  float j=float(i);
  float angle=sin(j*4.17+.29)*(.65+.042*j)+(shot==2?.26:0.);
  vec2 dir=vec2(sin(angle),cos(angle));
  float k=.405*exp2(.306*j+.113*sin(3.72*j));
  float stepSize=max(abs(dir.x)*dx,abs(dir.y+slope*dir.x)*dz);
  float band=1.-smoothstep(.75,2.35,k*stepSize);
  float amp=band*.406*pow(.782,j);
  float phase=k*dot(dir,point)-sqrt(9.81*k)*T+setPhase(j);
  float sn=sin(phase),cs=cos(phase);
  H+=amp*cs;
  grad+=dir*(amp*k*sn);
  push-=dir*(amp*.48*sn);
  compression+=amp*k*cs;
  wake+=amp*sqrt(k)*(.73*cs-.68*sn);
 }
 point+=push;
 float face=1./point.y;
 vec2 p=vec2(.5+point.x*face/1.777,coast()-.104+(5.1-H)*face);
 proj=p;
 N=vec3(grad,max(.45,1.-.48*compression));
 P=vec3(point,H);
 breaking=vec2(compression,wake);
 gl_Position=screenPos(p);
 gl_Position.z=sat((point.y-1.)/75.)*1.96-.98;
}`;
    const seaF =
      common +
      `
// Reflected fire spreads on facets facing the cave and breaks up in
// the troughs. Lateral displacement grows towards the camera.
float fireTrail(float x,float depth,float width,vec3 normal,float breakup){
 float reach=sat(depth*2.1);
 float ray=x+normal.x*(.024+.142*reach)+breakup*(.009+.044*reach);
 float spread=width*(1.+2.9*reach);
 float lobe=exp(-sq(ray/spread));
 float facets=smoothstep(-.23,.48,normal.y+.61*breakup);
 return (lobe*(.08+facets*1.6)+.11*exp(-sq(ray/(spread*2.5))))*exp(-depth*3.4);
}
in vec3 P;in vec3 N;in vec2 breaking;in vec2 proj;
out vec4 color;
void main(){
 float z=proj.y-coast();

 // Rotate and refract the shorter bands independently to break up tiling.
 vec2 water=P.xy-vec2(.17,.79)*T;
 vec3 drift=texture(weather,water*.018,1.).rgb-.5;
 vec2 ripple=water+drift.gb*.55;
 vec3 n1=texture(weather,mat2(.8,.6,-.6,.8)*ripple*vec2(.067,.104),.65).rgb;
 vec3 n2=texture(weather,mat2(.28,-.96,.96,.28)*(ripple*.143+vec2(.033,.057)*T)+.08*n1.rg,.7).rgb;
 vec3 fine=texture(weather,(water+.09*n2.gb)*vec2(.23,.42)+vec2(-.087,.053)*T,-.55).rgb;
 float detail=1.-smoothstep(10.,52.,P.y);
 vec2 chop=(n1.gb-.5)*.59+(n2.rg-.5)*.42+(fine.gb-.5)*.52;
 vec3 nn=normalize(N+vec3(chop*(.55+.45*detail),0.));
 vec3 V=normalize(vec3(-P.xy,5.1-P.z));
 vec3 ref=reflect(-V,nn);
 vec2 env=vec2(.5+.49*ref.x,.28-.23*ref.z);
 vec3 sky=gradeSky(textureLod(clouds,env,4.6).rgb);
 if(shot==2||shot==3){
  // Project reflected rays onto the visible shore and soften the
  // image as distance and surface roughness spread the highlights.
  float depth=max(0.,z);
  vec2 mirror=vec2(proj.x,coast()-depth)+vec2(nn.x,-nn.y)*(.046+.46*depth);
  vec2 uvRock=shot==2?coveUV(mirror):lampUV(mirror);

  vec4 cliff=textureLod(plate,clamp(uvRock,0.,1.),2.4+depth*4.);
  float occ=cliff.a*step(0.,uvRock.y)*step(0.,uvRock.x)*step(uvRock.x,1.);
  if(shot==3)occ*=shelf(uvRock);
  sky=mix(sky*1.38,cliff.rgb*vec3(.43,.55,.64),occ*.92);
 }
 float f=.025+.975*pow(1.-sat(dot(nn,V)),5.);
 float bright=smoothstep(-.12,.49,ref.z);
 float light=smoothstep(-.68,.88,P.z+.44*nn.y);
 vec3 deep=mix(vec3(.011,.039,.058),vec3(.038,.194,.212),light);
 vec3 c=mix(deep,sky*(.33+.67*bright),.16+.7*f);
 vec3 sun=normalize(vec3(shot==3?-.43:.41,1.,.33));
 float glint=sat(dot(ref,sun));
 c+=vec3(.40,.53,.6)*(.31*pow(glint,19.)+.64*pow(glint,154.))*(.42+.58*light);
 // Aerated lips and fragmented streaks behind the breaker.
 float shore=exp(-abs(z)*40.);
 float bubbles=(n1.r-.5)*.69+(n2.b-.5)*.48+(fine.r-.5)*.64+drift.r*.56;
 float peak=breaking.x+.29*P.z+.14*nn.y+shore*.4;
 float foamPatch=smoothstep(-.38,.38,drift.g+.35*n2.g-.15);
 float cap=smoothstep(.43,.99,peak+bubbles)*mix(.58,1.,foamPatch);
 float trail=smoothstep(.36,.88,breaking.y+.18*shore+bubbles);
 float froth=sat(cap+.56*trail*(1.-cap));
 if(shot==2||shot==3){
   // Emerald transmission beneath thin crests and cool glints
   // across the smaller wavelets between breakers.
   float crest=smoothstep(.06,.96,P.z+.31*breaking.x);
   c+=vec3(.014,.235,.218)*crest*(.24+.76*bright);
   c+=vec3(.61,.89,.95)*pow(glint,82.)*(.34+.61*f);
   float wash=exp(-abs(z)*19.);
   froth=max(froth,wash*smoothstep(.06,.59,.42+bubbles+.34*breaking.x));
 }
 vec3 foamLight=vec3(.74,.85,.89)*(.26+.26*light+.24*n1.r+.45*fine.b);
 c=mix(c,foamLight,froth);
 if(shot==2){
  float depth=max(0.,z);
  float sparkle=.74*bubbles+.41*(fine.g-.5);
  float fire=1.05*cavePulse()*fireTrail(proj.x-covePoint(cave).x,depth,.013,nn,sparkle);
  c+=vec3(1.36,.523,.108)*fire*(1.-.73*froth);
  c+=vec3(.85,.68,.39)*sq(fire)*(1.-froth);
 }else if(shot==3){
  float front=max(0.,sin(sweep()));
  float scatter=.79*bubbles+.44*(fine.g-.5);
  float beam=fireTrail(proj.x-nearLamp.x,max(z,0.),.029,nn,scatter);
  float cottage=fireTrail(proj.x-.62,max(z,0.),.016,nn,scatter);
  float glow=beam*(.21+.28*front+1.21*pow(front,16.))+.31*cottage;
  c+=vec3(1.,.633,.29)*glow*(1.-.79*froth);
 }else if(shot==0){
  float path=spot(vec2(proj.x-.47+.029*nn.x,z),vec2(.11+max(0.,z)*.24,.209));
  c+=vec3(1.,.492,.152)*path*.16*smoothstep(.34,.94,n1.r*.5+.35*n1.b+.38*nn.y+.16);
 }
 c+=flash*(.081+bright*.166)*vec3(.71,.85,1.);
 float edge=smoothstep(-.022,.014,z+(n1.g-.5)*.014);
 if(shot==2||shot==3){
  // Open water reaches the horizon beyond the sea stacks.
  float offshore=shot==2?smoothstep(.865,.96,proj.x):smoothstep(.225,.323,abs(proj.x-.578));
  edge=mix(edge,smoothstep(-.034,-.023,z),offshore);
 }
 color=vec4(shot==1?c*vec3(.77,.83,.86):c,edge);
}`;
    const vaporV =
      common +
      hull +
      `
out float power;
out float spark;
out float mist;
uniform int kind;
uniform vec4 swell[5];
uniform float dispersion[5];

// Evaluate the long waves at the contact depth using the ocean spectrum.
// Return the projected surface level and its downward velocity.
vec2 surfaceAt(float x,float t){
 float depth=5.1/.104;
 vec2 point=vec2((x-.5)*1.777,1.)*depth;
 vec2 level=vec2(0.);
 for(int j=0;j<5;j++){
   float omega=dispersion[j];
   vec2 dir=swell[j].xy;
   if(shot==2)dir=rot(-.26)*dir;
   float phase=swell[j].z*dot(dir,point)-omega*t+setPhase(float(j));
   level-=swell[j].w*vec2(cos(phase),omega*sin(phase))/depth;
 }
 return vec2(coast(),0.)+level;
}
void main(){
 float i=float(gl_VertexID);
 float m=hash(i+18.61),n=hash(i*.157+41.6),q=hash(i*.637+7.6),h=hash(i*.741+18.);
 spark=0.;mist=0.;
 if(kind==2){
   float life=fract(m+T*(.51+.74*q));
   vec2 ember=cave+vec2(.014*(n-.5)-.006*life*life+.001*sin(T*8.+n*314.),-.066*life*h);
   gl_Position=screenPos(covePoint(ember));
   power=(1.-life)*.89;gl_PointSize=1.+q*2.;spark=1.;
 }else{
  // Give each drop a stable birth time. Once airborne it no longer
  // tracks the moving hull, and disappears on re-entry.
  bool shore=shot==2||shot==3;
  float period=shore?.39:.82;
  float age=fract(T/period+m)*period;
  float birth=T-age;
  if(shore){
    // Resample only at birth so each crest has a different breakup.
    float cycle=floor(T/period+m);
    q=hash(i*.637+cycle*2.4);
    h=hash(i*.741+cycle*5.7);
  }
  float bank=mod(i,5.);
  float side=bank<2.?-1.:1.;
  float strength,scale=1.;
  vec2 origin;
  if(shot==0){
    // Bow, stern and a narrow band of wake along the hull.
    float x=bank<2.?.353+.046*n:bank<4.?.584-.032*n:.40+.15*n;
    vec2 keel=vec2(x,.735);
    vec2 contact=shipAt(keel,birth);
    vec2 sea=surfaceAt(contact.x,birth);
    float speed=(contact.y-shipAt(keel,birth-.04).y)/.04;
    float immersion=smoothstep(-.014,.009,contact.y-sea.x);
    float slam=smoothstep(.002,.063,speed-.48*sea.y);
    strength=immersion*(.15+.85*slam)*(bank==4.?.43:bank<2.?.8:1.);
    origin=vec2(contact.x,sea.x+.004);
    scale=shipScale;
  }else{
    // Release a short fan when an advancing crest meets a boulder.
    // Group by impact site but vary the direction on each new strike.
    float rock=bank==0.?.108:bank==1.?.284:bank==2.?.534:bank==3.?.713:.896;
    if(shot==2)rock=bank==0.?.086:bank==1.?.266:bank==2.?.439:bank==3.?.687:.843;
    float center=shot==2?covePoint(vec2(rock,.85)).x:.166+bank*.174;
    float flank=sin(4.712389*birth+bank*3.76);
    float x=center+.052*(n-.5);
    if(shot==2)x+=.021*flank+.019*(q-.5);
    vec2 sea=surfaceAt(x,birth);
    float surge=coast()-sea.x-.155*sea.y;
    float impact=smoothstep(.0005,.014,surge)*(1.-smoothstep(-.002,.012,sea.y));
    strength=.055+.945*impact;
    if(shot==2){
      // Local shelves deflect each crest in a different direction.
      float shelf=sin(3.92699*birth+bank*2.73+.83*flank);
      strength*=.2+.8*smoothstep(-.68,.83,shelf);
    }
    scale=(shot==2?.96:1.)*(.88+.18*hash(bank+1.8));
    origin=vec2(x,sea.x+.004);
    float gust=sin(2.7*birth+bank*3.4);
    side=2.*h-1.+.32*gust;
    if(shot==2)side+=.37*flank-.12;
  }
  if(shore){
    float seed=hash(i*.346+72.);
    mist=step(.77,seed);
    float spread=abs(side);
    float speed=(.48+1.56*sqrt(strength))*(.32+.68*q);
    float up=speed*(1.-.31*spread)*(1.-.22*mist);
    // A steep, dense core fragments into low lateral jets and fine drift.
    float gravity=15.6-1.3*mist;
    float rise=age*(up-.5*gravity*age);
    float dx=side*(.23+.40*speed)*age-(.24+.66*mist)*age*age;
    vec2 p=origin+scale*vec2(dx,-rise);
    float fade=smoothstep(.0,.014,age)*(1.-smoothstep(.045,.21-.065*mist,age));
    float density=strength*fade*smoothstep(.0,.009,rise);
    if(age*gravity>up && density>0.)
      density*=smoothstep(-.004,.008,surfaceAt(p.x,T).x-p.y);
    float spreadTime=sat(age*5.);
    // Keep a solid white lip at contact before it breaks into droplets.
    float sheet=(1.-smoothstep(.014,.078,age))*(1.-mist);
    float size=mix((.003+.006*seed)*(1.-.7*spreadTime),.018+.032*spreadTime,mist);
    size+=.012*sheet;
    power=density*mix(1.07,.10,mist)*(1.-.48*spreadTime);
    if(shot==2){
      power*=mix(.74,.70,mist);
      size*=mix(.77,1.25,mist);
    }
    gl_PointSize=clamp(size*scale*screen.y/R.w,1.,52.);
    gl_Position=power<.00015?vec4(2.,2.,0.,1.):screenPos(p);
    return;
  }
  // A compact breaking sheet, then ballistic drops. Keep launch
  // height on strong impacts but cut flight time to under half a second.
  float seed=hash(i*.346+72.);
  mist=step(.72,seed);
  float launch=(.21+.93*sqrt(strength))*(.37+.63*q)*(1.-.24*mist);
  float gravity=5.35-.44*mist;
  float rise=age*(launch-.5*gravity*age);
  float drift=side*(.033+.21*strength)*(.31+.76*h)*age-(.082+.16*mist)*age*age;
  vec2 p=origin+scale*vec2(drift+(q-.5)*.008,-rise);
  float fade=smoothstep(0.,.012,age)*(1.-smoothstep(.15,.36,age)*mist);
  float density=fade*strength*smoothstep(0.,.014,rise);
  if(age*gravity>launch && density>0.){
   float clearance=surfaceAt(p.x,T).x-p.y;
   density*=smoothstep(-.004,.009,clearance);
  }
  power=density*mix(.84,.045,mist)*(1.-smoothstep(.04,.15,rise)*.45);
  gl_Position=screenPos(p);
  gl_PointSize=clamp(mix(.0014+.0032*seed,.028+.023*age,mist)*scale*screen.y/R.w,1.,58.);
  if(power<.00015)gl_Position=vec4(2.,2.,0.,1.);
 }
}`;
    const vaporF =
      common +
      `
in float power;in float spark;in float mist;
out vec4 color;
void main(){
 vec2 p=gl_PointCoord-.5;
 if(mist>.5){
   vec2 uv=gl_FragCoord.xy*R.w/screen.y;
   float foam=textureLod(weather,uv*vec2(4.,3.)+T*vec2(.38,-.29),1.).g;
   p*=1.36-.78*foam;
 }
 float alpha=power*exp(-dot(p,p)*mix(11.,14.,mist));
 color=vec4(mix(vec3(.73,.825,.87)+flash*.22,vec3(1.,.43,.09),spark),alpha);
}`;

    const aspect = 1672 / 941;
    function composition(i, ratio) {
      if (i === 2) {
        const width = Math.min(1, Math.max(.54, ratio / aspect));
        const height = width * aspect / ratio;
        const center = .524 - .024 * Math.max(0, (width - .72) / .28);
        // Leave room for the ruins and moon, even on wide displays.
        const tideLine = .802 - .098 * Math.min(1, Math.max(0, height - 1));
        return [center, .685 - (tideLine - .5) * height, width, height];
      }
      if (i === 3) {
        // Hold the lantern clear of the header in portrait.
        const minWidth = .68;
        const height = Math.max(1, minWidth * aspect / ratio);
        const center = .526;
        return [center, .484, height * ratio / aspect, height];
      }
      const width = Math.max(
        i === 0 ? 0.46 : 0.525,
        Math.min(1, ratio / aspect),
      );
      const h = Math.max(0.879, (width * aspect) / ratio);
      const center = 0.505;
      return [
        Math.min(Math.max(center, width / 2), 1 - width / 2),
        h > 1 ? 0.516 : 0.49,
        width * (h * ratio > aspect ? (ratio * h) / aspect : 1),
        h,
      ];
    }
    // Generate once. Both pulses follow the same branching channel.
    function discharge(seed) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 768;
      const ctx = canvas.getContext("2d");
      ctx.fillRect(0, 0, 768, 768);
      const forks = [];
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.globalCompositeOperation = "lighter";
      function arc(x, y, dx, dy, strength) {
        const path = new Path2D();
        path.moveTo(x, y);
        function branch(x, y, dx, dy, depth) {
          if (!depth) {
            path.lineTo(x + dx, y + dy);
            return;
          }
          const jitter = (random() - 0.5) * 0.48;
          const a = dx / 2 + dy * jitter,
            b = dy / 2 - dx * jitter;
          if (strength === 1 && depth === 6) forks.push([x + a, y + b]);
          branch(x, y, a, b, depth - 1);
          branch(x + a, y + b, dx - a, dy - b, depth - 1);
        }
        branch(x, y, dx, dy, strength === 1 ? 8 : 6);
        const fade = ctx.createLinearGradient(x, y, x + dx, y + dy);
        fade.addColorStop(0, strength === 1 ? "transparent" : "white");
        fade.addColorStop(0.16, "white");
        fade.addColorStop(0.65, "#bbb");
        fade.addColorStop(1, "transparent");
        ctx.strokeStyle = fade;
        for (const [width, light] of [
          [44, 0.055],
          [13, 0.14],
          [5, 0.35],
          [2.4, 1],
        ]) {
          ctx.lineWidth = width;
          ctx.globalAlpha = light * strength;
          ctx.stroke(path);
        }
      }
      arc(384, 65, 18, 650, 1);
      forks.slice(0, 5).forEach(([x, y], i) => {
        const side = x < 360 ? 1 : -1;
        arc(
          x,
          y,
          side * (125 + random() * 76),
          Math.min(710 - y, 180 + random() * 110),
          0.37 - i * 0.055,
        );
        arc(x, y, -side * 76, 123, 0.16);
      });
      return canvas;
    }

    // Red selects the helm, hands and cuffs. Green selects the head and hair.
    function captainJoints() {
      const canvas = document.createElement("canvas");
      canvas.width = 1536;
      canvas.height = 1024;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "black";
      ctx.fillRect(0, 0, 1536, 1024);
      ctx.fillStyle = "red";
      ctx.fill(new Path2D(
        "M380 543L433 494L444 467Q424 394 484 401Q510 406 515 453Q563 462 545 485L549 585L534 609L577 673L517 707L472 615L445 683L408 721Z " +
        "M1035 679L1058 614Q1028 604 1046 560L1046 488L1074 464Q1093 383 1148 425L1139 482L1175 534L1202 565L1205 652L1182 697L1149 635L1114 612L1081 691Z"
      ));
      ctx.strokeStyle = "red";
      ctx.lineWidth = 82;
      ctx.beginPath();
      ctx.arc(792, 1184, 540, Math.PI, 2 * Math.PI);
      ctx.stroke();
      for (const path of [
        "M352 855L174 785 M1224 861L1400 783",
        "M479 775L715 1030 M792 671L782 1024 M1094 780L863 1030",
      ]) ctx.stroke(new Path2D(path));
      ctx.beginPath();
      ctx.arc(784, 1059, 169, 0, 2 * Math.PI);
      ctx.fill();
      ctx.fillStyle = "lime";
      ctx.fill(new Path2D(
        "M500 0H1080V224L939 239L953 344L907 375L858 410L790 410L736 374L675 375L620 363L532 384L483 374L401 393L302 418L301 197L527 191Z"
      ));
      return canvas;
    }

    // One eight-second take. Columns are frame at 60 Hz, wheel angle
    // and head angle in radians. The captain braces before each pull.
    const takes = [
      [0, -.009, .004], [21, -.005, -.013], [48, .026, -.022],
      [67, .031, -.006], [92, .013, .014], [125, -.023, .026],
      [144, -.031, .013], [172, -.011, -.007], [204, .008, -.011],
      [221, .005, .003], [249, -.016, .018], [271, -.009, -.009],
      [309, .034, -.028], [330, .029, -.013], [354, .016, -.002],
      [389, -.002, .016], [413, -.031, .022], [437, -.022, .005],
      [461, -.012, .009],
    ];
    // Fast downstroke, brief closure, slower recovery. Sample every
    // frame of the blink instead of running a symmetric opacity pulse.
    const lids = [0, .08, .36, .75, .97, 1, 1, .92, .76, .53, .33, .17, .07, .02, 0];
    function captainPose(seconds) {
      const frame = (seconds % 8) * 60;
      const next = takes.findIndex(([tick]) => tick > frame);
      const i = next < 0 ? takes.length - 1 : next - 1;
      const a = takes[(i + takes.length - 1) % takes.length];
      const b = takes[i],
        c = takes[(i + 1) % takes.length];
      const d = takes[(i + 2) % takes.length];
      const span = (c[0] - b[0] + 480) % 480;
      const t = (frame - b[0]) / span;
      function sample(k) {
        const m = ((c[k] - a[k]) * span) / ((c[0] - a[0] + 480) % 480);
        const n = ((d[k] - b[k]) * span) / ((d[0] - b[0] + 480) % 480);
        return (
          b[k] +
          (c[k] - b[k]) * t * t * (3 - 2 * t) +
          t * (1 - t) * ((1 - t) * m - t * n)
        );
      }
      function blink(start) {
        const tick = frame - start;
        if (tick < 0 || tick >= lids.length - 1) return 0;
        const n = Math.floor(tick);
        return lids[n] + (lids[n + 1] - lids[n]) * (tick - n);
      }
      return [sample(1)*1.18, sample(2)*1.45, blink(77) + blink(296)];
    }

    function makeRenderer(surface, images, parity) {
      const openSea = parity === "openSea";
      const gl = surface.getContext("webgl2", {
        antialias: false,
        preserveDrawingBuffer: false,
        alpha: false,
        depth: true,
        powerPreference: "high-performance",
      });
      if (!gl) throw Error("WebGL 2 required");
      function compile(type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
          throw Error(gl.getShaderInfoLog(s));
        return s;
      }
      function program(v, f) {
        const p = gl.createProgram();
        gl.attachShader(p, compile(gl.VERTEX_SHADER, v));
        gl.attachShader(p, compile(gl.FRAGMENT_SHADER, f));
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS))
          throw Error(gl.getProgramInfoLog(p));
        let u = {};
        for (let k of [
          "R",
          "shot",
          "T",
          "flash",
          "layer",
          "kind",
          "screen",
          "cells",
          "pose",
          "vessel",
          "frameRatio",
          "shipScale",
          "plate",
          "clouds",
          "weather",
          "lightning", "watch",
          "deck",
          "joints",
          "lids",
        ])
          u[k] = gl.getUniformLocation(p, k);
        gl.useProgram(p);
        gl.uniform1i(u.weather, 5);
        gl.uniform1i(u.clouds, 6);
        if (!openSea) {
          gl.uniform1i(u.watch, 3);
        }
        return { p, u };
      }
      const stormSky = (openSea || parity === 1) && program(backgroundV, stormF),
        sky = !openSea && program(backgroundV, photoF),
        captain = parity === 1 && program(backgroundV, captainF),
        actor = parity === 0 && program(figureV, photoF),
        sea = program(seaV, seaF),
        particles = !openSea && program(vaporV, vaporF);
      const channels = openSea
        ? [discharge(54)]
        : parity
          ? [discharge(23), discharge(39)]
          : [discharge(71), discharge(48)];
      images.concat(channels).forEach((img, i) => {
        if (parity === 0 && [7, 8].includes(i)) return;
        if (!openSea && i !== 3 && i < 5 && (i === 4 ? 1 : i % 2) !== parity) return;
        gl.activeTexture(gl.TEXTURE0 + i);
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_WRAP_S,
          i === 5 ? gl.REPEAT : gl.MIRRORED_REPEAT,
        );
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_WRAP_T,
          i === 5 ? gl.REPEAT : gl.MIRRORED_REPEAT,
        );
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, i === 0);
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          img,
        );
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(
          gl.TEXTURE_2D,
          gl.TEXTURE_MIN_FILTER,
          gl.LINEAR_MIPMAP_LINEAR,
        );
      });
      function grid(cols, rows) {
        const points = [],
          indices = [];
        for (let j = 0; j <= rows; j++)
          for (let k = 0; k <= cols; k++) {
            points.push(k / cols, j / rows);
            if (k && j) {
              let n = j * (cols + 1) + k;
              indices.push(
                n - cols - 2,
                n - 1,
                n,
                n,
                n - cols - 1,
                n - cols - 2,
              );
            }
          }
        let vao = gl.createVertexArray();
        gl.bindVertexArray(vao);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array(points),
          gl.STATIC_DRAW,
        );
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(
          gl.ELEMENT_ARRAY_BUFFER,
          new Uint32Array(indices),
          gl.STATIC_DRAW,
        );
        return () => {
          gl.bindVertexArray(vao);
          gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
        };
      }
      const columns = 340,
        rows = 196;
      gl.useProgram(sea.p);
      gl.uniform2f(sea.u.cells, columns, rows);
      // Share the sea spectrum between the water, spray and deck response.
      const swell = [], dispersion = [];
      if (!openSea) {
        for (let j = 0; j < 5; j++) {
          const angle = Math.sin(j * 4.17 + 0.29) * (0.65 + 0.042 * j);
          const k = 0.405 * 2 ** (0.306 * j + 0.113 * Math.sin(3.72 * j));
          swell.push(Math.sin(angle), Math.cos(angle), k, 0.406 * 0.782 ** j);
          dispersion.push(Math.sqrt(9.81 * k));
        }
        gl.useProgram(particles.p);
        gl.uniform4fv(gl.getUniformLocation(particles.p, "swell[0]"), swell);
        gl.uniform1fv(
          gl.getUniformLocation(particles.p, "dispersion[0]"),
          dispersion,
        );
      }
      function deckMotion(time) {
        let lift = 0, slope = 0, lean = 0;
        // Sample the wave heights across the beam with a short inertial
        // lag. The hull filters the short chop and the crew reacts later.
        for (let j = 0; j < dispersion.length; j++) {
          const [dx, dy, k, amplitude] = swell.slice(j * 4, j * 4 + 4);
          const phase = k * dy * 5.6 + j * 2.39996 - dispersion[j] * (time - .25);
          const weight = amplitude / (1 + .19 * j * j);
          const across = Math.sin(k * dx * 2.4);
          lift += weight * Math.cos(phase);
          slope += weight * across * Math.sin(phase);
          lean += weight * across * Math.sin(phase + dispersion[j] * .19);
        }
        const roll = .065 * Math.tanh(4.6 * slope);
        return [roll, -.043 * lift, .23 * roll, -.022 * Math.tanh(5 * lean)];
      }

      const plane = grid(1, 1),
        rig = parity === 0 && grid(162, 116),
        ocean = grid(columns, rows);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      if (gl.getError() !== gl.NO_ERROR)
        throw Error("Voyage texture upload failed");
      return function (scene, seconds) {
        const ratio = innerWidth / innerHeight;
        const i = scene;
        const target = Math.min(
          devicePixelRatio,
          2560 / innerWidth,
          2160 / innerHeight,
          Math.sqrt((innerWidth < 700 ? 1400000 : openSea ? 1700000 : 3000000) / innerWidth / innerHeight),
        );
        const w = Math.round(innerWidth * target),
          h = Math.round(innerHeight * target);
        if (surface.width !== w || surface.height !== h) {
          surface.width = w;
          surface.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        // The open sea occupies the lower 43% in both portrait and landscape.
        const height = Math.min(1.2, 1.65 / ratio);
        const horizon = i === 1 ? Math.max(.42, .78 - .48 * ratio) : .57;
        const layout = openSea || i === 1
          ? [0.5, 0.764 + (0.5 - horizon) * height, height * ratio / aspect, height]
          : composition(i, ratio);
        // Keep the mast clear of the nav throughout its roll. Measure in document
        // space so scrolling the header out of view never moves the camera.
        let shipScale = 1;
        if (i === 0) {
          const nav = document.querySelector(".header .nav-menu");
          if (nav) {
            const bottom = nav.getBoundingClientRect().bottom + scrollY + 14;
            const top = layout[1] + layout[3] * (bottom / innerHeight - 0.5);
            shipScale = Math.max(0.53, Math.min(1, (0.71 - top) / 0.63));
          }
        }
        const storm = (seconds + (openSea ? 0 : i * 1.17)) % 7.89;
        const flash =
          Math.exp(-(((storm - 2.37) / 0.096) ** 2)) +
          0.52 * Math.exp(-(((storm - 2.69) / 0.075) ** 2));
        function use({ p, u }) {
          gl.useProgram(p);
          gl.uniform1i(u.shot, i);
          gl.uniform1i(u.plate, i);
          gl.uniform1i(u.deck, 8);
          gl.uniform1i(u.joints, 7);
          gl.uniform1i(u.lids, 4);
          gl.uniform1i(u.lightning, openSea || scene < 2 ? 9 : 10);
          gl.uniform1f(u.frameRatio, aspect);
          gl.uniform1f(u.T, seconds);
          gl.uniform1f(u.shipScale, shipScale);
          gl.uniform1f(u.flash, flash);
          gl.uniform4fv(u.R, layout);
          gl.uniform2f(u.screen, w, h);
          return u;
        }
        use(openSea || i === 1 ? stormSky : sky);
        plane();
        if (i === 0) {
          gl.uniform1i(use(actor).layer, 1);
          rig();
        }
        gl.enable(gl.DEPTH_TEST);
        use(sea);
        ocean();
        gl.disable(gl.DEPTH_TEST);
        if (i === 1) {
          const u = use(captain);
          gl.uniform3fv(u.pose, captainPose(seconds));
          gl.uniform4fv(u.vessel, deckMotion(seconds));
          plane();
        } else if (!openSea) {
          gl.bindVertexArray(null);
          gl.uniform1i(use(particles).kind, 0);
          gl.drawArrays(gl.POINTS, 0, i === 2 || i === 3 ? 24500 : 16300);
          if (i === 2) {
            gl.uniform1i(particles.u.kind, 2);
            gl.drawArrays(gl.POINTS, 0, 130);
          }

        }
      };
    }

    // Textures 0–3 are the four shots, 4 is the closed eyelids, 5 and 6 are shared.
    const textures = [
      "ship",
      "helmsman",
      "headland",
      "watch",
      "lids",
      "noise",
      "squall",
    ];
    async function loadTexture(name) {
      const image = new Image();
      const ext = name === "mattes" ? ".png?v=stern60" : ".webp";
      const revision = name === "helmsman" ? "?v=helm71" : name === "headland" ? "?v=moon70" : name === "watch" ? "?v=reef59" : "";
      image.src = assetURL("img/voyage/" + name + ext + revision);
      await image.decode();
      return image;
    }

    // A single continuously animated shot. No swipe controller or captain assets.
    async function createStorm(canvas) {
      // Preserve texture units 0–8 and leave unused slots empty.
      const images = new Array(9);
      await Promise.all(
        [5, 6].map(async (i) => {
          images[i] = await loadTexture(textures[i]);
        }),
      );
      const render = makeRenderer(canvas, images, "openSea");
      return (seconds) => render(5, seconds);
    }

    // Extract coverage before filtering so the sky outside the silhouette
    // cannot bleed into the black fabric at smaller display sizes.
    function shipCutout(ship, matte) {
      const surface = document.createElement("canvas");
      surface.width = ship.naturalWidth;
      surface.height = ship.naturalHeight;
      const ctx = surface.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(matte, 0, 0);
      const coverage = ctx.getImageData(0, 0, surface.width, surface.height).data;
      ctx.drawImage(ship, 0, 0);
      const pixels = ctx.getImageData(0, 0, surface.width, surface.height);
      const rgba = pixels.data;
      for (let i = 0; i < rgba.length; i += 4) rgba[i + 3] = coverage[i];

      // The emblem is opaque even where its ink is as light as the sky.
      // Work in native ship coordinates, before the cloth moves.
      for (let y = 98; y < 190; y++) {
        for (let x = 631; x < 756; x++) {
          const i = (y * surface.width + x) * 4;
          const emblem = x >= 677 && x <= 738 && y >= (x < 697 ? 127 : 120) && y <= 166;
          if (emblem) {
            rgba[i + 3] = 255;
          } else {
            const green = rgba[i + 1];
            rgba[i + 3] = 255 * Math.min(1, Math.max(0, (106 - green) / 74));
            if (green > 32) {
              rgba[i] = 10;
              rgba[i + 1] = 22;
              rgba[i + 2] = 28;
            }
          }
        }
      }
      ctx.putImageData(pixels, 0, 0);
      return surface;
    }

    async function createVoyage(stage, onLoss) {
      const canvas = [
        document.createElement("canvas"),
        document.createElement("canvas"),
      ];
      if (
        !canvas[0].getContext("webgl2", {
          alpha: false,
          antialias: false,
          depth: true,
          powerPreference: "high-performance",
        })
      )
        throw Error("WebGL 2 unavailable");
      const images = await Promise.all([
        ...textures.map(loadTexture),
        captainJoints(),
        loadTexture("quarterdeck"),
        loadTexture("mattes"),
      ]);
      const shipMask = images.pop();
      images[0] = shipCutout(images[0], shipMask);
      const renderers = canvas.map((surface, i) =>
        makeRenderer(surface, images, i),
      );
      for (const surface of canvas) {
        surface.setAttribute("aria-hidden", "true");
        surface.addEventListener("webglcontextlost", onLoss, { once: true });
        stage.append(surface);
      }
      let clock = 0;
      return {
        paint(index, edge, elapsed, mask) {
          clock += elapsed / 1000;
          const base = index % 2,
            next = 1 - base;
          // Only switch surface roles when entering or leaving a transition.
          if (canvas[base].className !== "is-current")
            canvas[base].className = "is-current";
          renderers[base](index, clock);
          if (edge) {
            renderers[next](index + 1, clock);
            if (canvas[next].className !== "is-incoming")
              canvas[next].className = "is-incoming";
            canvas[next].style.setProperty("--wave-mask", mask);
          } else if (canvas[next].className) canvas[next].className = "";
        },
        dispose() {
          for (const surface of canvas) {
            surface.removeEventListener("webglcontextlost", onLoss);
            surface.remove();
          }
        },
      };
    }

    return { createVoyage, createStorm };
  }
})();

/* Only offer the return control when the document actually scrolls. */
(function () {
  function updateBackToTop() {
    var scrollable = document.documentElement.scrollHeight - window.innerHeight >= window.innerHeight * 1.5;
    document.querySelectorAll('.back-to-top').forEach(function (control) {
      control.hidden = !scrollable;
    });
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', updateBackToTop);
  } else {
    updateBackToTop();
  }
  window.addEventListener('load', updateBackToTop);
  window.addEventListener('resize', updateBackToTop);
  if ('ResizeObserver' in window) {
    var observer = new ResizeObserver(updateBackToTop);
    observer.observe(document.body);
  }
})();
