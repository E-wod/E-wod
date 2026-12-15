(() => {
  const movie = document.getElementById("storm");
  const control = document.getElementById("storm-control");
  const header = document.querySelector(".header");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let enabled = !motion.matches;
  let ready = !document.querySelector(".splash-screen");
  let visible = false;

  function fit() {
    const height = Math.ceil(header.getBoundingClientRect().height);
    movie.parentElement.style.setProperty("--header-height", height + "px");
  }
  fit();
  new ResizeObserver(fit).observe(header);

  function updateLabel() {
    control.textContent = movie.paused ? "Play animation" : "Pause animation";
  }

  async function sync() {
    if (!ready || !enabled || !visible || document.hidden) {
      movie.pause();
      return;
    }
    if (!movie.hasAttribute("src")) movie.src = movie.dataset.src;
    try {
      await movie.play();
    } catch (error) {
      if (error.name !== "AbortError") enabled = false;
      updateLabel();
    }
  }

  function toggle() {
    enabled = movie.paused;
    sync();
  }

  movie.addEventListener("play", updateLabel);
  movie.addEventListener("pause", updateLabel);
  movie.addEventListener("click", toggle);
  control.addEventListener("click", toggle);
  control.hidden = false;
  movie.addEventListener("error", () => {
    enabled = false;
    control.hidden = true;
    movie.removeEventListener("click", toggle);
    movie.removeAttribute("src");
    movie.load();
  });
  motion.addEventListener("change", () => {
    enabled = !motion.matches;
    sync();
  });
  document.addEventListener("visibilitychange", sync);
  document.addEventListener("splashcomplete", () => {
    ready = true;
    sync();
  }, { once: true });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(movie);
})();
