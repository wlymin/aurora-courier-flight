/* Aurora Courier — the courier plane and its lit instrument panel.
   The aircraft is a small twin-engine lantern courier drawn as vector
   shapes from the chase camera: swept wings, glowing canopy, twin
   engine glows, navigation lights and vapour trails. */
"use strict";
window.AC = window.AC || {};

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

/* Draw the plane centred at (cx, cy), `s` = half wingspan in px.
   roll/pitch in radians, throttle 0..1, time for blinking lights. */
AC.drawPlane = function (ctx, cx, cy, s, roll, pitch, throttle, time) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  const u = s / 100;                       // design unit
  const lift = Math.sin(pitch) * 14 * u;   // nose-up shows more belly

  // Vapour trails from the wingtips.
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    ctx.lineWidth = 5 * u;
    ctx.beginPath();
    ctx.moveTo(side * 98 * u, 6 * u);
    ctx.quadraticCurveTo(side * 112 * u, 42 * u, side * 104 * u, 96 * u);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // Main wing (swept, slight dihedral), cream with teal tips.
  poly(ctx, [[-100, 2], [-34, -16], [34, -16], [100, 2], [92, 14], [30, 2], [-30, 2], [-92, 14]]
    .map(p => [p[0] * u, (p[1] + lift * 0.3) * u]), "#e8e2d2");
  poly(ctx, [[-100, 2], [-78, -6], [-74, 8], [-92, 14]].map(p => [p[0] * u, p[1] * u]), "#1d7a8c");
  poly(ctx, [[100, 2], [78, -6], [74, 8], [92, 14]].map(p => [p[0] * u, p[1] * u]), "#1d7a8c");
  // Wing panel lines and lantern stripes.
  ctx.strokeStyle = "rgba(90,80,60,.45)";
  ctx.lineWidth = 1.4 * u;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 36 * u, -12 * u);
    ctx.lineTo(side * 88 * u, 6 * u);
    ctx.stroke();
  }
  ctx.fillStyle = "#f2a541";
  ctx.fillRect(-70 * u, -2 * u, 26 * u, 4.5 * u);
  ctx.fillRect(44 * u, -2 * u, 26 * u, 4.5 * u);

  // Twin engine nacelles with glowing exhausts.
  for (const side of [-1, 1]) {
    const ex = side * 46 * u, ey = 2 * u;
    ctx.fillStyle = "#cfc7b2";
    ctx.beginPath();
    ctx.ellipse(ex, ey, 11 * u, 15 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    const glow = ctx.createRadialGradient(ex, ey + 12 * u, 1, ex, ey + 12 * u, 16 * u);
    const heat = 0.45 + throttle * 0.55;
    glow.addColorStop(0, `rgba(255,214,140,${heat})`);
    glow.addColorStop(0.45, `rgba(255,140,60,${heat * 0.75})`);
    glow.addColorStop(1, "rgba(255,110,40,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(ex, ey + 13 * u, 10 * u, 15 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a3f4a";
    ctx.beginPath();
    ctx.ellipse(ex, ey + 11 * u, 6.5 * u, 5 * u, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fuselage: tapered body seen from behind and slightly above.
  const body = ctx.createLinearGradient(0, -46 * u, 0, 34 * u);
  body.addColorStop(0, "#f4eedd");
  body.addColorStop(0.55, "#e3dac4");
  body.addColorStop(1, "#b9ad8f");
  poly(ctx, [[-13, 30], [-17, -6], [-11, -34], [0, -46], [11, -34], [17, -6], [13, 30], [0, 36]]
    .map(p => [p[0] * u, (p[1] + lift * 0.15) * u]), body);
  // Courier stripe down the spine.
  ctx.fillStyle = "#1d7a8c";
  ctx.fillRect(-3.2 * u, -44 * u, 6.4 * u, 66 * u);
  ctx.fillStyle = "#f2a541";
  ctx.fillRect(-3.2 * u, -44 * u, 6.4 * u, 7 * u);

  // Glowing canopy with lit instruments inside.
  const canopy = ctx.createRadialGradient(0, -30 * u, 2, 0, -26 * u, 17 * u);
  canopy.addColorStop(0, "#bdf3ff");
  canopy.addColorStop(0.6, "#3fa8c9");
  canopy.addColorStop(1, "#175d78");
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(0, -27 * u, 10.5 * u, 15 * u, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,50,66,.8)";
  ctx.lineWidth = 1.6 * u;
  ctx.stroke();
  // Instrument dots shining through the glass.
  const dots = [[-5, -20, "#ffd166"], [0, -17, "#7CFC9A"], [5, -20, "#ff8fa3"], [-3, -25, "#aee9ff"], [3, -25, "#ffd166"]];
  for (const [dx, dy, col] of dots) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(dx * u, dy * u, 1.7 * u, 0, Math.PI * 2);
    ctx.fill();
  }
  // Canopy highlight.
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath();
  ctx.ellipse(-4 * u, -34 * u, 3.4 * u, 6 * u, -0.4, 0, Math.PI * 2);
  ctx.fill();

  // Tail fin with the lantern emblem, and tailplane.
  poly(ctx, [[-4, 8], [0, -26], [4, 8], [7, 30], [-7, 30]]
    .map(p => [p[0] * u, (p[1] + 16) * u]), "#1d7a8c");
  poly(ctx, [[-42, 26], [-8, 18], [8, 18], [42, 26], [38, 34], [-38, 34]]
    .map(p => [p[0] * u, p[1] * u]), "#ddd3ba");
  // Lantern emblem on the fin.
  ctx.fillStyle = "#ffd166";
  ctx.beginPath();
  ctx.arc(0, 16 * u, 5.2 * u, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a5a12";
  ctx.lineWidth = 1.3 * u;
  ctx.beginPath();
  ctx.arc(0, 16 * u, 5.2 * u, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5.2 * u, 16 * u); ctx.lineTo(5.2 * u, 16 * u);
  ctx.stroke();

  // Navigation lights: red left, green right, white strobe.
  const blink = (time % 1.2) < 0.12;
  const light = (x, y, col, r) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3.2);
    g.addColorStop(0, col);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  };
  light(-99 * u, 6 * u, "rgba(255,60,60,.95)", 3.4 * u);
  light(99 * u, 6 * u, "rgba(60,255,130,.95)", 3.4 * u);
  if (blink) light(0, 34 * u, "rgba(255,255,255,.95)", 3.6 * u);

  ctx.restore();
};

/* One round gauge with a needle, ticks and a digital window. */
AC.drawGauge = function (ctx, cx, cy, r, label, valueText, frac, accent) {
  ctx.save();
  const face = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.2, cx, cy, r);
  face.addColorStop(0, "#232c42");
  face.addColorStop(1, "#10182a");
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(160,200,230,.55)";
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ticks over a 240-degree sweep.
  ctx.strokeStyle = "rgba(200,225,245,.8)";
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const inner = i % 5 === 0 ? r * 0.72 : r * 0.8;
    ctx.lineWidth = i % 5 === 0 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
    ctx.stroke();
  }
  // Needle.
  const na = Math.PI * 0.75 + AC.clamp(frac, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3.4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.78, cy + Math.sin(na) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = "#dfeaf5";
  ctx.beginPath(); ctx.arc(cx, cy, r * 0.1, 0, Math.PI * 2); ctx.fill();
  // Label and digital readout.
  ctx.fillStyle = "#9fc3dd";
  ctx.font = `600 ${Math.round(r * 0.3)}px "Segoe UI", Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, cx, cy - r * 0.42);
  ctx.fillStyle = "#0a0f1e";
  const w = r * 1.15, h = r * 0.42;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy + r * 0.34, w, h, 4);
  ctx.fill();
  ctx.fillStyle = "#8ef0b2";
  ctx.font = `700 ${Math.round(r * 0.34)}px "Consolas", monospace`;
  ctx.fillText(valueText, cx, cy + r * 0.34 + h * 0.74);
  ctx.restore();
};
