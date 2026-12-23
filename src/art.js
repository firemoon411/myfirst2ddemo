// 全部美术：纯色块、无描边，用代码画。
// 约定：draw* 函数都在世界坐标里画，(x, y) 是物体底部中心。

const COLORS = {
  blue: { main: '#2b74dd', deep: '#1c55ab', light: '#a9d4ff' },
  orange: { main: '#f58a1f', deep: '#c8610a', light: '#ffd49a' },
  torch: { main: '#ffd23f', deep: '#dd9a14', light: '#fff3b8' },
  ink: '#17392f',
  paper: '#fff8e4',
  lamp: '#ffe14d',
};

// 固定的伪随机，保证每次打开树木花草的位置一样
function rand(n) {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
}
function mix(a, b, t) {
  const c = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `rgb(${[0, 1, 2].map((i) => Math.round(c(a, i) + (c(b, i) - c(a, i)) * t)).join()})`;
}
function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
function ellipse(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fill(); }
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
function poly(g, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); }

// ---------- 背景 ----------
// view: { x, y, w, h } 为镜头范围；dawn 从 0（天刚亮）到 1（全亮）
function drawBackdrop(g, view, dawn, levelH) {
  g.fillStyle = mix('#8fb9bd', '#fbe6a6', dawn);
  g.fillRect(view.x, view.y, view.w, view.h);

  const sunX = view.x + view.w * 0.7;
  const sunY = view.y + view.h * (0.52 - 0.28 * dawn);
  g.fillStyle = mix('#a5c8c5', '#fdf0c4', dawn);
  circle(g, sunX, sunY, 210);
  g.fillStyle = mix('#d9e6d0', '#fffbe9', dawn);
  circle(g, sunX, sunY, 120);

  // 每层按各自的视差系数移动；base 是该层在屏幕上的高度
  const layer = (factor, spacing, base, paint) => {
    const off = view.x * factor;
    const y = view.y + view.h * base + (levelH - view.h - view.y) * (1 - factor) * 0.35;
    for (let i = Math.floor((off - 400) / spacing); i * spacing < off + view.w + 400; i++) {
      paint(i * spacing - off + view.x, y, i);
    }
    g.fillRect(view.x, y, view.w, view.y + view.h - y);
  };
  g.fillStyle = mix('#7fadab', '#d3dd9c', dawn);
  layer(0.08, 340, 0.62, (x, y, i) => ellipse(g, x, y + 30, 290, 90 + 110 * rand(i)));
  g.fillStyle = mix('#669b96', '#a9cb8d', dawn);
  layer(0.2, 130, 0.72, (x, y, i) => {
    const h = 190 + 170 * rand(i + 50);
    poly(g, [[x - 74, y + 20], [x, y - h], [x + 74, y + 20]]);
    poly(g, [[x - 92, y + 20], [x, y - h * 0.62], [x + 92, y + 20]]);
  });
  g.fillStyle = mix('#4d8580', '#7db283', dawn);
  layer(0.42, 260, 0.82, (x, y, i) => {
    const h = 300 + 210 * rand(i + 9);
    const jx = x + 90 * rand(i + 77);
    g.fillRect(jx - 15, y - h, 30, h + 20);
    circle(g, jx, y - h, 104);
    circle(g, jx - 78, y - h + 56, 76);
    circle(g, jx + 82, y - h + 48, 82);
  });
}

