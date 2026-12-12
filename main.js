document.addEventListener("DOMContentLoaded", () => {
  // Keep the original file available when a resized image cannot be served.
  const responsiveImages = 'img[srcset*="/.netlify/images?"]';
  document.addEventListener("error", event => {
    if (event.target instanceof HTMLImageElement && event.target.matches(responsiveImages)) {
      event.target.removeAttribute("srcset");
    }
  }, true);
  document.querySelectorAll(responsiveImages).forEach(image => {
    if (image.complete && !image.naturalWidth) image.removeAttribute("srcset");
  });
  applyImageReady();
  observeVideoPreviews();
  function startPageMotion() {
    const logo = document.querySelector(".portfolio-logo img[data-animation]");
    if (logo && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      logo.src = logo.dataset.animation;
    }
    startImageWheels();
  }

  if (document.querySelector(".splash-screen")) {
    document.addEventListener("splashcomplete", startPageMotion, { once: true });
  } else {
    startPageMotion();
  }
  initExternalScrollAnimation();
  initLoopToTopOnBottom();
});

document.addEventListener("contextmenu", (event) => event.preventDefault());

document.addEventListener("keydown", (event) => {
  if ([123, 17, 18].some((key) => event.ctrlKey && event.shiftKey && key === event.which)) {
    event.preventDefault();
  }
});

/* IMAGE READY / FADE-IN HANDLING */
function applyImageReady(scope = document) {
  scope.querySelectorAll("img").forEach((img) => {
    if (
      img.closest(".wallPaper") ||
      img.closest(".navLogo") ||
      img.closest(".beNook") ||
      img.closest(".wheel-card") ||
      img.closest(".external-scroll-animation")
    ) {
      img.classList.remove("fade-img");
      img.classList.add("loaded");
      img.style.opacity = "1";
      return;
    }

    img.classList.add("fade-img");

    if (img.complete) {
      img.classList.add("loaded");
    } else {
      img.addEventListener("load", () => img.classList.add("loaded"), { once: true });
      img.addEventListener("error", () => img.classList.add("loaded"), { once: true });
    }
  });
}

function observeVideoPreviews() {
  const videos = document.querySelectorAll("video[data-loop-preview]");
  if (!videos.length) return;

  if (!("IntersectionObserver" in window) || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    videos.forEach(video => { video.controls = true; });
    return;
  }

  const observer = new IntersectionObserver(entries => {
    for (const { target: video, isIntersecting } of entries) {
      if (!isIntersecting) {
        video.pause();
      } else {
        video.play().catch(error => {
          if (error.name !== "AbortError") video.controls = true;
        });
      }
    }
  });
  videos.forEach(video => observer.observe(video));
}

/* HOMEPAGE IMAGE WHEEL */
function startImageWheels() {
  const wheelRows = Array.from(document.querySelectorAll(".wheel-row"));
  if (!wheelRows.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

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

    track.querySelectorAll("[data-copy]").forEach(copy => copy.remove());
    const originals = Array.from(track.children);
    if (!originals.length) return null;

    // Repeat just enough cards to cover the visible width after one full cycle.
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const cycleWidth = track.getBoundingClientRect().width + gap;
    if (!cycleWidth) return null;
    const extraCards = Math.ceil(row.clientWidth * originals.length / cycleWidth) + 1;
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
      built.track.style.transform = `translate3d(${startOffset}px, 0, 0)`;

      wheelState.push({
        row: built.row,
        track: built.track,
        cycleWidth: built.cycleWidth,
        speed,
        direction,
        offset: startOffset
      });
    });
  };

  const animateWheels = (now) => {
    const delta = Math.min(now - lastTime, 32);
    lastTime = now;

    scrollBoost += (1 - scrollBoost) * 0.035;

    wheelState.forEach((item) => {
      if (!visibleRows.has(item.row)) return;
      const paused = supportsHover.matches && item.row.matches(":hover");
      const speed = paused ? 0 : item.speed * scrollBoost;
      const movement = item.direction * speed * delta;

      item.offset += movement;

      if (item.direction < 0 && item.offset <= -item.cycleWidth) {
        item.offset += item.cycleWidth;
      }

      if (item.direction > 0 && item.offset >= 0) {
        item.offset -= item.cycleWidth;
      }

      item.track.style.transform = `translate3d(${item.offset}px, 0, 0)`;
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
    { passive: true }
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

        if (window.ScrollTrigger) {
          window.ScrollTrigger.refresh(true);
        }
      }, 450);
    },
    { passive: true }
  );

  let active = false;
  const updateVisibility = visible => {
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
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) visibleRows.add(entry.target);
        else visibleRows.delete(entry.target);
      }
      updateVisibility(visibleRows.size > 0);
    });
    wheelRows.forEach(row => observer.observe(row));
  } else {
    wheelRows.forEach(row => visibleRows.add(row));
    updateVisibility(true);
  }
}

