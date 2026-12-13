(() => {
  const root = document.querySelector("#voyage");
  const stage = root.querySelector(".stage");
  const canvas = stage.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const scenes = [...stage.querySelectorAll(".scene")];
  const images = scenes.slice(0, 3).map((scene) => scene.querySelector("img"));
  const hint = stage.querySelector(".hint");
  const bar = stage.querySelector(".progress");
  const restart = stage.querySelector(".restart");
  const header = document.querySelector(".header");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (x) => Math.max(0, Math.min(x, 1));
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  let w,
    h,
    clock = 0,
    last = 0,
    frame,
    ready = false;

  function wave(p, t) {
    const base = (1.19 - p * 1.43) * h;
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const u = i / 90;
      const y =
        base +
        h *
          (0.095 * (2 * u - 1) ** 2 +
            0.043 * Math.sin(5 * u + t * 3) +
            0.015 * Math.sin(13 * u - t * 4) +
            0.004 * Math.sin(36 * u + t * 8));
      ctx.lineTo(u * w, y);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
  }

  function glow(x, y, r, color) {
    const light = ctx.createRadialGradient(x, y, 0, x, y, r);
    light.addColorStop(0, color);
    light.addColorStop(1, "transparent");
    ctx.fillStyle = light;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  }

  function fire() {
    const surge = 1 + 0.14 * Math.sin(9 * clock) + 0.08 * Math.sin(17 * clock);
    ctx.save();
    ctx.translate(249, 619);
    ctx.scale(1, surge);
    glow(0, -20, 119, "#ff6100bc");
    for (let n = 0; n < 15; n++) {
      const x = Math.sin(n * 13) * 26;
      const height =
        (86 - Math.abs(x) * 2) * (0.77 + 0.23 * Math.sin(clock * 10 + n));
      const wind = 12 * Math.sin(clock * 7 + n);
      ctx.beginPath();
      ctx.moveTo(x - 11, 0);
      ctx.bezierCurveTo(
        x - 19,
        -18,
        x + wind,
        -height * 0.65,
        x - wind,
        -height,
      );
      ctx.quadraticCurveTo(x + wind + 19, -height * 0.25, x + 8, 0);
      ctx.fillStyle = n % 2 ? "#ff59005c" : "#ff95005c";
      ctx.fill();
    }
    glow(0, -6, 35, "#fff9ac");
    for (let n = 1; n <= 36; n++) {
      const age = (clock * 0.64 + n * 0.618) % 1;
      ctx.globalAlpha = 1 - age;
      ctx.fillStyle = "#ffb945";
      ctx.fillRect(
        32 * Math.sin(n * 19 + age * 2) + 15 * age,
        -age * 135,
        1.8,
        4,
      );
    }
    ctx.restore();
  }

  function beacon() {
    ctx.save();
    ctx.translate(276, 151);
    const angle = clock * 1.25;
    ctx.globalAlpha = 0.65 + 0.35 * Math.sin(angle);
    ctx.rotate(Math.atan2(0.24 * Math.sin(angle), Math.cos(angle)) - 0.22);
    const ray = ctx.createLinearGradient(0, 0, 440, 0);
    ray.addColorStop(0, "#fff3bc");
    ray.addColorStop(1, "#ffd99100");
    ctx.fillStyle = ray;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(440, -73);
    ctx.lineTo(440, 73);
    ctx.fill();
    glow(0, 0, 45 + 55 * Math.max(0, Math.sin(angle)) ** 6, "#ffe89f");
    ctx.restore();
  }

  function scene(index, local) {
    const art = images[index];
    const wide = w >= h;
    const width =
      (wide ? Math.min(w * 0.74, h * 1.08) : Math.max(w * 1.06, h * 0.52)) *
      (1 + 0.045 * local);
    const scale = width / art.naturalWidth;
    const height = 1024 * scale;
    const left = wide ? w * 0.71 - width / 2 : (w - width) / 2;
    const focus = [0.54, 0.51, 0.25][index];
    const top = Math.min(
      0,
      Math.max(h - height, h * 0.42 - height * (focus + 0.025 * local)),
    );
    ctx.fillStyle = "#03121d";
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.rect(0, 0, 506, 1024);
    ctx.clip();
    ctx.drawImage(art, 0, 0, 506, 1024);
    // Offset narrow horizontal bands below each waterline, increasing toward the viewer.
    const horizon = [660, 722, 826][index];
    for (let y = horizon; y < 1024; y += 4) {
      const depth = (y - horizon) / (1024 - horizon);
      const shift =
        depth *
        (5 * Math.sin(y * 0.1 + clock * 2) +
          3 * Math.cos(y * 0.24 - clock * 3));
      ctx.drawImage(art, 0, y, 506, 4, shift, y, 506, 4);
    }
    ctx.globalCompositeOperation = "screen";
    if (index === 1) fire();
    if (index === 2) beacon();
    if (index === 0) {
      for (const [x, y] of [
        [297, 446],
        [448, 455],
        [79, 511],
      ])
        glow(x, y, 25 + 6 * Math.sin(clock * 5 + x), "#ffac35ac");
    }
    ctx.restore();
    if (wide) {
      const shade = ctx.createLinearGradient(left, 0, left + width, 0);
      shade.addColorStop(0, "#03121d");
      shade.addColorStop(0.31, "#03121d00");
      shade.addColorStop(0.78, "#03121d00");
      shade.addColorStop(1, "#03121d");
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    }
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0.49, "#02091200");
    shade.addColorStop(0.83, wide ? "#02091244" : "#020912cc");
    shade.addColorStop(1, "#020912fa");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  }

  function render() {
    const t =
      3 *
      clamp(
        scrollY /
          Math.max(1, document.documentElement.scrollHeight - innerHeight),
      );
    for (let i = 0; i < 3; i++) {
      const reveal = i ? smooth((t - i + 0.69) / 0.66) : 1;
      if (!reveal || t > i + 1) continue;
      ctx.save();
      if (reveal < 1) {
        wave(reveal, t + clock * 0.07);
        ctx.shadowBlur = 14;
        ctx.shadowColor = "#38edff";
        ctx.strokeStyle = "#a0ffff";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.clip();
      }
      scene(i, t - i);
      ctx.restore();
    }
    const end = smooth((t - 2.37) / 0.6);
    ctx.fillStyle = "rgba(0,7,17," + end * 0.81 + ")";
    ctx.fillRect(0, 0, w, h);
    scenes.forEach((el, i) => {
      const opacity =
        i === 3
          ? end
          : smooth((t - i + 0.32) / 0.29) * (1 - smooth((t - i - 0.29) / 0.4));
      el.style.opacity = opacity;
      el.style.setProperty(
        "--lift",
        i === 3 ? "0" : ((i - t) * h * 0.1) / (w / innerWidth) + "px",
      );
      el.inert = opacity < 0.5;
      el.style.pointerEvents = el.inert ? "none" : "auto";
    });
    restart.hidden = t < 2.94;
    hint.style.opacity = 1 - clamp(t / 0.38);
    bar.style.transform = "scaleX(" + t / 3 + ")";
  }
  function tick(now) {
    if (now - last >= 32) {
      clock = now / 1000;
      last = now;
      render();
    }
    frame = requestAnimationFrame(tick);
  }
  function resize() {
    if (!ready || reduced.matches) return;
    root.style.setProperty("--header-height", header.offsetHeight + "px");
    const ratio = Math.min(
      devicePixelRatio,
      2,
      1600 / Math.max(innerWidth, innerHeight),
    );
    w = canvas.width = Math.max(1, Math.round(stage.clientWidth * ratio));
    h = canvas.height = Math.max(1, Math.round(stage.clientHeight * ratio));
    render();
  }
  function configure() {
    cancelAnimationFrame(frame);
    const active = ready && !reduced.matches;
    root.classList.toggle("active", active);
    if (active) {
      resize();
      if (!document.hidden) frame = requestAnimationFrame(tick);
    } else {
      scenes.forEach((el) => {
        el.inert = false;
        el.removeAttribute("style");
      });
    }
  }
  restart.onclick = (event) => {
    event.preventDefault();
    scrollTo({ top: 0, behavior: "smooth" });
  };
  if (!ctx) return;
  Promise.all(images.map((img) => img.decode()))
    .then(() => {
      ready = true;
      configure();
      new ResizeObserver(resize).observe(header);
      addEventListener("resize", resize);
      document.addEventListener("visibilitychange", configure);
      reduced.addEventListener("change", configure);
    })
    .catch(() => {
      ready = false;
      configure();
    });
})();
