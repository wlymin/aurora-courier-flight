/* Aurora Courier — Lantern Run over Mirelle Bay.
   An original offline flight game: fly the evening lantern run through
   eight glowing rings over the valley, coast and harbour town, then
   land on the courier strip. Chase or cockpit camera, keyboard and
   mouse, synthesized sound, no network and no assets. */
"use strict";
(function () {
  const W = 1280, H = 800, F = 880;              // canvas + focal length
  const canvas = document.getElementById("sky");
  const ctx = canvas.getContext("2d");
  const clamp = AC.clamp, lerp = AC.lerp;
  const DEG = Math.PI / 180;

  const town = AC.buildTown();
  const clouds = AC.buildClouds();
  const trees = [];
  for (let gx = -19; gx <= 19; gx++) {
    for (let gz = -22; gz <= 72; gz++) {
      if (AC.hash2(gx, gz) < 0.6) continue;
      const x = gx * 95 + AC.hash2(gx, gz + 9) * 60;
      const z = gz * 95 + AC.hash2(gx + 4, gz) * 60;
      const h = AC.terrainHeight(x, z);
      if (h < 14 || h > 265) continue;
      if (Math.abs(x - AC.riverX(z)) < 70) continue;
      if (Math.abs(x) < 150 && z > 4700) continue;
      trees.push({ x, z, h });
    }
  }

  const game = {
    mode: "title",            // title | flying | win | lose
    camera: "chase",          // chase | cockpit
    time: 0, runTime: 0, score: 0,
    ringsPassed: [], nextRing: 0,
    message: "", messageUntil: 0, warn: "",
    endTitle: "", endReason: "", landingGrade: "",
    shake: 0, flash: 0, shot: null,
    plane: null,
  };

  function freshPlane() {
    return {
      x: 0, y: 185, z: -1350, heading: 0, pitch: 0.02, roll: 0,
      speed: 58, throttle: 0.62, hull: 100, vy: 0,
    };
  }
  function reset() {
    game.plane = freshPlane();
    game.ringsPassed = AC.RINGS.map(() => false);
    game.nextRing = 0;
    game.runTime = 0; game.score = 0;
    game.message = ""; game.warn = ""; game.shake = 0;
  }
  reset();

  /* ---------- input ---------- */
  const keys = {};
  const mouse = { x: W / 2, y: H / 2, down: false, seen: false };
  const buttons = [];
  addEventListener("keydown", (e) => {
    keys[e.code] = true;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    AC.Audio.start();
    if (e.code === "Enter" && game.mode !== "flying") startFlight();
    if (e.code === "KeyR" && game.mode !== "title") startFlight();
    if (e.code === "KeyC" && game.mode === "flying")
      game.camera = game.camera === "chase" ? "cockpit" : "chase";
    if (e.code === "KeyM") flash(AC.Audio.toggleMute() ? "Sound off" : "Sound on");
  });
  addEventListener("keyup", (e) => { keys[e.code] = false; });
  function canvasPos(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * W / r.width, y: (e.clientY - r.top) * H / r.height };
  }
  canvas.addEventListener("pointermove", (e) => {
    const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.seen = true;
  });
  canvas.addEventListener("pointerdown", (e) => {
    const p = canvasPos(e); mouse.x = p.x; mouse.y = p.y; mouse.down = true; mouse.seen = true;
    AC.Audio.start();
    for (const b of buttons)
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { b.action(); return; }
  });
  addEventListener("pointerup", () => { mouse.down = false; });

  function flash(text, secs) {
    game.message = text;
    game.messageUntil = game.time + (secs || 2.4);
  }
  function startFlight() {
    reset();
    game.mode = "flying";
    AC.Audio.start();
    flash("Follow the lantern rings north — then land on the strip", 3.6);
  }
  function endFlight(win, title, reason) {
    game.mode = win ? "win" : "lose";
    game.endTitle = title; game.endReason = reason;
    if (win) AC.Audio.fanfare(); else AC.Audio.thud();
  }

  /* ---------- camera + projection ---------- */
  let cam = null;
  function updateCamera() {
    const p = game.plane;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    let cx, cy, cz, pitch;
    if (game.camera === "cockpit" && game.mode === "flying") {
      cx = p.x + fx * 4; cy = p.y + 2.2; cz = p.z + fz * 4; pitch = p.pitch;
    } else {
      cx = p.x - fx * 52; cy = p.y + 15; cz = p.z - fz * 52;
      pitch = p.pitch * 0.5 - 0.055;
    }
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    cam = {
      x: cx, y: cy, z: cz, pitch,
      fwd: [fx * cp, sp, fz * cp],
      right: [fz, 0, -fx],
    };
    cam.up = [
      cam.fwd[1] * cam.right[2] - cam.fwd[2] * cam.right[1],
      cam.fwd[2] * cam.right[0] - cam.fwd[0] * cam.right[2],
      cam.fwd[0] * cam.right[1] - cam.fwd[1] * cam.right[0],
    ];
  }
  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cz = dx * cam.fwd[0] + dy * cam.fwd[1] + dz * cam.fwd[2];
    if (cz < 3) return null;
    const cx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    const cy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    return { x: W / 2 + F * cx / cz, y: H / 2 - F * cy / cz, z: cz, s: F / cz };
  }
  function fogMix(c, dist) {
    const t = clamp((dist - 950) / 2600, 0, 0.6);
    return [lerp(c[0], 236, t), lerp(c[1], 186, t), lerp(c[2], 162, t)];
  }
  const rgb = (c, a) => a === undefined
    ? `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`
    : `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

  /* ---------- physics ---------- */
  function step(dt) {
    const p = game.plane;
    game.runTime += dt;
    // Steering: mouse offset from centre, or arrow keys / A,D.
    let rollTarget = 0, pitchTarget = 0;
    if (mouse.seen && !game.shot) {
      rollTarget = clamp((mouse.x - W / 2) / 330, -1, 1) * 0.95;
      pitchTarget = clamp((H / 2 - mouse.y) / 300, -1, 1) * 0.42;
    }
    if (keys.ArrowLeft || keys.KeyA) rollTarget = -0.95;
    if (keys.ArrowRight || keys.KeyD) rollTarget = 0.95;
    if (keys.ArrowUp) pitchTarget = 0.42;
    if (keys.ArrowDown) pitchTarget = -0.42;
    p.roll = lerp(p.roll, rollTarget, 1 - Math.exp(-dt * 3.2));
    p.pitch = lerp(p.pitch, pitchTarget, 1 - Math.exp(-dt * 2.4));

    if (keys.KeyW) p.throttle = clamp(p.throttle + dt * 0.55, 0, 1);
    if (keys.KeyS) p.throttle = clamp(p.throttle - dt * 0.55, 0, 1);
    const boost = keys.ShiftLeft || keys.ShiftRight;
    const brake = keys.Space;
    let targetSpeed = 30 + p.throttle * 58 + (boost ? 17 : 0) - (brake ? 20 : 0);
    targetSpeed -= Math.sin(p.pitch) * 26;                 // climb bleeds speed
    p.speed = lerp(p.speed, clamp(targetSpeed, 16, 112), 1 - Math.exp(-dt * 0.55));

    // Coordinated turn from bank angle.
    p.heading += Math.tan(clamp(p.roll, -1.1, 1.1)) * 9.81 / Math.max(p.speed, 24) * dt;
    const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
    const stall = p.speed < 33;
    p.vy = Math.sin(p.pitch) * p.speed - (stall ? (33 - p.speed) * 0.85 : 0);
    p.x += fx * Math.cos(p.pitch) * p.speed * dt;
    p.z += fz * Math.cos(p.pitch) * p.speed * dt;
    p.y += p.vy * dt;
    p.y = Math.min(p.y, 900);

    game.warn = "";
    if (stall) { game.warn = "STALL — nose down, add throttle (W)"; p.pitch -= dt * 0.35; }
    const ground = AC.terrainHeight(p.x, p.z);
    if (p.y - ground < 55 && p.vy < -4) game.warn = "TERRAIN — pull up!";

    // Storm turbulence.
    for (const s of AC.STORMS) {
      const d = Math.hypot(p.x - s.x, p.y - s.y, p.z - s.z);
      if (d < s.r) {
        p.roll += Math.sin(game.time * 13) * dt * 1.6;
        p.pitch += Math.cos(game.time * 17) * dt * 0.7;
        p.hull -= dt * 2.2;
        game.shake = Math.max(game.shake, 0.55);
        game.warn = "Storm cell — turbulence is shaking the courier";
        if (Math.random() < dt * 0.5) game.flash = 0.5;
      }
    }
    game.shake = Math.max(0, game.shake - dt * 1.4);
    game.flash = Math.max(0, game.flash - dt * 2.2);

    // Rings: crossing the ring plane inside its radius, or flying through.
    const ring = AC.RINGS[game.nextRing];
    if (ring) {
      const d3 = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
      const crossed = Math.abs(p.z - ring.z) < p.speed * dt + 6 &&
        Math.hypot(p.x - ring.x, p.y - ring.y) < ring.r;
      if (d3 < ring.r * 0.92 || crossed) {
        game.ringsPassed[game.nextRing] = true;
        game.nextRing++;
        game.score += 500;
        AC.Audio.chime();
        flash(game.nextRing >= AC.RINGS.length
          ? "All lanterns lit — land on the courier strip ahead"
          : `Lantern ring ${game.nextRing} of ${AC.RINGS.length}  ·  +500`);
      }
    }

    // Ground contact: landing, bounce or crash.
    if (p.y <= ground + 3) {
      const rw = AC.RUNWAY;
      const onStrip = Math.abs(p.x - rw.x) < rw.halfWidth && p.z > rw.z0 && p.z < rw.z1;
      const headingErr = Math.abs(((p.heading + Math.PI) % (2 * Math.PI)) - Math.PI);
      if (onStrip && game.nextRing >= AC.RINGS.length) {
        if (p.speed < 60 && p.vy > -8 && headingErr < 0.4) {
          p.y = ground + 3;
          const centre = 1 - Math.abs(p.x - rw.x) / rw.halfWidth;
          const soft = clamp(1 + p.vy / 8, 0, 1);
          const grade = centre * 0.5 + soft * 0.5;
          game.landingGrade = grade > 0.82 ? "Silk landing" : grade > 0.6 ? "Smooth landing" : "Firm landing";
          game.score += Math.round(400 + grade * 600 + p.hull * 8 +
            Math.max(0, 420 - game.runTime) * 2);
          endFlight(true, "Delivery complete!",
            `${game.landingGrade} on the Mirelle Bay strip. Every lantern is lit and the evening post is home.`);
          return;
        }
        endFlight(false, "Hard arrival",
          "Too fast or too steep for the strip. Slow below 115 kt, sink gently, line up north.");
        return;
      }
      if (onStrip) {  // strip reached early: bounce back into the circuit
        p.y = ground + 26; p.pitch = 0.3; p.hull -= 12; game.shake = 0.8;
        AC.Audio.thud();
        flash("The lanterns come first — finish the rings, then land");
      } else {
        endFlight(false, ground < 2 ? "Down in the bay" : "Down in the valley",
          "The courier came down short of the strip. Watch the terrain warning and keep speed up in the climb.");
        return;
      }
    }
    if (p.hull <= 0) {
      endFlight(false, "The courier is spent",
        "Storm damage and hard knocks used up the airframe. Skirt the dark cells next run.");
      return;
    }
    if (Math.abs(p.x) > 2600 || p.z > 7600 || p.z < -3000)
      game.warn = "Leaving Mirelle Bay — turn back to the lanterns";
  }

  /* ---------- scene rendering ---------- */
  function drawSky() {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#16265c");
    g.addColorStop(0.38, "#3d5a96");
    g.addColorStop(0.62, "#c97e6d");
    g.addColorStop(0.78, "#f4b183");
    g.addColorStop(1, "#f7c489");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Early stars overhead.
    ctx.fillStyle = "rgba(255,255,255,.8)";
    for (let i = 0; i < 90; i++) {
      const x = AC.hash2(i, 201) * W, y = AC.hash2(i, 203) * H * 0.34;
      ctx.globalAlpha = 0.25 + AC.hash2(i, 205) * 0.6 * (1 - y / (H * 0.4));
      ctx.fillRect(x, y, 1.8, 1.8);
    }
    ctx.globalAlpha = 1;
    // The setting sun over the western sea.
    const sun = project(cam.x - 5200, cam.y + 620, cam.z + 2600);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 330);
      glow.addColorStop(0, "rgba(255,236,190,.95)");
      glow.addColorStop(0.18, "rgba(255,190,120,.75)");
      glow.addColorStop(1, "rgba(255,160,110,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 340, sun.y - 340, 680, 680);
      ctx.fillStyle = "#fff3d6";
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2); ctx.fill();
    }
    // Haze sea below the horizon, beyond the terrain mesh.
    const horizonY = H / 2 + Math.tan(cam.pitch) * F + 26;
    const sea = ctx.createLinearGradient(0, horizonY, 0, H);
    sea.addColorStop(0, "#e8a37c");
    sea.addColorStop(0.25, "#7d7fa8");
    sea.addColorStop(1, "#33506e");
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizonY, W, H - horizonY);
  }

  const heightCache = new Map(), colorCache = new Map();
  function gridH(gx, gz) {
    const key = gx + "," + gz;
    let h = heightCache.get(key);
    if (h === undefined) { h = AC.terrainHeight(gx, gz); heightCache.set(key, h); }
    return h;
  }
  function cellColor(c) {
    const key = c.gx + "," + c.gz;
    let col = colorCache.get(key);
    if (!col) {
      col = AC.terrainColor(c.gx + 75, c.gz + 75, c.hc, c.slope);
      colorCache.set(key, col);
    }
    return col;
  }
  function drawTerrain() {
    const p = game.plane, step = 150, range = 2550;
    const x0 = Math.round((p.x - range) / step) * step;
    const z0 = Math.round((p.z - range) / step) * step;
    const cells = [];
    for (let gx = x0; gx < p.x + range; gx += step) {
      for (let gz = z0; gz < p.z + range; gz += step) {
        const cx = gx + step / 2, cz = gz + step / 2;
        const dist = Math.hypot(cx - cam.x, cz - cam.z);
        if (dist > range + 300) continue;
        const h00 = gridH(gx, gz), h10 = gridH(gx + step, gz);
        const h11 = gridH(gx + step, gz + step), h01 = gridH(gx, gz + step);
        const hc = (h00 + h10 + h11 + h01) / 4;
        const slope = Math.max(Math.abs(h10 - h00), Math.abs(h01 - h00),
          Math.abs(h11 - h10), Math.abs(h11 - h01)) / step;
        cells.push({ gx, gz, h00, h10, h11, h01, hc, slope, dist });
      }
    }
    cells.sort((a, b) => b.dist - a.dist);
    for (const c of cells) {
      const pts = [
        project(c.gx, Math.max(c.h00, 0), c.gz),
        project(c.gx + step, Math.max(c.h10, 0), c.gz),
        project(c.gx + step, Math.max(c.h11, 0), c.gz + step),
        project(c.gx, Math.max(c.h01, 0), c.gz + step),
      ];
      if (pts.some(q => !q)) continue;
      if (pts.every(q => q.x < -80 || q.x > W + 80 || q.y < -80 || q.y > H + 80)) continue;
      // Simple sun shading from the west.
      const shade = clamp(1 + (c.h00 - c.h10) / step * 0.55, 0.72, 1.18);
      let col = cellColor(c);
      col = [col[0] * shade, col[1] * shade, col[2] * shade];
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.fillStyle = rgb(fogMix(col, c.dist));
      ctx.fill();
    }
  }

  function quad(pts, fill) {
    if (pts.some(q => !q)) return;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawRunway() {
    const rw = AC.RUNWAY, y = 24.6;
    const dist = Math.hypot(rw.x - cam.x, (rw.z0 + rw.z1) / 2 - cam.z);
    if (dist > 4200) return;
    // Apron and strip.
    quad([project(rw.x - 90, y - 0.4, rw.z0 - 60), project(rw.x + 90, y - 0.4, rw.z0 - 60),
          project(rw.x + 90, y - 0.4, rw.z1 + 60), project(rw.x - 90, y - 0.4, rw.z1 + 60)],
         rgb(fogMix([104, 108, 96], dist)));
    quad([project(rw.x - rw.halfWidth, y, rw.z0), project(rw.x + rw.halfWidth, y, rw.z0),
          project(rw.x + rw.halfWidth, y, rw.z1), project(rw.x - rw.halfWidth, y, rw.z1)],
         rgb(fogMix([52, 56, 66], dist)));
    // Threshold bars and centreline dashes.
    ctx.fillStyle = "rgba(245,248,250,.92)";
    for (let i = -2; i <= 2; i++)
      quad([project(rw.x + i * 9 - 2.6, y + 0.2, rw.z0 + 14), project(rw.x + i * 9 + 2.6, y + 0.2, rw.z0 + 14),
            project(rw.x + i * 9 + 2.6, y + 0.2, rw.z0 + 58), project(rw.x + i * 9 - 2.6, y + 0.2, rw.z0 + 58)],
           "rgba(245,248,250,.92)");
    for (let z = rw.z0 + 110; z < rw.z1 - 60; z += 90)
      quad([project(rw.x - 1.6, y + 0.2, z), project(rw.x + 1.6, y + 0.2, z),
            project(rw.x + 1.6, y + 0.2, z + 42), project(rw.x - 1.6, y + 0.2, z + 42)],
           "rgba(245,248,250,.85)");
    // Edge lights and approach lanterns.
    for (let z = rw.z0; z <= rw.z1; z += 100) {
      for (const side of [-1, 1]) {
        const q = project(rw.x + side * (rw.halfWidth + 4), y + 1.6, z);
        if (!q) continue;
        const r = clamp(q.s * 1.7, 1.2, 6);
        const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r * 3);
        g.addColorStop(0, "rgba(255,220,150,.95)");
        g.addColorStop(1, "rgba(255,200,110,0)");
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(q.x, q.y, r * 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Hangar and windsock beside the apron.
    drawBox(rw.x + 78, rw.z0 + 190, 56, 40, 17, [150, 96, 70], [96, 60, 48]);
    drawBox(rw.x - 82, rw.z0 + 330, 34, 26, 12, [176, 168, 150], [110, 84, 62]);
    const sockBase = project(rw.x - 48, y, rw.z0 + 90);
    const sockTop = project(rw.x - 48, y + 17, rw.z0 + 90);
    if (sockBase && sockTop) {
      ctx.strokeStyle = "#e8e2d2"; ctx.lineWidth = Math.max(1.4, sockTop.s * 0.5);
      ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
      ctx.fillStyle = "#f2762e";
      ctx.beginPath();
      ctx.moveTo(sockTop.x, sockTop.y);
      ctx.lineTo(sockTop.x + sockTop.s * 11, sockTop.y + sockTop.s * 2.4);
      ctx.lineTo(sockTop.x, sockTop.y + sockTop.s * 4.6);
      ctx.closePath(); ctx.fill();
    }
  }

  function drawBox(x, z, w, d, h, wall, roof) {
    const gy = AC.terrainHeight(x, z);
    const dist = Math.hypot(x - cam.x, z - cam.z);
    const c = [
      [x - w / 2, z - d / 2], [x + w / 2, z - d / 2],
      [x + w / 2, z + d / 2], [x - w / 2, z + d / 2],
    ];
    // Walls (south and the side facing the camera) then the roof.
    quad([project(c[0][0], gy, c[0][1]), project(c[1][0], gy, c[1][1]),
          project(c[1][0], gy + h, c[1][1]), project(c[0][0], gy + h, c[0][1])],
         rgb(fogMix(wall, dist)));
    const side = cam.x > x ? [1, 2] : [3, 0];
    quad([project(c[side[0]][0], gy, c[side[0]][1]), project(c[side[1]][0], gy, c[side[1]][1]),
          project(c[side[1]][0], gy + h, c[side[1]][1]), project(c[side[0]][0], gy + h, c[side[0]][1])],
         rgb(fogMix([wall[0] * 0.82, wall[1] * 0.82, wall[2] * 0.82], dist)));
    quad(c.map(([px, pz]) => project(px, gy + h, pz)), rgb(fogMix(roof, dist)));
    // Lit windows on the south wall.
    if (dist < 1500) {
      ctx.fillStyle = "rgba(255,214,140,.9)";
      const cols = Math.max(1, Math.floor(w / 11));
      for (let i = 0; i < cols; i++) {
        const wx = x - w / 2 + (i + 0.5) * w / cols;
        const q = project(wx, gy + h * 0.52, z - d / 2 - 0.4);
        if (q) ctx.fillRect(q.x - q.s * 1.6, q.y - q.s * 2, q.s * 3.2, q.s * 4);
      }
    }
  }

  function drawObjects() {
    const items = [];
    for (const hse of town) {
      const dist = Math.hypot(hse.x - cam.x, hse.z - cam.z);
      if (dist < 3000) items.push({ dist, draw: () => {
        const wall = hse.tone > 0.66 ? [214, 196, 168] : hse.tone > 0.33 ? [196, 164, 138] : [222, 210, 190];
        const roof = hse.tone > 0.5 ? [150, 78, 58] : [104, 92, 96];
        drawBox(hse.x, hse.z, hse.w, hse.d, hse.h, wall, roof);
      }});
    }
    for (const t of AC.TURBINES) {
      const dist = Math.hypot(t.x - cam.x, t.z - cam.z);
      if (dist < 3400) items.push({ dist, draw: () => drawTurbine(t) });
    }
    const lh = AC.LIGHTHOUSE;
    const lhDist = Math.hypot(lh.x - cam.x, lh.z - cam.z);
    if (lhDist < 4200) items.push({ dist: lhDist, draw: () => drawLighthouse(lh) });
    for (const t of trees) {
      const dist = Math.hypot(t.x - cam.x, t.z - cam.z);
      if (dist > 130 && dist < 2100) items.push({ dist, draw: () => drawTree(t.x, t.z, t.h) });
    }
    items.sort((a, b) => b.dist - a.dist);
    for (const it of items) it.draw();
  }

  function drawTree(x, z, h) {
    const base = project(x, h, z), top = project(x, h + 17, z);
    if (!base || !top) return;
    const w = Math.max(1.6, base.s * 6.5);
    ctx.fillStyle = rgb(fogMix([34, 84, 48], base.z));
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(base.x - w, base.y);
    ctx.lineTo(base.x + w, base.y);
    ctx.closePath(); ctx.fill();
  }

  function drawTurbine(t) {
    const gy = AC.terrainHeight(t.x, t.z);
    const base = project(t.x, gy, t.z), hub = project(t.x, gy + 72, t.z);
    if (!base || !hub) return;
    ctx.strokeStyle = rgb(fogMix([232, 236, 240], base.z));
    ctx.lineWidth = Math.max(1.2, hub.s * 2.2);
    ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(hub.x, hub.y); ctx.stroke();
    ctx.lineWidth = Math.max(1, hub.s * 1.5);
    for (let i = 0; i < 3; i++) {
      const a = game.time * 1.7 + i * Math.PI * 2 / 3 + t.x;
      ctx.beginPath();
      ctx.moveTo(hub.x, hub.y);
      ctx.lineTo(hub.x + Math.cos(a) * hub.s * 34, hub.y + Math.sin(a) * hub.s * 34);
      ctx.stroke();
    }
    ctx.fillStyle = "#f2f4f6";
    ctx.beginPath(); ctx.arc(hub.x, hub.y, Math.max(1.4, hub.s * 3), 0, Math.PI * 2); ctx.fill();
  }

  function drawLighthouse(lh) {
    const gy = Math.max(AC.terrainHeight(lh.x, lh.z), 2);
    const base = project(lh.x, gy, lh.z), top = project(lh.x, gy + 54, lh.z);
    if (!base || !top) return;
    const wBase = Math.max(2, base.s * 8), wTop = Math.max(1.4, top.s * 5.4);
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4;
      const y0 = lerp(base.y, top.y, t0), y1 = lerp(base.y, top.y, t1);
      const x0 = lerp(base.x, top.x, t0), x1 = lerp(base.x, top.x, t1);
      const wa = lerp(wBase, wTop, t0), wb = lerp(wBase, wTop, t1);
      ctx.fillStyle = i % 2 ? "#f0ead8" : "#c94f42";
      ctx.beginPath();
      ctx.moveTo(x0 - wa, y0); ctx.lineTo(x0 + wa, y0);
      ctx.lineTo(x1 + wb, y1); ctx.lineTo(x1 - wb, y1);
      ctx.closePath(); ctx.fill();
    }
    // Rotating beam.
    const ang = game.time * 0.55;
    const beamLen = top.s * 620;
    const g = ctx.createLinearGradient(top.x, top.y,
      top.x + Math.cos(ang) * beamLen, top.y + Math.sin(ang) * beamLen * 0.22);
    g.addColorStop(0, "rgba(255,240,190,.5)");
    g.addColorStop(1, "rgba(255,240,190,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + Math.cos(ang) * beamLen, top.y + Math.sin(ang) * beamLen * 0.22 - top.s * 26);
    ctx.lineTo(top.x + Math.cos(ang) * beamLen, top.y + Math.sin(ang) * beamLen * 0.22 + top.s * 26);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#ffe9a8";
    ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, top.s * 4.4), 0, Math.PI * 2); ctx.fill();
  }

  function drawRings() {
    const order = AC.RINGS.map((r, i) => ({ r, i, d: Math.hypot(r.x - cam.x, r.z - cam.z) }))
      .sort((a, b) => b.d - a.d);
    for (const { r, i } of order) {
      const centre = project(r.x, r.y, r.z);
      if (!centre) continue;
      const passed = game.ringsPassed[i];
      const isNext = i === game.nextRing && game.mode === "flying";
      // Light pillar to the ground so the course reads from far off.
      const foot = project(r.x, Math.max(AC.terrainHeight(r.x, r.z), 0), r.z);
      if (foot && !passed) {
        ctx.strokeStyle = isNext ? "rgba(255,190,90,.4)" : "rgba(255,214,150,.16)";
        ctx.lineWidth = Math.max(1, centre.s * 2.4);
        ctx.setLineDash([centre.s * 7, centre.s * 9]);
        ctx.beginPath(); ctx.moveTo(centre.x, centre.y + r.r * centre.s);
        ctx.lineTo(foot.x, foot.y); ctx.stroke();
        ctx.setLineDash([]);
      }
      // The ring itself: a circle of lanterns in the x-y plane.
      const pulse = isNext ? 1 + Math.sin(game.time * 4) * 0.045 : 1;
      ctx.beginPath();
      for (let k = 0; k <= 44; k++) {
        const a = k / 44 * Math.PI * 2;
        const q = project(r.x + Math.cos(a) * r.r * pulse, r.y + Math.sin(a) * r.r * pulse, r.z);
        if (!q) continue;
        if (k === 0) ctx.moveTo(q.x, q.y); else ctx.lineTo(q.x, q.y);
      }
      ctx.strokeStyle = passed ? "rgba(110,230,150,.75)"
        : isNext ? "#ffb84d" : "rgba(255,205,140,.55)";
      ctx.lineWidth = clamp(centre.s * (isNext ? 4.6 : 3.2), 1.6, 13);
      ctx.shadowColor = passed ? "rgba(110,230,150,.8)" : "rgba(255,170,60,.9)";
      ctx.shadowBlur = isNext ? 22 : 0;
      ctx.stroke();
      ctx.shadowBlur = 0;
      // Lantern bulbs around the rim.
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * Math.PI * 2 + game.time * (isNext ? 0.5 : 0.12);
        const q = project(r.x + Math.cos(a) * r.r * pulse, r.y + Math.sin(a) * r.r * pulse, r.z);
        if (!q) continue;
        ctx.fillStyle = passed ? "#b8ffc9" : "#ffe2a8";
        ctx.beginPath();
        ctx.arc(q.x, q.y, clamp(centre.s * 2.6, 1.2, 6.5), 0, Math.PI * 2);
        ctx.fill();
      }
      if (centre.s > 0.16) {
        ctx.fillStyle = "rgba(255,240,210,.92)";
        ctx.font = `700 ${clamp(centre.s * 21, 12, 34)}px "Segoe UI", Arial, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(passed ? "✓" : String(i + 1), centre.x, centre.y - r.r * centre.s - 12);
      }
    }
  }

  function drawCloudsAndStorms() {
    const items = [];
    for (const c of clouds) {
      const dist = Math.hypot(c.x - cam.x, c.z - cam.z);
      if (dist < 3800) items.push({ dist, c, storm: false });
    }
    for (const s of AC.STORMS) {
      const dist = Math.hypot(s.x - cam.x, s.z - cam.z);
      if (dist < 4600) items.push({ dist, c: { x: s.x, y: s.y + 60, z: s.z, s: s.r * 0.92, tone: 0 }, storm: true });
    }
    items.sort((a, b) => b.dist - a.dist);
    for (const { c, storm } of items) {
      const q = project(c.x, c.y, c.z);
      if (!q || q.z < 380) continue;
      const w = c.s * q.s;
      if (w < 16) continue;
      const puffs = storm ? 5 : 3;
      for (let i = 0; i < puffs; i++) {
        const ox = (AC.hash2(i, c.x) - 0.5) * w * 1.15;
        const oy = (AC.hash2(i, c.z) - 0.5) * w * 0.2;
        const r = w * (0.3 + AC.hash2(i, c.y) * 0.22);
        ctx.fillStyle = storm ? "rgba(62,68,92,.78)"
          : c.tone > 0.5 ? "rgba(255,226,198,.42)" : "rgba(240,244,252,.4)";
        ctx.beginPath();
        ctx.ellipse(q.x + ox, q.y + oy, r * 1.4, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = storm ? "rgba(84,90,114,.62)" : "rgba(255,244,230,.36)";
        ctx.beginPath();
        ctx.ellipse(q.x + ox, q.y + oy - r * 0.32, r * 1.05, r * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (storm) {  // rain shaft
        ctx.strokeStyle = "rgba(170,195,225,.28)";
        ctx.lineWidth = 1.4;
        for (let i = 0; i < 26; i++) {
          const rx = q.x + (AC.hash2(i, c.x + 3) - 0.5) * w * 1.3;
          const ry = q.y + w * 0.16 + AC.hash2(i, c.z + 5) * w * 0.5;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - w * 0.03, ry + w * 0.13);
          ctx.stroke();
        }
      }
    }
  }

  function drawBirds() {
    ctx.strokeStyle = "rgba(40,44,66,.75)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const t = game.time * 0.021 + i * 0.13;
      const bx = Math.sin(t * 6.28 + i) * 700 - 200;
      const bz = game.plane.z + 900 + i * 130;
      const q = project(bx, 300 + Math.sin(game.time + i * 2) * 14, bz);
      if (!q) continue;
      const flap = Math.sin(game.time * 7 + i * 1.7) * q.s * 7;
      const w = Math.max(3, q.s * 13);
      ctx.beginPath();
      ctx.moveTo(q.x - w, q.y - flap);
      ctx.quadraticCurveTo(q.x - w * 0.4, q.y + 2, q.x, q.y);
      ctx.quadraticCurveTo(q.x + w * 0.4, q.y + 2, q.x + w, q.y - flap);
      ctx.stroke();
    }
  }

  function drawScene() {
    const p = game.plane;
    updateCamera();
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#16265c"); bg.addColorStop(0.6, "#7d6a8e"); bg.addColorStop(1, "#33506e");
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    ctx.save();
    if (game.shake > 0) {
      ctx.translate((Math.random() - 0.5) * game.shake * 15,
                    (Math.random() - 0.5) * game.shake * 11);
    }
    // The world tilts against the bank; the plane sprite rolls fully.
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-p.roll * 0.42);
    ctx.translate(-W / 2, -H / 2);
    drawSky();
    drawTerrain();
    drawRunway();
    drawObjects();
    drawBirds();
    drawRings();
    // Plane shadow on the ground.
    const groundY = Math.max(AC.terrainHeight(p.x, p.z), 0);
    const shadow = project(p.x + 14, groundY + 1, p.z + 10);
    if (shadow && game.camera === "chase") {
      const hgt = clamp(1 - (p.y - groundY) / 420, 0.08, 0.5);
      ctx.fillStyle = `rgba(18,26,34,${hgt})`;
      ctx.beginPath();
      ctx.ellipse(shadow.x, shadow.y, Math.min(shadow.s * 30, 200), Math.min(shadow.s * 8, 54), 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawCloudsAndStorms();
    ctx.restore();

    if (game.flash > 0) {
      ctx.fillStyle = `rgba(230,238,255,${game.flash * 0.55})`;
      ctx.fillRect(0, 0, W, H);
    }
    // The courier itself, low in frame so the course stays visible.
    if (game.camera === "chase" || game.mode !== "flying") {
      const bob = Math.sin(game.time * 2.1) * 3;
      AC.drawPlane(ctx, W / 2, H * 0.665 + bob - p.pitch * 90, 205,
        p.roll, p.pitch, p.throttle, game.time);
    }
  }

  /* ---------- HUD + panels ---------- */
  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = `rgba(10,16,32,${alpha === undefined ? 0.66 : alpha})`;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = "rgba(150,195,230,.4)";
    ctx.lineWidth = 1.4; ctx.stroke();
  }
  function headingDeg() {
    return ((game.plane.heading / DEG) % 360 + 360) % 360;
  }
  function fmtTime(s) {
    return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
  }

  function drawHUD() {
    const p = game.plane;
    const altFt = Math.max(0, Math.round(p.y * 3.281));
    const spdKt = Math.round(p.speed * 1.944);
    const hdg = Math.round(headingDeg());

    // Top-left flight data.
    panel(18, 16, 252, 104);
    ctx.textAlign = "left";
    const rows = [
      ["ALT", `${altFt.toLocaleString()} ft`],
      ["SPD", `${spdKt} kt`],
      ["HDG", `${String(hdg).padStart(3, "0")}°`],
    ];
    rows.forEach(([label, value], i) => {
      ctx.fillStyle = "#8fb8d8";
      ctx.font = '600 15px "Segoe UI", Arial, sans-serif';
      ctx.fillText(label, 36, 48 + i * 31);
      ctx.fillStyle = "#eaf6ff";
      ctx.font = '700 24px "Consolas", monospace';
      ctx.fillText(value, 96, 50 + i * 31);
    });

    // Compass tape, top centre.
    panel(W / 2 - 190, 16, 380, 52);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(W / 2 - 182, 22, 364, 40, 9); ctx.clip();
    ctx.textAlign = "center";
    for (let mark = Math.floor((hdg - 62) / 15) * 15; mark <= hdg + 62; mark += 15) {
      const deg = ((mark % 360) + 360) % 360;
      const x = W / 2 + (mark - hdg) * 3.1;
      const names = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" };
      ctx.fillStyle = deg % 45 === 0 ? "#ffd166" : "#a9c8e2";
      ctx.font = deg % 45 === 0 ? '700 19px "Segoe UI", Arial' : '600 14px "Consolas", monospace';
      ctx.fillText(names[deg] || (deg % 30 === 0 ? String(deg / 10) : ""), x, 50);
      ctx.fillRect(x - 1, 56, 2, 7);
    }
    ctx.restore();
    ctx.fillStyle = "#ffb84d";
    ctx.beginPath();
    ctx.moveTo(W / 2 - 8, 20); ctx.lineTo(W / 2 + 8, 20); ctx.lineTo(W / 2, 31);
    ctx.closePath(); ctx.fill();

    // Objective, top right.
    panel(W - 288, 16, 270, 104);
    ctx.textAlign = "right";
    ctx.fillStyle = "#8fb8d8";
    ctx.font = '600 14px "Segoe UI", Arial, sans-serif';
    ctx.fillText(game.nextRing < AC.RINGS.length ? "LANTERN RINGS" : "LAND ON THE STRIP", W - 36, 42);
    for (let i = 0; i < AC.RINGS.length; i++) {
      const x = W - 252 + i * 27, y = 66;
      ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.strokeStyle = game.ringsPassed[i] ? "#6ee696" : i === game.nextRing ? "#ffb84d" : "rgba(170,200,225,.5)";
      ctx.lineWidth = 3; ctx.stroke();
      if (game.ringsPassed[i]) {
        ctx.fillStyle = "#6ee696";
        ctx.font = '700 13px "Segoe UI", Arial';
        ctx.textAlign = "center";
        ctx.fillText("✓", x, y + 5);
        ctx.textAlign = "right";
      }
    }
    ctx.fillStyle = "#eaf6ff";
    ctx.font = '700 21px "Consolas", monospace';
    ctx.fillText(`${fmtTime(game.runTime)}   ${game.score.toLocaleString()} pts`, W - 36, 104);

    // Next-target marker.
    const target = game.nextRing < AC.RINGS.length
      ? AC.RINGS[game.nextRing]
      : { x: AC.RUNWAY.x, y: 60, z: AC.RUNWAY.z0 + 240 };
    const q = project(target.x, target.y, target.z);
    const dist = Math.round(Math.hypot(p.x - target.x, p.z - target.z));
    if (q) {
      const mx = clamp(q.x, 70, W - 70), my = clamp(q.y, 110, H - 210);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = "#ffb84d"; ctx.lineWidth = 3;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.restore();
      ctx.fillStyle = "#ffe2a8";
      ctx.font = '700 16px "Consolas", monospace';
      ctx.textAlign = "center";
      ctx.fillText(`${dist} m`, mx, my + 34);
    }

    // Instrument panel along the bottom: three lit gauges + bars.
    panel(W / 2 - 330, H - 148, 660, 132, 0.78);
    AC.drawGauge(ctx, W / 2 - 238, H - 82, 52, "ALT ft", altFt.toLocaleString(),
      clamp(p.y / 700, 0, 1), "#ffd166");
    AC.drawGauge(ctx, W / 2 - 104, H - 82, 52, "SPD kt", String(spdKt),
      clamp(p.speed / 115, 0, 1), "#7CFC9A");
    AC.drawGauge(ctx, W / 2 + 30, H - 82, 52, "HDG °", String(hdg).padStart(3, "0"),
      headingDeg() / 360, "#8fd8ff");
    // Throttle and hull bars.
    const bar = (x, y, w, label, frac, colour) => {
      ctx.textAlign = "left";
      ctx.fillStyle = "#8fb8d8";
      ctx.font = '600 13px "Segoe UI", Arial';
      ctx.fillText(label, x, y - 7);
      ctx.fillStyle = "rgba(120,160,200,.22)";
      ctx.beginPath(); ctx.roundRect(x, y, w, 13, 6); ctx.fill();
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * clamp(frac, 0, 1)), 13, 6); ctx.fill();
    };
    bar(W / 2 + 112, H - 112, 190, "THROTTLE  (W / S)", p.throttle, "#ffb84d");
    bar(W / 2 + 112, H - 66, 190, "AIRFRAME", p.hull / 100,
      p.hull > 45 ? "#6ee696" : p.hull > 20 ? "#ffd166" : "#ff7b72");
    ctx.fillStyle = "#7d9cba";
    ctx.font = '600 11.5px "Segoe UI", Arial';
    ctx.fillText("Shift boost · Space brake · C camera", W / 2 + 104, H - 30);

    // Centre messages and warnings.
    if (game.warn) {
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(120,18,18,.72)";
      const w = ctx.measureText(game.warn).width + 90;
      ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 128, w, 42, 10); ctx.fill();
      ctx.fillStyle = "#ffe1de";
      ctx.font = '700 21px "Segoe UI", Arial';
      ctx.fillText("⚠ " + game.warn, W / 2, 157);
    } else if (game.message && game.time < game.messageUntil) {
      ctx.textAlign = "center";
      ctx.font = '700 25px "Segoe UI", Arial';
      const w = ctx.measureText(game.message).width + 64;
      panel(W / 2 - w / 2, 124, w, 50, 0.72);
      ctx.fillStyle = "#fff3d6";
      ctx.fillText(game.message, W / 2, 158);
    }
  }

  function drawButton(x, y, w, h, label, action, primary) {
    const hover = mouse.x >= x && mouse.x <= x + w && mouse.y >= y && mouse.y <= y + h;
    ctx.fillStyle = primary ? (hover ? "#ffb84d" : "#f29a2e") : (hover ? "rgba(70,100,140,.9)" : "rgba(40,60,92,.85)");
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 13); ctx.fill();
    ctx.strokeStyle = primary ? "#ffe2a8" : "rgba(160,200,230,.6)";
    ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = primary ? "#3a2404" : "#eaf6ff";
    ctx.font = '700 24px "Segoe UI", Arial';
    ctx.textAlign = "center";
    ctx.fillText(label, x + w / 2, y + h / 2 + 8);
    buttons.push({ x, y, w, h, action });
  }

  function drawTitle() {
    panel(64, 92, 560, 560, 0.82);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffb84d";
    ctx.font = '700 19px "Segoe UI", Arial';
    ctx.fillText("✦  THE EVENING LANTERN RUN  ✦", 104, 148);
    ctx.fillStyle = "#fff6e3";
    ctx.font = '800 64px Georgia, "Times New Roman", serif';
    ctx.fillText("Aurora", 100, 216);
    ctx.fillText("Courier", 100, 282);
    ctx.fillStyle = "#bcd7ee";
    ctx.font = 'italic 600 23px Georgia, serif';
    ctx.fillText("Lantern Run over Mirelle Bay", 104, 322);
    ctx.fillStyle = "#d9e9f5";
    ctx.font = '400 19.5px "Segoe UI", Arial';
    const lines = [
      "Dusk is falling on the bay. Light all eight",
      "lantern rings up the valley — past the river",
      "fields, the harbour town and the storm cells —",
      "then bring the evening post down on the strip.",
    ];
    lines.forEach((line, i) => ctx.fillText(line, 104, 366 + i * 29));
    ctx.fillStyle = "#8fb8d8";
    ctx.font = '600 16.5px "Segoe UI", Arial';
    const controls = [
      "Mouse or arrow keys — steer      W / S — throttle",
      "Shift — boost      Space — brake      C — camera",
      "Land slow and gentle, heading north.  M — sound",
    ];
    controls.forEach((line, i) => ctx.fillText(line, 104, 506 + i * 27));
    drawButton(104, 596, 300, 58, "▶  Start flight", startFlight, true);
    ctx.fillStyle = "#7d9cba";
    ctx.font = '600 15px "Segoe UI", Arial';
    ctx.fillText("or press Enter", 442, 632);
  }

  function drawEnd() {
    const win = game.mode === "win";
    panel(W / 2 - 330, 150, 660, 430, 0.88);
    ctx.textAlign = "center";
    ctx.fillStyle = win ? "#ffd166" : "#ff9d94";
    ctx.font = '800 52px Georgia, serif';
    ctx.fillText(game.endTitle, W / 2, 238);
    ctx.fillStyle = "#d9e9f5";
    ctx.font = '400 20px "Segoe UI", Arial';
    // Wrap the reason to two or three lines.
    const words = game.endReason.split(" ");
    let line = "", ly = 288;
    for (const word of words) {
      if (ctx.measureText(line + word).width > 560 && line) {
        ctx.fillText(line.trim(), W / 2, ly); ly += 30; line = "";
      }
      line += word + " ";
    }
    if (line.trim()) ctx.fillText(line.trim(), W / 2, ly);
    const stats = [
      ["Lantern rings", `${game.ringsPassed.filter(Boolean).length} / ${AC.RINGS.length}`],
      ["Flight time", fmtTime(game.runTime)],
      ["Airframe", `${Math.max(0, Math.round(game.plane.hull))}%`],
      ["Score", game.score.toLocaleString()],
    ];
    stats.forEach(([label, value], i) => {
      const x = W / 2 - 240 + (i % 2) * 300, y = 400 + Math.floor(i / 2) * 64;
      ctx.fillStyle = "#8fb8d8";
      ctx.font = '600 15px "Segoe UI", Arial';
      ctx.fillText(label.toUpperCase(), x + 90, y);
      ctx.fillStyle = "#fff6e3";
      ctx.font = '700 30px "Consolas", monospace';
      ctx.fillText(value, x + 90, y + 36);
    });
    drawButton(W / 2 - 150, 512, 300, 56, win ? "↻  Fly it again" : "↻  Try again",
      startFlight, true);
  }

  /* ---------- screenshot staging (?shot=play|landing|title|win|lose) ---------- */
  function stageShot(name) {
    game.shot = name;
    const p = game.plane;
    if (name === "play") {
      game.mode = "flying";
      Object.assign(p, { x: 90, y: 248, z: 930, heading: 20 * DEG, pitch: 0.04,
        roll: -0.22, speed: 64, throttle: 0.72, hull: 96 });
      game.ringsPassed = [true, true, false, false, false, false, false, false];
      game.nextRing = 2; game.runTime = 74; game.score = 1000;
      flash("Lantern ring 2 of 8  ·  +500", 9999);
    } else if (name === "landing") {
      game.mode = "flying";
      Object.assign(p, { x: 8, y: 76, z: 4620, heading: 1.5 * DEG, pitch: -0.05,
        roll: 0.06, speed: 43, throttle: 0.34, hull: 88 });
      game.ringsPassed = AC.RINGS.map(() => true);
      game.nextRing = AC.RINGS.length; game.runTime = 318; game.score = 4000;
      flash("All lanterns lit — land on the courier strip ahead", 9999);
    } else if (name === "win") {
      game.mode = "win";
      Object.assign(p, { x: 4, y: 30, z: 5480, heading: 0, pitch: 0, roll: 0,
        speed: 0, throttle: 0, hull: 88 });
      game.ringsPassed = AC.RINGS.map(() => true);
      game.nextRing = AC.RINGS.length; game.runTime = 356; game.score = 5824;
      game.endTitle = "Delivery complete!";
      game.endReason = "Smooth landing on the Mirelle Bay strip. Every lantern is lit and the evening post is home.";
    } else if (name === "lose") {
      game.mode = "lose";
      Object.assign(p, { x: -180, y: 150, z: 2100, heading: -8 * DEG, pitch: -0.12,
        roll: 0.3, speed: 38, throttle: 0.3, hull: 22 });
      game.ringsPassed = [true, true, true, false, false, false, false, false];
      game.nextRing = 3; game.runTime = 142; game.score = 1500;
      game.endTitle = "Down in the valley";
      game.endReason = "The courier came down short of the strip. Watch the terrain warning and keep speed up in the climb.";
    } else {
      game.mode = "title";
      Object.assign(p, { x: -60, y: 205, z: -820, heading: 4 * DEG, pitch: 0.03,
        roll: -0.14, speed: 60, throttle: 0.66, hull: 100 });
    }
  }
  const shotParam = new URLSearchParams(location.search).get("shot");
  if (shotParam) stageShot(shotParam);

  /* ---------- main loop ---------- */
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    game.time += dt;
    buttons.length = 0;
    if (game.mode === "flying" && !game.shot) step(dt);
    if (game.mode === "title" && !game.shot) {
      // Gentle autopilot behind the title card.
      const p = game.plane;
      p.z += p.speed * dt * 0.55;
      p.x = Math.sin(game.time * 0.11) * 260;
      p.y = 205 + Math.sin(game.time * 0.23) * 26;
      p.roll = Math.cos(game.time * 0.11) * -0.24;
      if (p.z > 2400) { p.z = -1100; }
    }
    drawScene();
    if (game.mode === "flying") drawHUD();
    else if (game.mode === "title") drawTitle();
    else { drawHUD(); drawEnd(); }
    AC.Audio.update(game.plane.throttle, game.plane.speed, game.mode === "flying");
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