/* EXTERNAL SCROLL ANIMATION */
function initExternalScrollAnimation() {
  const root = document.querySelector(".external-scroll-animation");

  if (!root) return;
  if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;

  loadExternalScript("https://cdn.jsdelivr.net/npm/gsap@3.12.2/dist/gsap.min.js")
    .then(() => loadExternalScript("https://cdn.jsdelivr.net/npm/gsap@3.12.2/dist/ScrollTrigger.min.js"))
    .then(() => runExternalScrollAnimation(root))
    .catch(() => {
      console.warn("External scroll animation failed.");
    });
}

function loadExternalScript(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);

    if (existing) {
      if (existing.dataset.loaded === "true" || existing.readyState === "complete") {
        resolve();
      } else {
        existing.addEventListener("load", resolve, { once: true });
        existing.addEventListener("error", reject, { once: true });
      }
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.defer = true;
    script.dataset.loaded = "false";

    script.onload = () => {
      script.dataset.loaded = "true";
      resolve();
    };

    script.onerror = reject;

    document.head.appendChild(script);
  });
}

function getExternalAnimationParts(root) {
  const firstSection =
    root.querySelector(".external-panel-start") ||
    root.querySelector(":scope > section:first-of-type");

  const secondSection = root.querySelector(":scope > section:nth-of-type(2)");

  const articles = secondSection
    ? Array.from(secondSection.querySelectorAll(":scope > article"))
    : Array.from(root.querySelectorAll("article"));

  return { firstSection, secondSection, articles };
}

function runExternalScrollAnimation(root) {
  if (!window.gsap || !window.ScrollTrigger) return;

  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;

  gsap.registerPlugin(ScrollTrigger);

  ScrollTrigger.config({
    ignoreMobileResize: true
  });

  const { firstSection, articles } = getExternalAnimationParts(root);

  if (!firstSection || !articles.length) return;

  root.querySelectorAll(".filler").forEach((el) => el.classList.add("is-active"));

  gsap.set(root, {
    opacity: 1,
    backgroundColor: "#000"
  });

  gsap.set(root.querySelectorAll(".fixed"), {
    position: "fixed",
    inset: 0,
    x: 0,
    y: 0,
    yPercent: 0,
    opacity: 0,
    filter: "blur(0rem)",
    zIndex: 1
  });

  gsap.set(root.querySelectorAll(".fixed img"), {
    opacity: 1,
    visibility: "visible",
    zIndex: 2,
    x: 0,
    y: 0,
    yPercent: 0,
    transformOrigin: "50% 50%"
  });

  gsap.set(root.querySelectorAll(".static"), {
    position: "absolute",
    inset: 0,
    zIndex: 6
  });

  hideAllAnimatedText(gsap, root);
  animateExternalStartPanel(gsap, firstSection);
  animateExternalArticles(gsap, articles);

  ScrollTrigger.clearScrollMemory();
  ScrollTrigger.refresh(true);
}

