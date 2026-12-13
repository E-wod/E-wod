(() => {
  const voyage = document.getElementById("voyage");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) return;
  const H = 1024;
  let W = 1536;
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
    scene.save();
    scene.translate(x, y);
    scene.scale(1, ratio);
    const g = scene.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, color);
    g.addColorStop(0.32, color + "69");
    g.addColorStop(1, color + "00");
    scene.globalAlpha = clamp(alpha);
    scene.fillStyle = g;
    scene.fillRect(-r, -r, r * 2, r * 2);
    scene.restore();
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
    scene.save();
    scene.translate(...camp);
    scene.globalCompositeOperation = "screen";
    glow(0, -20, 160, "#ff4308", power * 0.78);
    glow(0, 0, 102, "#ff980f", power, 0.32);
    scene.drawImage(flame.canvas, -66, -height + 5, 132, height);
    for (const [a, b, c, d] of particles.slice(0, 120)) {
      const life = (t * (0.4 + c * 0.6) + b) % 1;
      const x =
        (a - 0.5) * 80 + sin(life * 8 + d * 26) * 14 * life + life * life * 38;
      scene.fillStyle = d > 0.4 ? "#ff8520" : "#ffdf75";
      scene.globalAlpha = (1 - life) * power;
      scene.fillRect(x, -life * height * 1.5, 1.8 * d + 0.5, 2 + c * 4);
    }
    scene.restore();
  }
  const sweepSeconds = 3.76;
  function beam(t) {
    const angle = (t * 2 * PI) / sweepSeconds,
      front = sin(angle),
      side = cos(angle);
    const flash = Math.max(0, front) ** 44;
    scene.save();
    scene.translate(...lamp);
    scene.globalCompositeOperation = "screen";
    const length = side * 1040;
    const spread = 65 + Math.max(0, front) ** 6 * 220;
    const light = scene.createLinearGradient(0, 0, length, front * 56);
    light.addColorStop(0, "#ffb596");
    light.addColorStop(0.5, "#ff493899");
    light.addColorStop(1, "#ff130900");
    scene.fillStyle = light;
    scene.globalAlpha =
      (0.53 + 0.42 * front) * smooth(Math.abs(side) * 7) * 0.065;
    for (let i = 0; i < 27; i++) {
      const radius = spread * (0.36 + i / 31);
      scene.beginPath();
      scene.moveTo(0, -8);
      scene.lineTo(length, front * 56 - radius);
      scene.lineTo(length, front * 56 + radius);
      scene.lineTo(0, 8);
      scene.fill();
    }
    glow(0, 0, 88 + flash * 210, "#ff2610", 0.51 + flash * 0.47);
    glow(0, 0, 34 + flash * 58, "#ffd0a5", 0.86);
    glow(0, 0, 268, "#ff6653", flash, 0.022);
    glow(0, 0, 480, "#ff503d", flash * 0.39);
    scene.restore();
  }
  function crash(t, x, y, width, height, period, direction) {
    const phase = (t / period) % 1;
    scene.save();
    scene.translate(x, y);
    scene.globalCompositeOperation = "screen";
    for (const [a, b, c, d] of particles) {
      const age = (phase - a * 0.24 + 1) % 1;
      const f = age / (0.42 + c * 0.55);
      if (f > 1) continue;
      const px = width * ((b - 0.5) * 0.85 + f * (direction + d - 0.5));
      const py =
        -4 * f * (1 - f) * height * (0.16 + 0.84 * c * c) +
        width * 0.22 * (a - 0.5);
      const radius = 0.25 + 0.97 * d;
      scene.globalAlpha = (1 - f) * 0.52;
      scene.fillStyle = "#ebf6ff";
      scene.beginPath();
      scene.arc(px, py, radius, 0, 7);
      scene.fill();
      if (d < 0.27) glow(px, py, 11 + f * 25, "#aecbdf", 0.028 * (1 - f));
    }
    scene.restore();
  }
  const camp = [770, 696],
    lamp = [771, 198];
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
  // Project the scene onto a depth mesh. The camera travels on a horizontal
  // arc around the tower. The horizon is the fixed vertical vanishing level.
  function lighthouseCamera() {
    const output = document.createElement("canvas");
    output.width = 1536;
    output.height = 1024;
    const gl = output.getContext("webgl2", { alpha: false, antialias: false });
    if (!gl) return null;

    const program = gl.createProgram();
    function shader(type, code) {
      const stage = gl.createShader(type);
      gl.shaderSource(stage, code);
      gl.compileShader(stage);
      gl.attachShader(program, stage);
      gl.deleteShader(stage);
    }
    shader(
      gl.VERTEX_SHADER,
      `#version 300 es
      uniform float angle;
      uniform float distanceToTower;
      out vec2 uv;
      void main() {
        // A 192 x 128 mesh with eight-pixel spacing.
        vec2 pixel=vec2(gl_VertexID%193,gl_VertexID/193)*8.;
        uv=pixel/vec2(1536.,1024.);
        vec2 offset=pixel-vec2(771.,678.);
        float radius=clamp(45.+(pixel.y-180.)*.10,42.,91.);
        float side=abs(offset.x);
        float cylinder=sqrt(max(radius*radius-side*side,0.));
        float air=(1.-smoothstep(480.,694.,pixel.y))*smoothstep(radius,radius+335.,side);
        float depth=1.-cylinder/1230.+.95*air;
        float sea=smoothstep(745.,1024.,pixel.y);
        depth=mix(depth,.61,sea);
        vec3 point=vec3(offset*depth/1230.,depth-1.);
        float cs=cos(angle),sn=sin(angle);
        vec3 view=vec3(cs*point.x+sn*point.z,point.y,distanceToTower+cs*point.z-sn*point.x);
        vec2 projected=view.xy*1230./view.z+vec2(771.,678.);
        // Ease the projection into the overscan at the image boundaries.
        vec2 edge=min(uv,1.-uv);
        projected=mix(pixel,projected,smoothstep(vec2(0.),vec2(.21,.13),edge));
        // The distant sky translates as a unit to preserve the moon's shape.
        float sky=(1.-smoothstep(310.,608.,pixel.x))*(1.-smoothstep(380.,660.,pixel.y));
        vec2 skyPixel=pixel+vec2(220.*sn*smoothstep(0.,140.,pixel.x),0.);
        projected=mix(projected,skyPixel,sky);
        gl_Position=vec4(projected/vec2(768.,-512.)+vec2(-1.,1.),0.,1.);
      }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `#version 300 es
      precision highp float;
      in vec2 uv;
      uniform sampler2D picture;
      out vec4 color;
      void main() { color=texture(picture,uv); }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const triangles = new Uint16Array(192 * 128 * 6);
    for (let row = 0; row < 128; row++) {
      for (let col = 0; col < 192; col++) {
        const a = row * 193 + col;
        triangles.set(
          [a, a + 1, a + 193, a + 193, a + 1, a + 194],
          (row * 192 + col) * 6,
        );
      }
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, triangles, gl.STATIC_DRAW);
    const angle = gl.getUniformLocation(program, "angle");
    const radius = gl.getUniformLocation(program, "distanceToTower");
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return (picture, travel) => {
      if (gl.isContextLost()) return picture;
      gl.uniform1f(angle, (travel - 0.5) * 0.32);
      gl.uniform1f(radius, 0.93 + 0.07 * travel);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        picture,
      );
      gl.drawElements(gl.TRIANGLES, triangles.length, gl.UNSIGNED_SHORT, 0);
      return output;
    };
  }

  const scene = document
    .createElement("canvas")
    .getContext("2d", { alpha: false });
  scene.canvas.width = 1536;
  scene.canvas.height = 1024;
  const orbit = lighthouseCamera();

  function drawScene(i, t) {
    scene.drawImage(atlas, 0, i * 1024, 1536, 1024, 0, 0, 1536, 1024);
    // The three moving strips share one clock and match the stills at y=512.
    if (film.readyState >= 2) {
      const band = film.videoHeight / 3;
      scene.drawImage(
        film,
        0,
        i * band,
        film.videoWidth,
        band,
        0,
        512,
        1536,
        512,
      );
    }
    scene.save();
    scene.globalCompositeOperation = "screen";
    scene.globalAlpha = 0.18;
    for (let j = 0; j < 5; j++) {
      const x = ((t * 19 + j * 480) % 2400) - 760;
      scene.drawImage(mist.canvas, x, 575 + 18 * sin(t * 0.6 + j), 760, 142);
    }
    scene.restore();
  }

  function compose(i, progress) {
    const travel = smooth(
      (progress - (i === 1 ? 0.53 : 1.51)) / (i === 1 ? 0.87 : 0.96),
    );
    const picture =
      i === 2 && orbit ? orbit(scene.canvas, travel) : scene.canvas;
    const zoom = i === 0 ? 1 : 1 + (1 - travel) * (i === 1 ? 0.22 : 0.075);
    const scale = Math.min(1.12, Math.max(1, W / 1536)) * zoom;
    const sideRoom = Math.max(0, 1536 * scale - W) / 2;
    const subjectOffset =
      i === 0 ? 33 : i === 1 ? 18 * (1 - travel) : 85 * travel - 41;
    const shift =
      Math.min(sideRoom, Math.abs(subjectOffset)) * Math.sign(subjectOffset);
    const top = -(scale - 1) * (i === 1 ? 490 : 215);
    const width = 1536 * scale;
    const height = 1024 * scale;
    if (width >= W) {
      ctx.drawImage(picture, (W - width) / 2 - shift, top, width, height);
      return;
    }
    // Expand peripheral scenery on ultrawide screens, preserving the focal subject.
    const left = i === 2 ? 132 : 328;
    const right = 328;
    const middle = 1536 - left - right;
    const extra = (W - width) / (left + right);
    const boundary = left * (scale + extra);
    const far = boundary + middle * scale;
    ctx.drawImage(picture, 0, 0, left, H, 0, top, boundary + 1, height);
    ctx.drawImage(
      picture,
      1536 - right,
      0,
      right,
      H,
      far - 1,
      top,
      W - far + 1,
      height,
    );
    ctx.drawImage(
      picture,
      left,
      0,
      middle,
      H,
      boundary,
      top,
      middle * scale,
      height,
    );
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
    ctx.font = "bold " + Math.min(64, W * 0.1) + "px Georgia,serif";
    ctx.textAlign = "left";
    ctx.fillStyle = "white";
    const widths = Array.from(title, (letter) => ctx.measureText(letter).width);
    const length = widths.reduce((sum, w) => sum + w, 0);
    ctx.translate(W / 2, W > 850 ? 881 : 900);
    ctx.scale(Math.min(1, (W * 0.92) / length), 1);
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
    ctx.font = "bold " + Math.min(20, W * 0.029) + "px Arial,sans-serif";
    ctx.letterSpacing = "2px";
    ctx.fillText(tags[i], W / 2, 932, W * 0.95);
    ctx.restore();
  }

  function sceneLayer(i, t, boost, progress, seconds) {
    drawScene(i, t);
    if (i === 0) {
      crash(t, 913, 751, 102, 77, 8 / 3, 0.49);
      crash(t + 0.4, 599, 739, 90, 42, 4 / 3, -0.67);
    } else if (i === 1) {
      fire(t, boost);
      scene.save();
      scene.globalCompositeOperation = "screen";
      for (const [x, y] of [
        [652, 303],
        [891, 300],
      ])
        glow(
          x,
          y,
          38,
          "#ff2810",
          0.12 + boost * 0.37 + 0.07 * sin(4 * t),
          0.52,
        );
      scene.restore();
    } else {
      beam(t);
    }
    compose(i, progress);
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
        for (let x = 0; x <= W + 4; x += 4) {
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
    ctx.fillText("BLACKBEARD GRAPHICS", W / 2, 992);
    ctx.globalAlpha = 1;
    ctx.letterSpacing = "0px";
    ctx.fillStyle = "#bbd8dc";
    ctx.fillRect(0, H - 3, (W * p) / endProgress, 3);
  }

  async function start() {
    await atlas.decode();
    const cue = voyage.querySelector(".voyage-cue");
    const resize = () => {
      const width = canvas.clientWidth,
        height = canvas.clientHeight;
      if (!width || !height) return;
      const ratio = Math.min(devicePixelRatio, 1920 / width, 1600 / height);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      W = (H * canvas.width) / canvas.height;
      ctx.setTransform(canvas.height / H, 0, 0, canvas.height / H, 0, 0);
    };
    new ResizeObserver(resize).observe(canvas);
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
      if (ms - previous >= 30) {
        const distance = document.documentElement.scrollHeight - innerHeight;
        // Leave the final stretch of scrolling for the lighthouse.
        const atBottom = distance > 0 && scrollY >= distance - 1;
        const target = atBottom
          ? endProgress
          : endProgress * clamp(scrollY / Math.max(1, distance));
        // Limit the speed of the wave even when a flick crosses an entire scene.
        const elapsed = Math.min(250, ms - previous);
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
      resize();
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