// ---------- 地形 ----------
function drawGround(g, r, floating) {
  const bottom = floating ? r.h : r.h + 1600;
  g.fillStyle = '#2d5a4c';
  if (floating) { roundRect(g, r.x, r.y, r.w, r.h, [0, 0, 50, 50]); g.fill(); } else g.fillRect(r.x, r.y, r.w, bottom);
  g.fillStyle = '#376959';
  for (let i = 0; i < r.w / 130; i++) {
    const sx = r.x + 60 + i * 130;
    if (sx + 40 > r.x + r.w) break;
    for (let row = 0; row < (floating ? 0 : 3); row++) {
      const k = i * 7 + row * 3 + r.x;
      ellipse(g, sx + 40 * (rand(k) - 0.5), r.y + 110 + row * 120 + 40 * rand(k + 1), 16 + 14 * rand(k + 2), 10 + 5 * rand(k + 3));
    }
  }
  // 草皮和垂下来的圆齿
  g.fillStyle = '#4f9a62';
  g.fillRect(r.x, r.y, r.w, 26);
  const n = Math.max(2, Math.round(r.w / 38));
  const step = r.w / n;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    g.ellipse(r.x + step * (i + 0.5), r.y + 25, step / 2, 9 + 13 * rand(r.x + i), 0, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = '#74bb70';
  g.fillRect(r.x, r.y, r.w, 9);
}

// avoid: 不长花草的位置 [{ x, w }]，避免和荆棘、路牌、路灯叠在一起
function drawPlants(g, r, avoid) {
  for (let i = 0; i < r.w / 95; i++) {
    const k = r.x + i * 13;
    const x = r.x + 34 + i * 95 + 40 * rand(k);
    if (x > r.x + r.w - 40) break;
    if (avoid.some((a) => x > a.x - 36 && x < a.x + a.w + 36)) continue;
    const kind = rand(k + 5);
    if (kind < 0.36) {
      g.fillStyle = '#3f8558';
      circle(g, x - 18, r.y - 4, 17); circle(g, x + 4, r.y - 12, 23); circle(g, x + 27, r.y - 3, 15);
      g.fillStyle = '#4f9a62';
      circle(g, x + 2, r.y - 17, 12);
    } else if (kind < 0.58) {
      g.fillStyle = COLORS.paper;
      g.fillRect(x - 4, r.y - 17, 8, 18);
      g.fillStyle = '#c4475c';
      g.beginPath(); g.arc(x, r.y - 14, 16, Math.PI, 0); g.fill();
      g.fillStyle = COLORS.paper;
      circle(g, x - 6, r.y - 21, 3); circle(g, x + 5, r.y - 24, 2.5);
    } else {
      g.fillStyle = '#74bb70';
      for (const a of [-12, 0, 12]) poly(g, [[x + a - 5, r.y + 1], [x + a * 1.5, r.y - 20 - 9 * rand(k + a)], [x + a + 5, r.y + 1]]);
    }
  }
}

// 两种颜色除了颜色还有不同的花纹：蓝=圆点，橙=三角
function drawPattern(g, x, y, color) {
  if (color === 'blue') circle(g, x, y, 5.5);
  else poly(g, [[x - 7, y + 5], [x, y - 7], [x + 7, y + 5]]);
}

function drawPlatform(g, p, active) {
  if (!p.color) {
    g.fillStyle = '#7a5137';
    roundRect(g, p.x, p.y, p.w, 28, 14); g.fill();
    g.fillStyle = '#74bb70';
    roundRect(g, p.x, p.y, p.w, 12, 6); g.fill();
    g.fillStyle = '#dcb181';
    ellipse(g, p.x + p.w - 13, p.y + 18, 7, 8);
    return;
  }
  drawColorBlock(g, p.x, p.y, p.w, 30, p.color, active, 10);
}

function drawColorBlock(g, x, y, w, h, color, active, r) {
  const c = COLORS[color];
  if (active) {
    g.fillStyle = c.deep;
    roundRect(g, x, y, w, h, r); g.fill();
    g.fillStyle = c.main;
    roundRect(g, x, y, w, h > w ? h : h - 8, r); g.fill();
    g.fillStyle = c.light;
  } else {
    g.strokeStyle = c.main;
    g.lineWidth = 3;
    g.globalAlpha = 0.65;
    g.setLineDash([12, 9]);
    roundRect(g, x + 1.5, y + 1.5, w - 3, h - 3, r); g.stroke();
    g.setLineDash([]);
    g.fillStyle = c.main;
  }
  if (h > w) for (let yy = y + 24; yy < y + h - 10; yy += 34) drawPattern(g, x + w / 2, yy, color);
  else for (let i = 0, n = Math.round(w / 34); i < n; i++) drawPattern(g, x + (w / n) * (i + 0.5), y + h / 2 - (active ? 4 : 0), color);
  g.globalAlpha = 1;
}

function drawThorns(g, t) {
  const n = Math.round(t.w / 26);
  const s = t.w / n;
  g.fillStyle = '#7d2a55';
  for (let i = 0; i < n; i++) {
    const h = t.h * (0.85 + 0.35 * rand(i + t.x));
    poly(g, [[t.x + i * s - 4, t.y + t.h + 2], [t.x + (i + 0.5) * s, t.y + t.h - h], [t.x + (i + 1) * s + 4, t.y + t.h + 2]]);
  }
  if (t.h > 40) g.fillRect(t.x, t.y + t.h, t.w, 1600);
}

function drawLamp(g, x, y, lit, time) {
  if (lit) {
    const r = 74 + 4 * Math.sin(time * 2.4);
    g.fillStyle = 'rgba(255,225,77,.22)'; circle(g, x, y - 128, r);
    g.fillStyle = 'rgba(255,225,77,.32)'; circle(g, x, y - 128, r * 0.62);
  }
  g.fillStyle = COLORS.ink;
  g.fillRect(x - 5, y - 100, 10, 100);
  roundRect(g, x - 17, y - 10, 34, 10, 4); g.fill();
  poly(g, [[x - 28, y - 150], [x, y - 176], [x + 28, y - 150]]);
  roundRect(g, x - 20, y - 106, 40, 9, 3); g.fill();
  g.fillStyle = lit ? COLORS.lamp : '#6f9187';
  poly(g, [[x - 21, y - 150], [x + 21, y - 150], [x + 15, y - 106], [x - 15, y - 106]]);
  if (lit) { g.fillStyle = '#fffbe9'; ellipse(g, x, y - 126, 6, 11); }
}

function drawGoal(g, x, y, lit, time) {
  if (lit) {
    g.fillStyle = 'rgba(255,225,77,.2)'; circle(g, x, y - 230, 270 + 8 * Math.sin(time * 2));
    g.fillStyle = 'rgba(255,225,77,.3)'; circle(g, x, y - 230, 170);
  }
  g.fillStyle = '#5f3f2e';
  poly(g, [[x + 74, y + 2], [x + 98, y - 330], [x + 142, y - 330], [x + 176, y + 2]]);
  poly(g, [[x + 112, y - 318], [x - 8, y - 336], [x - 8, y - 350], [x + 130, y - 352]]);
  g.fillStyle = lit ? '#5cab5f' : '#3f7f66';
  circle(g, x + 120, y - 420, 128); circle(g, x + 10, y - 400, 86); circle(g, x + 226, y - 380, 92);
  g.fillStyle = lit ? '#83c96d' : '#4d8f72';
  circle(g, x + 90, y - 456, 66); circle(g, x + 206, y - 414, 40);
  g.fillStyle = COLORS.ink;
  g.fillRect(x - 3, y - 345, 6, 72);
  roundRect(g, x - 28, y - 280, 56, 14, 5); g.fill();
  roundRect(g, x - 24, y - 176, 48, 12, 5); g.fill();
  g.fillStyle = lit ? COLORS.lamp : '#6f9187';
  ellipse(g, x, y - 222, 50, 46);
  g.fillStyle = lit ? '#fffbe9' : '#85a59b';
  ellipse(g, x, y - 222, 20, 45);
}

function drawFirefly(g, x, y, time) {
  const yy = y + 8 * Math.sin(time * 2.2 + x);
  g.fillStyle = 'rgba(255,225,77,.3)'; circle(g, x, yy, 32 + 3 * Math.sin(time * 4));
  g.fillStyle = COLORS.paper;
  const flap = 0.5 + 0.25 * Math.sin(time * 26);
  ellipse(g, x - 9, yy - 14, 6, 13, -flap); ellipse(g, x + 9, yy - 14, 6, 13, flap);
  g.fillStyle = COLORS.ink; circle(g, x, yy - 8, 8);
  g.fillStyle = COLORS.lamp; ellipse(g, x, yy + 5, 11, 13);
}

function drawSign(g, sign, touch, font) {
  const lines = touch ? sign.touch || sign.text : sign.text;
  g.font = `600 21px ${font}`;
  const w = Math.max(...lines.map((l) => g.measureText(l).width)) + 40;
  const h = 26 + lines.length * 30;
  const top = sign.y - 74 - h;
  g.fillStyle = '#5f3f2e';
  g.fillRect(sign.x - 6, top + h - 4, 12, 78);
  g.fillStyle = '#7a5137';
  roundRect(g, sign.x - w / 2, top, w, h, 10); g.fill();
  g.fillStyle = COLORS.paper;
  roundRect(g, sign.x - w / 2 + 7, top + 7, w - 14, h - 14, 6); g.fill();
  g.fillStyle = COLORS.ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  lines.forEach((l, i) => g.fillText(l, sign.x, top + 29 + i * 30));
}

// ---------- 小狐狸 ----------
// pose: { facing, vx, vy, grounded, run（跑步相位）, squash, time, color, scarf: [{x, y}...] 相对脚底的世界偏移, aim（有值时拿手电筒，否则提灯笼） }
function drawFox(g, x, y, pose) {
  const c = COLORS[pose.color];
  const FUR = '#d9512c';
  const DARK = '#5a2420';
  const speed = Math.min(1, Math.abs(pose.vx) / 430);
  const swing = pose.grounded ? Math.sin(pose.run) * speed : 0.7;
  const bob = pose.grounded ? Math.abs(Math.cos(pose.run)) * 4 * speed + Math.sin(pose.time * 2.6) * 1.2 * (1 - speed) : 0;
  const tilt = pose.grounded ? speed * 0.09 : Math.max(-0.14, Math.min(0.16, pose.vy / 6000));

  // 灯笼的光圈，放在身后
  const lx = x + pose.facing * 45;
  const ly = y - 34 - bob;
  const torch = pose.aim !== undefined;
  if (!torch) {
    g.fillStyle = c.main;
    g.globalAlpha = 0.16; circle(g, lx, ly, 74 + 3 * Math.sin(pose.time * 3));
    g.globalAlpha = 0.22; circle(g, lx, ly, 46);
    g.globalAlpha = 1;
  }

  g.save();
  g.translate(x, y);
  g.scale(pose.facing * (1 + pose.squash), 1 - pose.squash);
  g.rotate(tilt);

  // 尾巴
  g.save();
  g.translate(-12, -20 - bob);
  g.rotate(-0.1 + Math.sin(pose.time * 2.6 + pose.run * 0.5) * 0.12 + (pose.grounded ? 0 : -pose.vy / 3200) - speed * 0.3);
  g.fillStyle = FUR;
  g.beginPath(); g.moveTo(4, 8); g.bezierCurveTo(-22, 20, -58, 8, -54, -40); g.bezierCurveTo(-34, -28, -12, -22, 4, -8); g.fill();
  g.fillStyle = COLORS.paper;
  g.beginPath(); g.moveTo(-54, -40); g.bezierCurveTo(-57, -20, -52, -8, -44, 1); g.bezierCurveTo(-38, -8, -34, -16, -30, -27); g.bezierCurveTo(-38, -30, -46, -34, -54, -40); g.fill();
  g.restore();

  // 腿
  g.strokeStyle = DARK;
  g.lineWidth = 10;
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    const fx = s * 7 + s * swing * 13;
    const lift = pose.grounded ? Math.max(0, s * Math.cos(pose.run)) * 9 * speed : s > 0 ? 9 : 3;
    g.beginPath(); g.moveTo(s * 7, -16 - bob); g.lineTo(fx, -5 - lift); g.stroke();
  }
  // 身体
  g.fillStyle = FUR;
  roundRect(g, -17, -48 - bob, 34, 38, 15); g.fill();
  g.fillStyle = COLORS.paper;
  ellipse(g, 7, -25 - bob, 9, 13);
  g.restore();

  // 围巾飘带：用世界坐标，才能自然甩动
  g.strokeStyle = c.deep;
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(x - pose.facing * 6, y - 47 - bob);
  for (const s of pose.scarf) g.lineTo(x + s.x, y + s.y);
  g.stroke();

  g.save();
  g.translate(x, y);
  g.scale(pose.facing * (1 + pose.squash), 1 - pose.squash);
  g.rotate(tilt);
  g.translate(0, -bob);

  // 头
  g.fillStyle = FUR;
  poly(g, [[-21, -68], [-19, -104], [1, -84]]);
  poly(g, [[5, -84], [21, -105], [25, -70]]);
  g.fillStyle = DARK;
  poly(g, [[-19.6, -92], [-19, -104], [-11, -97]]);
  poly(g, [[15, -97], [21, -105], [22.4, -92]]);
  g.fillStyle = FUR;
  g.beginPath(); g.moveTo(-25, -64); g.bezierCurveTo(-26, -92, 24, -94, 28, -68); g.lineTo(41, -58); g.bezierCurveTo(34, -44, -22, -40, -25, -64); g.fill();
  g.fillStyle = COLORS.paper;
  g.beginPath(); g.moveTo(41, -58); g.bezierCurveTo(26, -64, 14, -64, 7, -47); g.bezierCurveTo(22, -46, 36, -49, 41, -58); g.fill();
  g.fillStyle = '#2a1513';
  circle(g, 40, -59, 4);
  const blink = pose.time % 3.7 < 0.12;
  ellipse(g, 13, -69, 4, blink ? 1 : 5.5);

  // 围巾
  g.fillStyle = c.main;
  roundRect(g, -20, -51, 39, 13, 6.5); g.fill();

  if (torch) {
    g.restore();
    drawTorch(g, x, y - 36 - bob, pose.aim, DARK);
    return;
  }

  // 手和灯笼
  g.strokeStyle = DARK;
  g.lineWidth = 8;
  g.beginPath(); g.moveTo(10, -33); g.lineTo(27, -37); g.stroke();
  g.strokeStyle = '#7a5137';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(21, -30); g.lineTo(47, -51); g.stroke();
  g.translate(46, -50);
  g.rotate(-tilt + Math.sin(pose.time * 3 + pose.run) * 0.1 - speed * 0.18);
  g.fillStyle = COLORS.ink;
  g.fillRect(-1.5, 0, 3, 8);
  roundRect(g, -8, 6, 16, 5, 2); g.fill();
  roundRect(g, -7, 32, 14, 4, 2); g.fill();
  g.fillStyle = c.main;
  ellipse(g, 0, 21, 14, 12.5);
  g.fillStyle = c.light;
  ellipse(g, 0, 21, 6, 12);
  g.restore();
}

function drawTorch(g, x, y, aim, arm) {
  g.save();
  g.translate(x, y);
  g.rotate(aim);
  g.strokeStyle = arm;
  g.lineWidth = 8;
  g.beginPath(); g.moveTo(6, 0); g.lineTo(24, 0); g.stroke();
  g.fillStyle = '#e2574c';
  roundRect(g, 18, -6, 24, 12, 4); g.fill();
  g.fillStyle = '#b53a3f';
  poly(g, [[40, -6], [52, -12], [52, 12], [40, 6]]);
  g.fillStyle = '#fffbe9';
  ellipse(g, 53, 0, 4, 11);
  g.restore();
}