function hideAllAnimatedText(gsap, root) {
  gsap.set(
    root.querySelectorAll(
      "article .content h1, article .content h2, article .content h3, article .content > p, .text-blocks, .text-blocks p"
    ),
    {
      opacity: 0,
      yPercent: 35,
      filter: "blur(2rem)"
    }
  );

  gsap.set(root.querySelectorAll(".filler"), {
    opacity: 1,
    yPercent: 0,
    filter: "none"
  });

  gsap.set(root.querySelectorAll(".filler h1, .filler h2, .filler h3, .filler p"), {
    opacity: 0,
    yPercent: 35,
    filter: "blur(2rem)"
  });
}

function animateExternalStartPanel(gsap, section) {
  const fixed = section.querySelector(".fixed");
  const textItems = Array.from(section.querySelectorAll(".content h1, .content h2, .content h3, .content > p"));

  if (!fixed) return;

  gsap.set(fixed, {
    opacity: 1,
    filter: "blur(0rem)",
    zIndex: 5,
    x: 0,
    y: 0,
    yPercent: 0
  });

  gsap.set(textItems, {
    opacity: 1,
    yPercent: 0,
    filter: "blur(0rem)"
  });

  textItems.forEach((item, index) => {
    gsap.fromTo(
      item,
      {
        opacity: 1,
        yPercent: 0,
        filter: "blur(0rem)"
      },
      {
        opacity: 0,
        yPercent: -95 - index * 10,
        filter: "blur(4rem)",
        overwrite: "auto",
        immediateRender: false,
        scrollTrigger: {
          trigger: section,
          start: "top top",
          end: "bottom 25%",
          scrub: 0.5
        }
      }
    );
  });

  gsap.fromTo(
    fixed,
    { opacity: 1 },
    {
      opacity: 0,
      overwrite: "auto",
      immediateRender: false,
      scrollTrigger: {
        trigger: section,
        start: "bottom 78%",
        end: "bottom 20%",
        scrub: 0.5
      }
    }
  );
}

function animateExternalArticles(gsap, articles) {
  articles.forEach((article, index) => {
    if (index !== articles.length - 1 || !article.closest(".services-page")) {
      animateArticleFixedLayer(gsap, article, index);
    }
    animateArticleImage(gsap, article, index);
    animateArticleTitle(gsap, article, index);
  });

  animateArticleThreeTextBlocks(gsap, articles[2]);
  animateFinalArticle(gsap, articles[articles.length - 1]);
}

function animateArticleFixedLayer(gsap, article, index) {
  const fixed = article.querySelector(".fixed");

  if (!fixed) return;

  gsap.set(fixed, {
    x: 0,
    y: 0,
    yPercent: 0,
    filter: "blur(0rem)"
  });

  if (index === 0) {
    gsap.set(fixed, {
      opacity: 0,
      clipPath: "ellipse(220% 200% at 50% 300%)",
      zIndex: 4
    });

    gsap.fromTo(
      fixed,
      {
        opacity: 0,
        clipPath: "ellipse(220% 200% at 50% 300%)"
      },
      {
        opacity: 1,
        clipPath: "ellipse(220% 200% at 50% 175%)",
        overwrite: "auto",
        immediateRender: false,
        scrollTrigger: {
          trigger: article,
          start: "top 75%",
          end: "top top",
          scrub: 0.5
        }
      }
    );

    gsap.fromTo(
      fixed,
      { opacity: 1 },
      {
        opacity: 0,
        overwrite: "auto",
        immediateRender: false,
        scrollTrigger: {
          trigger: article,
          start: "bottom 80%",
          end: "bottom 45%",
          scrub: 0.5
        }
      }
    );

    return;
  }

  gsap.set(fixed, {
    opacity: 0,
    zIndex: 4
  });

  gsap.fromTo(
    fixed,
    { opacity: 0 },
    {
      opacity: 1,
      overwrite: "auto",
      immediateRender: false,
      scrollTrigger: {
        trigger: article,
        start: "top 80%",
        end: "top top",
        scrub: 0.5
      }
    }
  );

  gsap.fromTo(
    fixed,
    { opacity: 1 },
    {
      opacity: 0,
      overwrite: "auto",
      immediateRender: false,
      scrollTrigger: {
        trigger: article,
        start: "bottom 80%",
        end: "bottom 45%",
        scrub: 0.5
      }
    }
  );
}

