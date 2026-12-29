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

  function cutIndex() {
    const aspect = innerWidth / Math.max(innerHeight, 1);
    return aspect >= 1.5 ? 0 : aspect <= .86 ? 2 : 1;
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

    const title = splash.querySelector(".splash-title");
    const listeners = new AbortController();
    const options = { signal: listeners.signal };
    let cut, frame, revealing = false;
    const timeout = setTimeout(dismiss, 25000);
    function dismiss() {
      if (!splash.isConnected) return;
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      listeners.abort();
      video.pause();
      splash.remove();
      document.dispatchEvent(new Event("splashcomplete"));
    }
    function sync() {
      const remaining = video.duration - video.currentTime;
      title.classList.toggle("is-in", remaining < 4.1);
      if (!revealing && remaining <= 1) {
        revealing = true;
        // The final second is the opening ship shot from 0.75s onward.
        document.dispatchEvent(new CustomEvent("splashreveal", { detail: 1.75 - remaining }));
      }
      if (revealing) splash.style.opacity = clamp(remaining);
      frame = requestAnimationFrame(sync);
    }
    function selectFilm() {
      if (cut === cutIndex() || revealing) return;
      cut = cutIndex();
      const variant = ["desktop", "tablet", "mobile"][cut];
      const time = video.currentTime;
      video.poster = assetURL(`img/splash-first-${variant}.jpg`);
      video.src = assetURL(`video/splash-${variant}.mp4?v=cinema29`);
      if (time) video.currentTime = time;
      video.play().catch(error => { if (error.name !== "AbortError") dismiss(); });
    }
    reduced.addEventListener("change", dismiss, options);
    addEventListener("resize", selectFilm, options);
    addEventListener("keydown", e => { if (e.key === "Escape") dismiss(); }, options);
    video.addEventListener("error", dismiss);
    video.addEventListener("ended", dismiss);
    selectFilm();
    frame = requestAnimationFrame(sync);
  }

  function clamp(value) {
    return Math.max(0, Math.min(1, value));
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
    const captions = [voyage.querySelector(".index-outreach"), ...voyage.querySelectorAll(".index-scene-note")];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const last = shots.length - 1;
    let position = 0;
    let transition = null;
    let loadTimeout;
    let failed = false;
    let intro = Boolean(document.querySelector(".splash-screen"));
    let frame;
    let cut = cutIndex();

    function load(i) {
      const video = shots[i];
      const src = video.dataset[["srcWide", "srcTablet", "srcPhone"][cut]];
      if (video.error || video.getAttribute("src") !== src) {
        const time = video.currentTime;
        video.preload = "auto";
        video.src = src;
        if (time) video.currentTime = time;
      }
      return video;
    }

    function play(video) {
      if (!intro && !document.hidden && video.paused) video.play().catch(() => {});
    }
    function caption(i, opacity) {
      const element = captions[i];
      element.style.setProperty("--opacity", opacity);
      element.style.setProperty("--offset", 12 * (1 - opacity) + "px");
      element.classList.toggle("is-visible", opacity > 0);
      element.inert = opacity < .5;
    }
    function settle() {
      shots.forEach((video, i) => {
        video.classList.toggle("is-visible", i === position);
        video.classList.remove("is-incoming");
        if (i !== position) video.pause();
        caption(i, Number(i === position));
      });
      cue.hidden = false;
      cue.classList.toggle("restart", position === last);
      cue.setAttribute("aria-label", position === last ? "Back to top" : "Next scene");
      if (!active() || document.hidden) return;
      play(load(position));
      if (shots[position].readyState >= 2 && !navigator.connection?.saveData)
        load((position + 1) % shots.length);
    }

    function draw(now) {
      if (!transition || document.hidden) return;
      const incoming = shots[transition.to];
      if (incoming.readyState < 2 || incoming.seeking) {
        transition.start = null;
        return;
      }
      play(incoming);
      transition.start ??= now;
      const progress = clamp((now - transition.start) / 1050);
      const mix = progress * progress * (3 - 2 * progress);
      incoming.style.setProperty("--reveal", mix);
      incoming.classList.add("is-visible", "is-incoming");
      caption(position, clamp(1 - mix * 2.2));
      caption(transition.to, clamp(1 - (1 - mix) * 2.2));
      if (progress < 1) frame = requestAnimationFrame(draw);
      else {
        clearTimeout(loadTimeout);
        position = transition.to;
        transition = null;
        settle();
      }
    }

    // A gesture selects a destination. Neither distance nor wheel momentum
    // controls how far the reveal progresses.
    function active() {
      return !failed && !reduced.matches && !intro;
    }
    function advance(direction) {
      const to = position + direction;
      if (!active() || transition || !shots[to]) return;
      transition = { to, start: null };
      loadTimeout = setTimeout(() => {
        if (transition && transition.start === null) updateMode();
      }, 12000);
      cue.hidden = true;
      const incoming = load(to);
      play(incoming);
      frame = requestAnimationFrame(draw);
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
      clearTimeout(loadTimeout);
      cancelAnimationFrame(frame);
      transition = null;
      voyage.classList.toggle("playing", !failed && !reduced.matches);
      if (failed || reduced.matches) position = 0;
      shots.forEach(video => video.pause());
      settle();
    }

    shots.forEach((video, i) => {
      function ready() {
        if (transition?.to === i) {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(draw);
        } else if (!transition && position === i) settle();
      }
      video.addEventListener("loadeddata", ready);
      video.addEventListener("seeked", ready);
      video.addEventListener("error", () => {
        if (i !== position && i !== transition?.to) return;
        failed = true;
        updateMode();
      });
    });
    cue.addEventListener("click", () => advance(position === last ? -last : 1));
    function resume() {
      if (active()) play(shots[position]);
    }
    addEventListener("pointerdown", resume, { passive: true });
    addEventListener("keydown", resume);
    addEventListener("resize", () => {
      if (cut === cutIndex()) return;
      cut = cutIndex();
      if (!failed && !reduced.matches) load(position);
      updateMode();
    });
    document.addEventListener("visibilitychange", updateMode);
    reduced.addEventListener("change", updateMode);
    if (intro) {
      load(0);
      document.addEventListener("splashreveal", event => {
        shots[0].currentTime = event.detail;
        intro = false;
        settle();
      }, { once: true });
      document.addEventListener("splashcomplete", () => {
        intro = false;
        settle();
      }, { once: true });
    }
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
    video.poster = assetURL("img/beacon-poster.webp?v=hyper4");
    video.src = assetURL("video/beacon-bg.mp4?v=hyper4");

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
