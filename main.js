(() => {
  "use strict";
  // Resolve shared assets against this script even on subdirectory deployments.
  const scriptURL = document.currentScript.src;
  const assetURL = (path) => new URL(path, scriptURL).href;

  if (document.querySelector(".splash-screen")) startSplash();
  if (document.querySelector(".hold-photo-preview")) initGalleryPreview();
  if (document.getElementById("voyage")) initVoyage();
  if (document.querySelector(".storm-sea")) initStormSea();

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
      if (img.closest(".beNook, .wheel-card, .portfolio-logo, .gallery-page, .about-page")) {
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
    function splashVariant() {
      const ratio = innerWidth / Math.max(1, innerHeight);
      return ratio >= 1.25 ? "desktop" : ratio <= 0.78 ? "mobile" : "tablet";
    }
    const variant = splashVariant();
    splash.classList.add("splash-" + variant);
    video.poster = assetURL(`img/splash-first-${variant}.jpg`);
    video.src = assetURL(`video/splash-${variant}.mp4?v=splash29`);
    let currentVariant = variant;
    addEventListener("resize", () => {
      if (!splash.isConnected) return;
      const next = splashVariant();
      if (next === currentVariant) return;
      currentVariant = next;
      splash.className = splash.className.replace(/splash-(desktop|tablet|mobile)/, "splash-" + next);
      const t = video.currentTime;
      video.src = assetURL(`video/splash-${next}.mp4?v=splash29`);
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
      // Preload the hero (first voyage) clip in the same cut the voyage
      // will pick, so it sits buffered on its first frame — the exact
      // frame this splash ends on — before the fade begins. The splash
      // is an extension of the homepage: no still can appear between.
      const hero = document.querySelector("#voyage .voyage-view");
      if (hero && !hero.getAttribute("src")) {
        const heroRatio = innerWidth / Math.max(1, innerHeight);
        const heroCut = heroRatio >= 1.25 ? "Wide" : heroRatio <= 0.78 ? "Phone" : "Tablet";
        const heroSrc = hero.dataset["src" + heroCut];
        if (heroSrc) {
          hero.preload = "auto";
          hero.src = heroSrc;
          hero.load();
        }
      }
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
    function animateWords(element, scene) {
      const words = element.textContent.trim().split(/\s+/);
      if (scene) element.setAttribute("aria-label", words.join(" "));
      element.textContent = "";
      element.classList.add("hero-anim");
      if (scene) element.classList.add("scene-anim");
      let index = 0;
      words.forEach((word, wordIndex) => {
        const wordSpan = document.createElement("span");
        wordSpan.className = "hero-word";
        if (scene) wordSpan.setAttribute("aria-hidden", "true");
        [...word].forEach((char) => {
          const letter = document.createElement("span");
          letter.className = "hero-letter";
          letter.style.setProperty("--i", index++);
          letter.textContent = char;
          wordSpan.append(letter);
        });
        element.append(wordSpan);
        if (wordIndex < words.length - 1) element.append(document.createTextNode(" "));
      });
    }
    document.querySelectorAll(".index-scene-note h2").forEach((note) => animateWords(note, true));
    animateWords(heading, false);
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

  function initVoyage() {
    const voyage = document.getElementById("voyage");
    const shots = Array.from(voyage.querySelectorAll("video"));
    const cue = voyage.querySelector(".voyage-cue");
    const stage = voyage.querySelector(".voyage-stage");
    const outreach = voyage.querySelector(".index-outreach");
    const sceneNotes = Array.from(voyage.querySelectorAll(".index-scene-note"));
    const isIndex = document.body.classList.contains("index-page");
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
    let target = 0;
    let position = 0;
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
    let restarting = false;
    let transition = null;

    function schedule() {
      if (pending || document.hidden || restarting) return;
      pending = true;
      requestAnimationFrame(draw);
    }

    // Framing lives in the encoded cuts themselves (subject-aware crops
    // per aspect); the player applies no zoom or focus shifting on top.

    // Three cuts per scene, selected by aspect ratio like the splash:
    // wide 16:9 at 1.25 and up, phone 9:16 at 0.78 and down, tablet 4:3 between.
    let cut = cutName();
    function cutName() {
      const aspect = innerWidth / innerHeight;
      return aspect >= 1.25 ? "wide" : aspect <= 0.78 ? "phone" : "tablet";
    }

    function load(index) {
      const shot = shots[index];
      if (!shot) return;
      const src = shot.dataset["src" + cut[0].toUpperCase() + cut.slice(1)];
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

    function drawClips(index, local, reveal) {
      load(index);
      if (local > 0) load(index + 1);
      if (index && local < 0.3) load(index - 1);

      // Keep the previous moving image visible while a new clip buffers.
      if (shots[index].readyState >= 2) {
        const transitioning = reveal > 0 && shots[index + 1]?.readyState >= 2;
        shots.forEach((shot, i) => {
          const incoming = i === index + 1 && transitioning;
          if (i === index || incoming) {
            play(shot);
            // The incoming shot crossfades over the current one.
            shot.style.setProperty("--reveal", incoming ? String(reveal) : "");
            shot.classList.toggle("is-incoming", incoming);
            shot.classList.add("is-visible");
          } else {
            shot.classList.remove("is-visible", "is-incoming");
            if (!shot.paused) shot.pause();
          }
        });
      }
    }

    function draw(now) {
      pending = false;
      if (document.hidden || restarting) return;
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
      drawClips(index, local, reveal);

      const end = position === last && !transition;
      cue.hidden = Boolean(transition);
      if (cue.classList.contains("restart") !== end) {
        cue.classList.toggle("restart", end);
        cue.setAttribute("aria-label", end ? "Back to top" : "Next scene");
      }
      if (transition) schedule();
    }

    // A gesture selects a destination. Neither distance nor wheel momentum
    // controls how far the reveal progresses.
    function active() {
      return !document.querySelector(".splash-screen");
    }

    function advance(direction) {
      if (!active() || transition || restarting) return;
      const next = position + direction;
      if (next < 0 || next > last) return;
      load(next);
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

    // The homepage scenes always play their videos: there is no still-image
    // fallback mode. Reduced-motion and load errors never drop the voyage
    // back to a fallback layout.
    function updateMode() {
      voyage.classList.toggle("playing", true);
      if (document.hidden) {
        shots.forEach((shot) => shot.pause());
        return;
      }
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
        shots.forEach((shot, index) => {
          shot.classList.toggle("is-visible", index === 0);
          shot.classList.remove("is-incoming");
          if (index !== 0 && !shot.paused) shot.pause();
        });
        cue.hidden = true;
        cue.classList.remove("restart");
        cue.setAttribute("aria-label", "Next scene");
        updateOutreach();
        updateSceneNotes();

        play(shots[0]);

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

    shots.forEach((shot, index) => {
      shot.addEventListener("loadeddata", schedule);
      // A failed clip reloads itself; the scene never falls back to a still.
      shot.addEventListener("error", () => {
        setTimeout(() => {
          shot.removeAttribute("src");
          shot.load();
          load(index);
          schedule();
        }, 1000);
      });
    });
    cue.addEventListener("click", () => {
      if (position === last && !transition) restartIndex();
      else advance(1);
    });
    function resume() {
      shots.forEach((shot) => {
        if (shot.classList.contains("is-visible")) play(shot);
      });
    }
    addEventListener("pointerdown", resume, { passive: true });
    addEventListener("keydown", resume);
    // On rotation or resize across a cut boundary, swap every loaded shot
    // to the new cut at its current timestamp.
    addEventListener("resize", () => {
      const next = cutName();
      if (next !== cut) {
        cut = next;
        shots.forEach((shot, index) => {
          if (shot.getAttribute("src")) load(index);
        });
      }
      schedule();
    });
    document.addEventListener("visibilitychange", updateMode);
    reduced.addEventListener("change", updateMode);
    updateOutreach();
    updateMode();
  }

  function initStormSea() {
    const stage = document.querySelector(".storm-sea");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const video = document.createElement("video");
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = "auto";
    video.poster = assetURL("img/beacon-poster.webp?v=hyper7");
    video.src = assetURL("video/beacon-bg.mp4?v=hyper7");

    function update() {
      if (reduced.matches) {
        video.pause();
        video.remove();
        return;
      }
      if (!video.isConnected) stage.append(video);
      if (document.hidden) video.pause();
      else video.play().catch(() => {});
    }

    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    update();
  }

})();

/* Only offer the return control when the document actually scrolls. */
(function () {
  const controls = document.querySelectorAll(".back-to-top");
  if (!controls.length) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  for (const button of document.querySelectorAll(".back-to-top button")) {
    button.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: reduced.matches ? "auto" : "smooth" });
    });
  }
  function updateBackToTop() {
    const scrollable = document.documentElement.scrollHeight - innerHeight >= innerHeight * 1.5;
    for (const control of controls) control.hidden = !scrollable;
  }
  updateBackToTop();
  window.addEventListener("load", updateBackToTop);
  window.addEventListener("resize", updateBackToTop);
  if ("ResizeObserver" in window) new ResizeObserver(updateBackToTop).observe(document.body);
})();