function animateArticleImage(gsap, article, index) {
  const img = article.querySelector(".fixed img");

  if (!img) return;

  const isTabletOrPhone = window.matchMedia("(max-width: 1024px)").matches;
  const isPhone = window.matchMedia("(max-width: 600px)").matches;
  const startScale = isPhone ? 2.65 : isTabletOrPhone ? 3.35 : index === 0 ? 5.75 : 5.25;

  gsap.set(img, {
    opacity: 1,
    visibility: "visible",
    zIndex: 2,
    x: 0,
    y: 0,
    yPercent: 0,
    scale: startScale,
    transformOrigin: "50% 50%"
  });

  gsap.fromTo(
    img,
    {
      scale: startScale,
      x: 0,
      y: 0,
      yPercent: 0,
      opacity: 1
    },
    {
      scale: 1,
      x: 0,
      y: 0,
      yPercent: 0,
      opacity: 1,
      overwrite: "auto",
      immediateRender: false,
      scrollTrigger: {
        trigger: article,
        start: "top bottom",
        end: "top top",
        scrub: 0.5
      }
    }
  );
}

function animateArticleTitle(gsap, article, index) {
  if (index === 2) return;

  const isTabletOrPhone = window.matchMedia("(max-width: 1024px)").matches;

  animateTextGroup(gsap, article, {
    enterStart: isTabletOrPhone ? "top 55%" : "top 40%",
    enterEnd: isTabletOrPhone ? "top 35%" : "top 25%",
    exitStart: isTabletOrPhone ? "bottom 78%" : "bottom 70%",
    exitEnd: isTabletOrPhone ? "bottom 50%" : "bottom 42%"
  });
}

function animateTextGroup(gsap, scope, timing) {
  const textItems = Array.from(
    scope.querySelectorAll("h1, h2, h3, .content > p, .content p")
  ).filter((item) => !item.closest(".text-blocks") && !item.closest(".filler"));

  if (!textItems.length) return;

  textItems.forEach((textItem, index) => {
    gsap.set(textItem, {
      opacity: 0,
      yPercent: 80,
      filter: "blur(1.75rem)"
    });

    gsap.fromTo(
      textItem,
      {
        yPercent: 80,
        opacity: 0,
        filter: "blur(1.75rem)"
      },
      {
        yPercent: 0,
        opacity: 1,
        filter: "blur(0rem)",
        overwrite: "auto",
        immediateRender: false,
        scrollTrigger: {
          trigger: scope,
          start: timing.enterStart,
          end: timing.enterEnd,
          scrub: 0.5
        }
      }
    );

    gsap.fromTo(
      textItem,
      {
        opacity: 1,
        filter: "blur(0rem)",
        yPercent: 0
      },
      {
        opacity: 0,
        filter: "blur(4rem)",
        yPercent: -34 - index * 6,
        overwrite: "auto",
        immediateRender: false,
        scrollTrigger: {
          trigger: scope,
          start: timing.exitStart,
          end: timing.exitEnd,
          scrub: 0.5
        }
      }
    );
  });
}

