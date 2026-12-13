(() => {
  const voyage = document.getElementById("voyage");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  const W = 506,
    H = 1024;
  const clamp = (x) => Math.min(1, Math.max(0, x));
  const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const { sin, cos, PI } = Math;
  function surface(w = W, h = H) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c.getContext("2d", { willReadFrequently: true });
  }
  let seed = 44;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const field = Float32Array.from({ length: 65536 }, random);
  function noise(x, y) {
    const a = Math.floor(x),
      b = Math.floor(y),
      u = smooth(x - a),
      v = smooth(y - b);
    const k = (a + 256 * b) & 65535;
    return (
      (field[k] * (1 - u) + field[(k + 1) & 65535] * u) * (1 - v) +
      (field[(k + 256) & 65535] * (1 - u) + field[(k + 257) & 65535] * u) * v
    );
  }
  function glow(x, y, r, color, alpha, ratio = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ratio);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color);
    g.addColorStop(0.32, color + "69");
    g.addColorStop(1, color + "00");
    ctx.globalAlpha = clamp(alpha);
    ctx.fillStyle = g;
    ctx.fillRect(-r, -r, r * 2, r * 2);
    ctx.restore();
  }
  const flame = surface(150, 190),
    heat = flame.createImageData(150, 190);
  const particles = Array.from({ length: 1300 }, () => [
    random(),
    random(),
    random(),
    random(),
  ]);
  function fire(t, boost) {
    const power = 0.53 + 0.46 * boost + 0.055 * sin(t * 8) + 0.04 * sin(14 * t);
    const height = 153 * power;
    let k = 0;
    for (let y = 0; y < 190; y++) {
      const v = 1 - y / 190;
      const drift = sin(v * 5 - t * 4) * v * 0.08;
      for (let x = 0; x < 150; x++) {
        const u = x / 75 - 1 + drift;
        const a = noise(u * 3 + 52, v * 3 - t * 3);
        const b = noise(u * 9 + a * 4, v * 6 - t * 5);
        const c = noise(u * 23 + b * 3, v * 13 - t * 10);
        const d = noise(u * 47, v * 34 - t * 18);
        const bend = u + (a - 0.5) * (0.29 + v * 0.44) + 0.15 * (b - 0.5);
        const fuel =
          1.14 -
          v -
          Math.abs(bend) * 1.48 +
          (b - 0.54) * 0.62 +
          (c - 0.6) * 0.38 +
          (d - 0.5) * 0.13;
        heat.data[k++] = 255;
        heat.data[k++] = 20 + fuel * 360;
        heat.data[k++] = (fuel - 0.48) * 420;
        heat.data[k++] =
          255 *
          smooth(fuel * 5) *
          smooth((1 - v) * 16) *
          smooth((1 - Math.abs(u)) * 6) *
          smooth((1 - v) * 6) *
          smooth(v * 19);
      }
    }
    flame.putImageData(heat, 0, 0);
    ctx.save();
    ctx.translate(...camp);
    ctx.globalCompositeOperation = "screen";
    glow(0, -20, 160, "#ff4308", power * 0.78);
    glow(0, 0, 102, "#ff980f", power, 0.32);
    ctx.drawImage(flame.canvas, -66, -height + 5, 132, height);
    for (const [a, b, c, d] of particles.slice(0, 120)) {
      const life = (t * (0.4 + c * 0.6) + b) % 1;
      const x =
        (a - 0.5) * 80 + sin(life * 8 + d * 26) * 14 * life + life * life * 38;
      ctx.fillStyle = d > 0.4 ? "#ff8520" : "#ffdf75";
      ctx.globalAlpha = (1 - life) * power;
      ctx.fillRect(x, -life * height * 1.5, 1.8 * d + 0.5, 2 + c * 4);
    }
    ctx.restore();
  }
  const sweepSeconds = 3.76;
  function beam(t) {
    const angle = (t * 2 * PI) / sweepSeconds,
      front = sin(angle),
      side = cos(angle);
    const flash = Math.max(0, front) ** 44;
    ctx.save();
    ctx.translate(...lamp);
    ctx.globalCompositeOperation = "screen";
    const length = side * 640;
    const spread = 65 + Math.max(0, front) ** 6 * 220;
    const light = ctx.createLinearGradient(0, 0, length, front * 56);
    light.addColorStop(0, "#ffb596");
    light.addColorStop(0.5, "#ff493899");
    light.addColorStop(1, "#ff130900");
    ctx.fillStyle = light;
    ctx.globalAlpha =
      (0.53 + 0.42 * front) * smooth(Math.abs(side) * 7) * 0.065;
    for (let i = 0; i < 27; i++) {
      const radius = spread * (0.36 + i / 31);
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(length, front * 56 - radius);
      ctx.lineTo(length, front * 56 + radius);
      ctx.lineTo(0, 8);
      ctx.fill();
    }
    glow(0, 0, 88 + flash * 210, "#ff2610", 0.51 + flash * 0.47);
    glow(0, 0, 34 + flash * 58, "#ffd0a5", 0.86);
    glow(0, 0, 268, "#ff6653", flash, 0.022);
    glow(0, 0, 480, "#ff503d", flash * 0.39);
    ctx.restore();
  }
  function crash(t, x, y, width, height, period, direction) {
    const phase = (t / period) % 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalCompositeOperation = "screen";
    for (const [a, b, c, d] of particles) {
      const age = (phase - a * 0.24 + 1) % 1;
      const f = age / (0.42 + c * 0.55);
      if (f > 1) continue;
      const px = width * ((b - 0.5) * 0.85 + f * (direction + d - 0.5));
      const py =
        -4 * f * (1 - f) * height * (0.16 + 0.84 * c * c) +
        width * 0.22 * (a - 0.5);
      const radius = 0.25 + 0.97 * d;
      ctx.globalAlpha = (1 - f) * 0.52;
      ctx.fillStyle = "#ebf6ff";
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, 7);
      ctx.fill();
      if (d < 0.27) glow(px, py, 11 + f * 25, "#aecbdf", 0.028 * (1 - f));
    }
    ctx.restore();
  }
  const camp = [273, 589],
    lamp = [244, 162];
  const canvas = voyage.querySelector(".voyage-view"),
    ctx = canvas.getContext("2d", { alpha: false });
  const atlas = new Image();
  atlas.src = "img/dead-water.webp";
  const film = document.createElement("video");
  film.muted = true;
  film.loop = true;
  film.playsInline = true;
  film.preload = "auto";
  film.src = "img/dead-water.mp4";

  const mist = surface(480, 125);
  for (let y = 0; y < 125; y++)
    for (let x = 0; x < 480; x++) {
      const n =
        noise(x * 0.018, y * 0.041) +
        0.45 * noise(x * 0.048, y * 0.09) +
        0.18 * noise(x * 0.134, y * 0.18);
      mist.fillStyle =
        "rgba(180,202,211," +
        Math.max(0, n - 0.43) *
          Math.sin((PI * y) / 125) *
          Math.sin((PI * x) / 480) +
        ")";
      mist.fillRect(x, y, 1, 1);
    }
  // Each third of the film contains a complete synchronized scene.
  function drawScene(scene, t) {
    const source = film.readyState >= 2 ? film : atlas;
    ctx.drawImage(source, scene * W, 0, W, H, 0, 0, W, H);
    const top = [710, 690, 752][scene];
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = 0.23;
    for (let i = 0; i < 3; i++) {
      const x = ((t * 19 + i * 360) % 1080) - 490;
      ctx.drawImage(
        mist.canvas,
        x,
        top - 132 + 18 * sin(t * 0.6 + i),
        625,
        137,
      );
    }
    ctx.restore();
  }
  const titles = ["Graphic Design", "3D Modeling", "Animation & Video"];
  const tags = [
    "BRANDING   /   ILLUSTRATION",
    "CHARACTERS   /   ENVIRONMENTS",
    "MOTION GRAPHICS   /   EDITING",
  ];
  const endProgress = 2.52;
  function caption(i, progress, seconds) {
    const local = progress - i;
    const enter = i === 0 ? seconds / 0.8 : (local + 0.54) / 0.37;
    const leave = i === 2 ? (local - 0.3) / 0.21 : (local - 0.11) / 0.3;
    const title = titles[i].toUpperCase();
    ctx.save();
    ctx.font = "bold 43px Georgia,serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "white";
    const widths = Array.from(title, (letter) => ctx.measureText(letter).width);
    const length = widths.reduce((sum, w) => sum + w, 0);
    ctx.translate(W / 2, 909);
    ctx.scale(Math.min(1, 462 / length), 1);
    let x = -length / 2;
    for (let j = 0; j < title.length; j++) {
      const delay = (0.51 * j) / (title.length - 1);
      const show = smooth((enter - delay) / 0.49);
      const hide = smooth((leave - delay) / 0.49);
      ctx.globalAlpha = show * (1 - hide);
      ctx.fillText(title[j], x, 12 * (1 - show) - 10 * hide);
      x += widths[j];
    }
    ctx.restore();
    ctx.save();
    ctx.globalAlpha =
      smooth((enter - 0.44) / 0.56) * (1 - smooth(leave / 0.65));
    ctx.textAlign = "center";
    ctx.fillStyle = "#b2cacc";
    ctx.font = "bold 13px Arial,sans-serif";
    ctx.letterSpacing = "2px";
    ctx.fillText(tags[i], W / 2, 936, 465);
    ctx.restore();
  }

  function sceneLayer(i, t, boost, progress, seconds) {
    ctx.save();
    if (i > 0) {
      const remaining =
        1 -
        smooth(i === 1 ? (progress - 0.52) / 0.91 : (progress - 1.55) / 0.94);
      const scale = 1 + remaining * (i === 1 ? 0.26 : 0.24);
      ctx.translate(W / 2, H / 2);
      if (i === 2) ctx.rotate(-0.096 * remaining);
      ctx.scale(scale, scale);
      ctx.translate(-W / 2, -H / 2);
    }
    drawScene(i, t);
    if (i === 0) {
      crash(t, 375, 725, 102, 77, 8 / 3, 0.49);
      crash(t + 0.4, 112, 711, 90, 42, 4 / 3, -0.67);
    } else if (i === 1) {
      fire(t, boost);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const [x, y] of [
        [167, 243],
        [374, 232],
      ])
        glow(
          x,
          y,
          38,
          "#ff2810",
          0.12 + boost * 0.37 + 0.07 * sin(4 * t),
          0.52,
        );
      ctx.restore();
    } else {
      beam(t);
    }
    ctx.restore();
    const shade = ctx.createLinearGradient(0, 773, 0, 1024);
    shade.addColorStop(0, "#01081500");
    shade.addColorStop(0.6, "#000611ae");
    shade.addColorStop(1, "#000914ed");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 773, W, 251);
    caption(i, progress, seconds);
  }
  function render(p, t, boost, seconds) {
    for (let i = 0; i < 3; i++) {
      const fraction = i ? smooth((p - i + 0.69) / 0.57) : 1;
      if (!fraction || p > i + 0.88) continue;
      ctx.save();
      if (fraction < 1) {
        ctx.beginPath();
        for (let x = 0; x <= 510; x += 3) {
          const u = x / W;
          ctx.lineTo(
            x,
            H *
              (1.14 -
                1.4 * fraction +
                0.095 * (2 * u - 1) ** 2 +
                0.043 * sin(5 * u + t * 3) +
                0.015 * sin(13 * u - t * 4) +
                0.004 * sin(36 * u + t * 8)),
          );
        }
        ctx.lineTo(W, H + 100);
        ctx.lineTo(0, H + 100);
        ctx.closePath();
        ctx.shadowBlur = 24;
        ctx.shadowColor = "#89bbc6";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#d0ebef";
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.clip();
      }
      sceneLayer(i, t, boost, p, seconds);
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.font = "bold 12px Arial,sans-serif";
    ctx.letterSpacing = "3px";
    ctx.fillStyle = "#ffffffce";
    ctx.globalAlpha =
      smooth((p - 1.85) / 0.23) * (1 - smooth((p - 2.28) / 0.2));
    ctx.fillText("BLACKBEARD GRAPHICS", 253, 992);
    ctx.globalAlpha = 1;
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#bbd8dc";
    ctx.fillRect(0, H - 3, (W * p) / endProgress, 3);
  }

  async function start() {
    await atlas.decode();
    const cue = voyage.querySelector(".voyage-cue");
    const backdrop = voyage.querySelector(".voyage-backdrop");
    const background = backdrop.getContext("2d");
    const wide = matchMedia("(min-aspect-ratio: 54/100)");
    let last = 0,
      boost = 0,
      previous = 0,
      request;
    let startedAt = null;
    let introAt = performance.now();
    let restarting = false;
    const curtain = document.createElement("div");
    curtain.className = "voyage-curtain";
    curtain.setAttribute("aria-hidden", "true");
    document.body.append(curtain);

    function paint(progress, seconds) {
      render(progress, seconds, boost, (performance.now() - introAt) / 1000);
      if (wide.matches)
        background.drawImage(canvas, 0, 0, backdrop.width, backdrop.height);
    }

    async function restart() {
      restarting = true;
      const fade = curtain.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 520,
        easing: "ease-in-out",
        fill: "forwards",
      });
      await fade.finished;
      if (!reduced.matches) {
        window.scrollTo({ top: 0, behavior: "instant" });
        last = boost = 0;
        introAt = performance.now();
        voyage.classList.remove("started");
        paint(0, (introAt - startedAt) / 1000);
      }
      fade.cancel();
      if (!reduced.matches) {
        await curtain.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: 740,
          easing: "ease-out",
        }).finished;
      }
      restarting = false;
    }

    function onScroll() {
      voyage.classList.toggle("started", scrollY > 0);
    }

    function tick(ms) {
      if (ms - previous >= 15) {
        const distance = document.documentElement.scrollHeight - innerHeight;
        // Leave the final stretch of scrolling for the lighthouse.
        const atBottom = distance > 0 && scrollY >= distance - 1;
        const target = atBottom
          ? endProgress
          : endProgress * clamp(scrollY / Math.max(1, distance));
        // Limit the speed of the wave even when a flick crosses an entire scene.
        const elapsed = Math.min(64, ms - previous);
        const gap = target - last;
        const step = Math.min(
          elapsed / 1450,
          Math.abs(gap) * (1 - Math.exp(-elapsed / 175)),
        );
        const progress =
          Math.abs(gap) < 0.001 ? target : last + Math.sign(gap) * step;
        boost = Math.min(
          1,
          boost * Math.exp(-(ms - previous) / 530) +
            Math.abs(progress - last) * 6,
        );
        paint(progress, (ms - startedAt) / 1000);
        previous = ms;
        last = progress;
        if (atBottom && progress >= 2.31 && !restarting) restart();
      }
      request = requestAnimationFrame(tick);
    }

    function playFilm() {
      if (!document.hidden && !reduced.matches && film.paused)
        film.play().catch(() => {});
    }

    function update() {
      voyage.classList.toggle("playing", !reduced.matches);
      cancelAnimationFrame(request);
      if (document.hidden || reduced.matches) {
        film.pause();
        return;
      }
      startedAt ??= performance.now();
      previous = performance.now();
      onScroll();
      playFilm();
      request = requestAnimationFrame(tick);
    }
    cue.addEventListener("click", () =>
      window.scrollBy({ top: innerHeight * 0.79, behavior: "smooth" }),
    );
    window.addEventListener("scroll", onScroll, { passive: true });
    voyage.addEventListener("pointerdown", playFilm, { passive: true });
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    update();
  }
  start().catch(() => voyage.classList.remove("playing"));
})();
