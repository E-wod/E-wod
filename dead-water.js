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
    for (let i = 0; i < 70; i++) {
      const y = i * 3;
      glow(
        sin(i * 34 + t * 2) * y * 0.16,
        reflection + y,
        16 + noise(i, t) * 46,
        "#ff750a",
        power * (1 - i / 70) * noise(i, t * 4) * 0.86,
        0.055,
      );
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
  const camp = [271, 582],
    reflection = 67,
    lamp = [255, 229];
  const canvas = voyage.querySelector(".voyage-view"),
    ctx = canvas.getContext("2d", { alpha: false });
  const art = [];
  const atlas = new Image();
  atlas.src = "img/dead-water.webp";
  const sea = document.createElement("video");
  sea.muted = true;
  sea.loop = true;
  sea.playsInline = true;
  sea.preload = "auto";
  sea.src = "img/dead-water.mp4";
  const water = surface();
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
  // Composite the simulated ocean below the fixed ship, island or lighthouse.
  function ocean(scene, t) {
    ctx.drawImage(art[scene], 0, 0);
    const top = [670, 642, 783][scene];
    const fade = water.createLinearGradient(0, top, 0, top + 76);
    fade.addColorStop(0, "#0000");
    fade.addColorStop(1, "#000");
    water.clearRect(0, 0, W, H);
    if (sea.readyState < 2) return;
    water.drawImage(
      sea,
      0,
      43,
      506,
      scene === 2 ? 177 : 249,
      0,
      top,
      W,
      H - top,
    );
    water.globalCompositeOperation = "destination-in";
    water.fillStyle = fade;
    water.fillRect(0, top, W, H - top);
    water.globalCompositeOperation = "source-over";
    if (scene === 1) {
      const path = water.createLinearGradient(154, 0, 386, 0);
      path.addColorStop(0, "#0000");
      path.addColorStop(0.52, "#ff6010dd");
      path.addColorStop(1, "#0000");
      water.globalCompositeOperation = "source-atop";
      water.globalAlpha = 0.28;
      water.fillStyle = path;
      water.fillRect(0, top, W, H - top);
      water.globalAlpha = 1;
      water.globalCompositeOperation = "source-over";
    }
    ctx.drawImage(water.canvas, 0, 0);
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
  function windSpray(t) {
    ctx.save();
    ctx.fillStyle = "#e3f3ff";
    ctx.beginPath();
    ctx.rect(0, 395, 169, 295);
    ctx.clip();
    for (const [a, b, c, d] of particles) {
      const age = (t * (0.33 + 0.07 * d) + a * 0.19 + 0.44 * b) % 1;
      const life = age / (0.33 + c * 0.35);
      if (life >= 1) continue;
      const x = 121 + (b - 0.5) * 77 - (43 + 87 * d) * life;
      const y = 611 + 42 * (a - 0.5) - (55 + 128 * c) * 4 * life * (1 - life);
      const size = 0.35 + 0.89 * d;
      ctx.globalAlpha = 0.58 * sin(PI * life) * (1 - life);
      ctx.fillRect(x, y, size, size * (1 + 0.75 * Math.abs(1 - 2 * life)));
    }
    ctx.restore();
  }
  function sceneLayer(i, t, boost) {
    ocean(i, t);
    if (i === 0) {
      crash(t, 383, 715, 102, 77, 8 / 3, 0.49);
      crash(t + 0.4, 112, 687, 90, 42, 4 / 3, -0.67);
    } else if (i === 1) {
      fire(t, boost);
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      for (const x of [190, 348])
        glow(
          x,
          275,
          38,
          "#ff2810",
          0.12 + boost * 0.37 + 0.07 * sin(4 * t),
          0.52,
        );
      ctx.restore();
    } else {
      beam(t);
      windSpray(t);
      crash(t, 382, 815, 127, 84, 2.5, 0.49);
    }
    const shade = ctx.createLinearGradient(0, 773, 0, 1024);
    shade.addColorStop(0, "#01081500");
    shade.addColorStop(0.6, "#000611ae");
    shade.addColorStop(1, "#000914ed");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 773, W, 251);
    ctx.textAlign = "center";
    ctx.fillStyle = "white";
    ctx.font = "bold 43px Georgia,serif";
    ctx.fillText(titles[i].toUpperCase(), 253, 909, 462);
    ctx.fillStyle = "#b2cacc";
    ctx.font = "bold 13px Arial,sans-serif";
    ctx.letterSpacing = "2px";
    ctx.fillText(tags[i], 253, 936, 465);
    ctx.letterSpacing = "0px";
  }
  function render(p, t, boost) {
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
      sceneLayer(i, t, boost);
      ctx.restore();
    }
    ctx.textAlign = "center";
    ctx.font = "bold 12px Arial,sans-serif";
    ctx.letterSpacing = "3px";
    ctx.fillStyle = "#ffffffce";
    ctx.fillText(p > 1.88 ? "BLACKBEARD GRAPHICS" : "", 253, 992);
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#bbd8dc";
    ctx.fillRect(0, H - 3, (W * p) / 2, 3);
  }

  async function start() {
    await atlas.decode();
    for (const x of [1, 513, 1026]) {
      const plate = surface();
      plate.drawImage(atlas, x, 0, W, H, 0, 0, W, H);
      art.push(plate.canvas);
    }
    const cue = voyage.querySelector(".voyage-cue");
    const backdrop = voyage.querySelector(".voyage-backdrop");
    const background = backdrop.getContext("2d");
    const wide = matchMedia("(min-aspect-ratio: 54/100)");
    let last = 0,
      boost = 0,
      previous = 0,
      request,
      endTime;
    let startedAt = null;

    function paint(progress, seconds) {
      render(progress, seconds, boost);
      if (wide.matches)
        background.drawImage(canvas, 0, 0, backdrop.width, backdrop.height);
    }

    function cancelReturn() {
      endTime = null;
      voyage.classList.remove("returning");
    }

    function tick(ms) {
      if (ms - previous >= 15) {
        const distance = document.documentElement.scrollHeight - innerHeight;
        const target = 2 * clamp(scrollY / Math.max(1, distance));
        // Limit the speed of the wave even when a flick crosses an entire scene.
        const elapsed = Math.min(64, ms - previous);
        const gap = target - last;
        const step = Math.min(
          elapsed / 1450,
          Math.abs(gap) * (1 - Math.exp(-elapsed / 175)),
        );
        const progress =
          Math.abs(gap) < 0.001 ? target : last + Math.sign(gap) * step;
        if (progress === 0) {
          last = 0;
          update();
          return;
        }
        if (progress >= 1.88 && distance > 0 && scrollY >= distance - 2) {
          endTime ??= ms + sweepSeconds * 1000;
          if (ms >= endTime) voyage.classList.add("returning");
          if (ms >= endTime + 400) {
            window.scrollTo({ top: 0, behavior: "instant" });
            last = 0;
            update();
            return;
          }
        } else if (endTime != null) {
          cancelReturn();
        }
        boost = Math.min(
          1,
          boost * Math.exp(-(ms - previous) / 530) +
            Math.abs(progress - last) * 6,
        );
        paint(progress, (ms - startedAt) / 1000);
        previous = ms;
        last = progress;
      }
      request = requestAnimationFrame(tick);
    }

    function update() {
      const enabled = !reduced.matches;
      voyage.classList.toggle("playing", enabled);
      if (!enabled || document.hidden || (scrollY <= 0 && last === 0)) {
        cancelAnimationFrame(request);
        cancelReturn();
        sea.pause();
        startedAt = null;
        boost = last = previous = 0;
        voyage.classList.remove("started");
        if (enabled && !document.hidden) paint(0, 0);
      } else if (startedAt === null) {
        startedAt = previous = performance.now();
        voyage.classList.add("started");
        sea.play().catch(() => {});
        request = requestAnimationFrame(tick);
      }
    }
    cue.addEventListener("click", () =>
      window.scrollBy({ top: innerHeight * 0.95, behavior: "smooth" }),
    );
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    document.addEventListener("visibilitychange", update);
    reduced.addEventListener("change", update);
    update();
  }
  start().catch(() => voyage.classList.remove("playing"));
})();