function animateArticleThreeTextBlocks(gsap, article) {
  if (!article) return;

  const isTabletOrPhone = window.matchMedia("(max-width: 1024px)").matches;
  const isPhone = window.matchMedia("(max-width: 600px)").matches;

  const mainTitle = article.querySelector(".article-three-title");
  const lines = Array.from(article.querySelectorAll(".text-blocks p"));
  const textBlocks = article.querySelector(".text-blocks");
  const filler = article.querySelector(".filler");
  const fillerText = filler ? Array.from(filler.querySelectorAll("h1, h2, h3, p")) : [];

  gsap.set(article, {
    minHeight: isPhone ? "500dvh" : isTabletOrPhone ? "460dvh" : "350vh"
  });

  if (mainTitle) {
    gsap.set(mainTitle, {
      opacity: 0,
      yPercent: 35,
      filter: "blur(2rem)"
    });
  }

  if (lines.length) {
    gsap.set(lines, {
      opacity: 0,
      yPercent: 70,
      filter: "blur(2rem)"
    });
  }

  if (textBlocks) {
    gsap.set(textBlocks, {
      opacity: 1,
      yPercent: 0,
      filter: "blur(0rem)"
    });
  }

  if (filler) {
    gsap.set(filler, {
      opacity: 1,
      yPercent: 0,
      filter: "none"
    });
  }

  if (fillerText.length) {
    gsap.set(fillerText, {
      opacity: 0,
      yPercent: 35,
      filter: "blur(2rem)"
    });
  }

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: article,
      start: "top top",
      end: "bottom bottom",
      scrub: 0.5
    }
  });

  if (mainTitle) {
    tl.fromTo(
      mainTitle,
      {
        opacity: 0,
        yPercent: 35,
        filter: "blur(4rem)"
      },
      {
        opacity: 1,
        yPercent: isTabletOrPhone ? -16 : -8,
        filter: "blur(0rem)",
        duration: 0.14,
        overwrite: "auto"
      },
      0.07
    );

    tl.to(
      mainTitle,
      {
        opacity: 0,
        yPercent: isTabletOrPhone ? -95 : -70,
        filter: "blur(4rem)",
        duration: 0.16,
        overwrite: "auto"
      },
      0.45
    );
  }

  lines.forEach((line, index) => {
    const enterAt = isTabletOrPhone ? 0.16 + index * 0.05 : 0.25 + index * 0.038;
    const exitAt = isTabletOrPhone ? 0.60 + index * 0.048 : 0.61 + index * 0.045;

    tl.fromTo(
      line,
      {
        opacity: 0,
        yPercent: 70,
        filter: "blur(2rem)"
      },
      {
        opacity: 1,
        yPercent: 0,
        filter: "blur(0rem)",
        duration: 0.08,
        overwrite: "auto"
      },
      enterAt
    );

    tl.to(
      line,
      {
        opacity: 0,
        yPercent: isTabletOrPhone ? -58 : -45,
        filter: "blur(3rem)",
        duration: 0.06,
        overwrite: "auto"
      },
      exitAt
    );
  });

  if (textBlocks) {
    tl.to(
      textBlocks,
      {
        opacity: 0,
        yPercent: isTabletOrPhone ? -42 : -30,
        filter: "blur(3rem)",
        duration: 0.08,
        overwrite: "auto"
      },
      0.92
    );
  }

  if (filler && fillerText.length) {
    tl.fromTo(
      fillerText,
      {
        opacity: 0,
        yPercent: 35,
        filter: "blur(4rem)"
      },
      {
        opacity: 1,
        yPercent: 0,
        filter: "blur(0rem)",
        duration: 0.10,
        overwrite: "auto"
      },
      0.76
    );

    tl.to(
      fillerText,
      {
        opacity: 0,
        yPercent: isTabletOrPhone ? -62 : -45,
        filter: "blur(4rem)",
        duration: 0.38,
        overwrite: "auto"
      },
      0.001
    );
  }
}

function animateFinalArticle(gsap, article) {
  if (!article) return;

  const fixed = article.querySelector(".fixed");
  const finalText = article.querySelectorAll(".content h1, .content h2, .content h3, .content > p");

  if (!fixed) return;

  const isServices = Boolean(article.closest(".services-page"));

  gsap.set(finalText, {
    opacity: 0,
    filter: "blur(2rem)",
    yPercent: 35
  });

  gsap.set(fixed, {
    opacity: 0,
    filter: "blur(0rem)",
    x: 0,
    y: 0,
    yPercent: 0,
    clipPath: "ellipse(220% 200% at 50% 300%)",
    zIndex: 6
  });

  gsap.fromTo(
    fixed,
    {
      opacity: 0,
      filter: "blur(0rem)",
      clipPath: "ellipse(220% 200% at 50% 300%)"
    },
    {
      opacity: 1,
      filter: "blur(0rem)",
      clipPath: "ellipse(220% 200% at 50% 175%)",
      overwrite: "auto",
      immediateRender: false,
      scrollTrigger: {
        trigger: article,
        start: isServices ? "top 90%" : "top 80%",
        end: isServices ? "top 30%" : "top 20%",
        scrub: isServices ? 0.3 : 0.5
      }
    }
  );
}

/* LOOP TO TOP WHEN BOTTOM IS REACHED */
function initLoopToTopOnBottom() {
  const root = document.querySelector(".external-scroll-animation");
  if (!root) return;

  let isLooping = false;

  window.addEventListener(
    "scroll",
    () => {
      if (isLooping) return;

      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const viewportHeight = window.innerHeight;
      const pageHeight = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight
      );

      const bottomReached = scrollTop + viewportHeight >= pageHeight - 10;

      if (!bottomReached) return;

      isLooping = true;
      root.classList.add("is-reset-cover");

      setTimeout(() => {
        window.scrollTo({
          top: 0,
          left: 0,
          behavior: "auto"
        });

        if (window.ScrollTrigger) {
          window.ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
        }

        resetExternalAnimationState(root);

        setTimeout(() => {
          runExternalScrollAnimation(root);

          if (window.ScrollTrigger) {
            window.ScrollTrigger.refresh(true);
            window.ScrollTrigger.update();
          }

          root.classList.add("is-looping-in");

          requestAnimationFrame(() => {
            requestAnimationFrame(() => {
              root.classList.remove("is-reset-cover");
            });
          });

          setTimeout(() => {
            root.classList.remove("is-looping-in");
            isLooping = false;
          }, 620);
        }, 120);
      }, 460);
    },
    { passive: true }
  );
}

function resetExternalAnimationState(root) {
  if (!window.gsap) return;

  const gsap = window.gsap;

  gsap.set(root, {
    opacity: 1,
    backgroundColor: "#000"
  });

  gsap.set(root.querySelectorAll(".fixed"), {
    position: "fixed",
    inset: 0,
    x: 0,
    y: 0,
    yPercent: 0,
    opacity: 0,
    filter: "blur(0rem)",
    zIndex: 1
  });

  gsap.set(root.querySelectorAll(".fixed img"), {
    opacity: 1,
    visibility: "visible",
    scale: 1,
    x: 0,
    y: 0,
    yPercent: 0,
    zIndex: 2
  });

  gsap.set(
    root.querySelectorAll(
      "article .content h1, article .content h2, article .content h3, article .content > p, .text-blocks, .text-blocks p"
    ),
    {
      opacity: 0,
      yPercent: 35,
      filter: "blur(2rem)"
    }
  );

  gsap.set(root.querySelectorAll(".filler"), {
    opacity: 1,
    yPercent: 0,
    filter: "none"
  });

  gsap.set(root.querySelectorAll(".filler h1, .filler h2, .filler h3, .filler p"), {
    opacity: 0,
    yPercent: 35,
    filter: "blur(2rem)"
  });

  const firstFixed =
    root.querySelector(".external-panel-start .fixed") ||
    root.querySelector(":scope > section:first-of-type .fixed");

  const firstText = root.querySelectorAll(
    ".external-panel-start .content h1, .external-panel-start .content h2, .external-panel-start .content h3, .external-panel-start .content > p"
  );

  if (firstFixed) {
    gsap.set(firstFixed, {
      position: "fixed",
      opacity: 1,
      filter: "blur(0rem)",
      zIndex: 5,
      x: 0,
      y: 0,
      yPercent: 0,
      scaleX: 1,
      scaleY: 1
    });
  }

  if (firstText.length) {
    gsap.set(firstText, {
      opacity: 1,
      filter: "blur(0rem)",
      yPercent: 0
    });
  }
}
