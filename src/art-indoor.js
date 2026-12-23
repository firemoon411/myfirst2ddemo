// 第 2 关的室内美术，画法约定同 art.js。
// 分两层：先画亮着灯的房间，再盖一层“黑暗”，手电筒的光在黑暗上挖洞。

const NIGHT = '#170f2b';

function drawInterior(g, view, level) {
  g.fillStyle = '#3a2434';
  g.fillRect(view.x, view.y, view.w, view.h);
  for (const r of level.rooms) {
    if (r.x > view.x + view.w || r.x + r.w < view.x) continue;
    g.fillStyle = r.wall;
    g.fillRect(r.x, r.top, r.w, 2200);
    g.fillStyle = r.stripe;
    for (let x = r.x + 30; x < r.x + r.w; x += 100) {
      if (x + 50 > view.x && x < view.x + view.w) g.fillRect(x, r.top, 50, 2200);
    }
    g.fillStyle = '#f3dfbd';
    g.fillRect(r.x, r.top + 46, r.w, 12);
  }
  // 地下室
  g.fillStyle = '#3a2434';
  g.fillRect(view.x, 1230, view.w, 1200);
  g.fillStyle = '#5b3a45';
  g.fillRect(view.x, 1210, view.w, 24);
  for (const d of level.decor) if (d.x > view.x - 200 && d.x < view.x + view.w + 200) DECOR[d.kind](g, d.x, d.y);
}

const DECOR = {
  window(g, x, y) {
    g.fillStyle = '#f3dfbd'; roundRect(g, x - 82, y - 230, 164, 230, [82, 82, 6, 6]); g.fill();
    g.fillStyle = '#35539a'; roundRect(g, x - 68, y - 216, 136, 202, [68, 68, 2, 2]); g.fill();
    g.fillStyle = '#fdf0c4'; circle(g, x + 24, y - 148, 24);
    g.fillStyle = '#35539a'; circle(g, x + 13, y - 154, 21);
    g.fillStyle = '#f3dfbd'; g.fillRect(x - 5, y - 216, 10, 204); g.fillRect(x - 68, y - 104, 136, 9);
    roundRect(g, x - 96, y - 10, 192, 18, 5); g.fill();
  },
  painting(g, x, y) {
    g.fillStyle = '#e6b84c'; roundRect(g, x - 74, y - 104, 148, 112, 6); g.fill();
    g.fillStyle = '#a9d4d0'; g.fillRect(x - 60, y - 90, 120, 84);
    g.fillStyle = '#fbe6a6'; circle(g, x + 26, y - 64, 14);
    g.fillStyle = '#4f9a62'; poly(g, [[x - 60, y - 6], [x - 60, y - 34], [x - 22, y - 66], [x + 12, y - 32], [x + 34, y - 48], [x + 60, y - 24], [x + 60, y - 6]]);
  },
  sofa(g, x, y) {
    g.fillStyle = '#5a2420'; g.fillRect(x - 84, y - 14, 10, 14); g.fillRect(x + 74, y - 14, 10, 14);
    g.fillStyle = '#2f6f86'; roundRect(g, x - 88, y - 100, 176, 76, 24); g.fill();
    g.fillStyle = '#3d879f'; roundRect(g, x - 74, y - 52, 148, 40, 10); g.fill();
    roundRect(g, x - 106, y - 66, 36, 56, 14); g.fill(); roundRect(g, x + 70, y - 66, 36, 56, 14); g.fill();
    g.fillStyle = '#e6b84c'; roundRect(g, x + 24, y - 82, 36, 34, 8); g.fill();
  },
  clock(g, x, y) {
    g.fillStyle = '#6b3f2b'; roundRect(g, x - 34, y - 232, 68, 232, [34, 34, 4, 4]); g.fill();
    g.fillStyle = '#4c2a1e'; roundRect(g, x - 20, y - 150, 40, 112, 6); g.fill();
    g.fillStyle = '#e6b84c'; g.fillRect(x - 2, y - 146, 4, 66); circle(g, x, y - 76, 11);
    g.fillStyle = COLORS.paper; circle(g, x, y - 192, 25);
    g.fillStyle = COLORS.ink; g.fillRect(x - 2, y - 210, 4, 20); g.fillRect(x - 2, y - 194, 15, 4);
  },
  books(g, x, y) {
    g.fillStyle = '#6b3f2b'; roundRect(g, x - 62, y - 226, 124, 226, 5); g.fill();
    for (let row = 0; row < 4; row++) {
      const base = y - 12 - row * 53;
      g.fillStyle = '#4c2a1e'; g.fillRect(x - 53, base - 43, 106, 43);
      for (let i = 0; i < 7; i++) {
        const k = x + row * 9 + i;
        if (rand(k) < 0.15) continue;
        g.fillStyle = ['#c4475c', '#e6b84c', '#3d879f', '#f3dfbd', '#5cab5f'][Math.floor(rand(k + 3) * 5)];
        const h = 27 + 12 * rand(k + 6);
        g.fillRect(x - 50 + i * 14.5, base - h, 12, h);
      }
    }
  },
  plant(g, x, y) {
    g.fillStyle = '#3f8558';
    for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) ellipse(g, x + Math.sin(a) * 34, y - 44 - Math.cos(a) * 38, 12, 40, a);
    g.fillStyle = '#d9764a'; poly(g, [[x - 26, y - 44], [x + 26, y - 44], [x + 18, y], [x - 18, y]]);
    g.fillStyle = '#e88f62'; g.fillRect(x - 30, y - 50, 60, 12);
  },
  coats(g, x, y) {
    g.fillStyle = '#6b3f2b'; g.fillRect(x - 5, y - 200, 10, 200); g.fillRect(x - 38, y - 188, 76, 9);
    roundRect(g, x - 28, y - 10, 56, 10, 4); g.fill();
    g.fillStyle = '#c4475c'; poly(g, [[x - 32, y - 184], [x - 54, y - 80], [x - 12, y - 80]]);
    g.fillStyle = '#e6b84c'; ellipse(g, x + 32, y - 190, 26, 7); ellipse(g, x + 32, y - 197, 14, 12);
  },
};

// 地板、墙和天花板
function drawWoodBlock(g, r) {
  g.fillStyle = '#54313a';
  g.fillRect(r.x, r.y, r.w, r.h + (r.y + r.h > 1400 ? 1600 : 0));
  if (r.y < -100) { g.fillStyle = '#f3dfbd'; g.fillRect(r.x, r.y + r.h - 14, r.w, 14); return; }
  g.fillStyle = '#c98a55'; g.fillRect(r.x, r.y, r.w, Math.min(24, r.h));
  g.fillStyle = '#a86c41';
  for (let x = r.x + 90; x < r.x + r.w - 10; x += 90) g.fillRect(x, r.y + 8, 4, 16);
  g.fillStyle = '#e8b27a'; g.fillRect(r.x, r.y, r.w, 8);
}

// 盖在黑暗上面的淡淡轮廓，保证真正的地板始终看得见
function drawFloorEdge(g, r) {
  g.fillStyle = '#6d5a94';
  if (r.y < -100) g.fillRect(r.x, r.y + r.h - 4, r.w, 4);
  else g.fillRect(r.x, r.y, r.w, r.w < 60 ? r.h : 6);   // 矮墙整块显示，免得一头撞上
}

function fillShapes(g, shapes) { shapes.forEach((s) => poly(g, s)); }

// 在黑暗层上挖出光。sources: { wide, core: 多边形组, circles: [{x, y, r}], strength }
function drawDarkness(d, view, scale, light) {
  d.setTransform(1, 0, 0, 1, 0, 0);
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, d.canvas.width, d.canvas.height);
  d.globalAlpha = 0.9 * light.strength;
  d.fillStyle = NIGHT;
  d.fillRect(0, 0, d.canvas.width, d.canvas.height);
  d.setTransform(scale, 0, 0, scale, -view.x * scale, -view.y * scale);
  d.globalCompositeOperation = 'destination-out';
  d.fillStyle = '#000';
  d.globalAlpha = 0.6;
  fillShapes(d, light.wide);
  for (const c of light.circles) circle(d, c.x, c.y, c.r);
  d.globalAlpha = 1;
  fillShapes(d, light.core);
  for (const c of light.circles) circle(d, c.x, c.y, c.r * 0.68);
}

// 光路砖：glow 为剩余秒数，快消失时缩小
function drawRoadTile(g, q, glow, time) {
  if (glow <= 0) {
    // 没照到时只有一粒微光，提示这里藏着东西
    g.globalAlpha = 0.3 + 0.45 * Math.max(0, Math.sin(time * 1.6 + q.x * 0.037));
    g.fillStyle = '#cdb8ff';
    circle(g, q.x + q.w / 2, q.y + 10, 4);
    g.globalAlpha = 1;
    return;
  }
  const k = Math.min(1, glow / 0.7);
  const w = (q.w - 4) * (0.35 + 0.65 * k);
  const x = q.x + (q.w - w) / 2;
  g.globalAlpha = 0.35 + 0.65 * k;
  g.fillStyle = '#d99a1c'; roundRect(g, x, q.y, w, 24, 7); g.fill();
  g.fillStyle = COLORS.lamp; roundRect(g, x, q.y, w, 17, 7); g.fill();
  g.fillStyle = '#fffbe9'; roundRect(g, x + 7, q.y + 4, Math.max(0, w - 14), 4, 2); g.fill();
  g.globalAlpha = 1;
}

function drawMirror(g, m, time) {
  g.save();
  g.translate(m.x1, m.y1);
  g.rotate(Math.atan2(m.y2 - m.y1, m.x2 - m.x1));
  const w = Math.hypot(m.x2 - m.x1, m.y2 - m.y1);
  g.fillStyle = '#8a6a2e';
  g.fillRect(26, -70, 5, 64); g.fillRect(w - 31, -70, 5, 64);
  g.fillStyle = '#e6b84c'; roundRect(g, -10, -20, w + 20, 20, 8); g.fill();
  g.fillStyle = '#c8ecf5'; g.fillRect(0, -9, w, 9);
  g.fillStyle = '#fff';
  const s = (time * 70) % (w + 160);
  if (s < w - 34) g.fillRect(s, -9, 34, 9);
  g.restore();
}

function drawGlass(g, t) {
  const n = 3;
  for (let i = 0; i < n; i++) {
    g.fillStyle = i % 2 ? '#9fe0ea' : '#5fb6c9';
    const s = t.w / n;
    poly(g, [[t.x + i * s, t.y + t.h], [t.x + (i + 0.3 + 0.4 * rand(i + t.x)) * s, t.y - 4], [t.x + (i + 1) * s, t.y + t.h]]);
  }
}

function drawFloorLamp(g, x, y, lit) {
  g.fillStyle = lit ? '#e6b84c' : '#6d5a94';
  g.fillRect(x - 4, y - 118, 8, 112);
  roundRect(g, x - 24, y - 9, 48, 9, 4); g.fill();
  g.fillStyle = lit ? COLORS.lamp : '#8875b0';
  poly(g, [[x - 20, y - 164], [x + 20, y - 164], [x + 38, y - 112], [x - 38, y - 112]]);
  if (lit) { g.fillStyle = '#fffbe9'; ellipse(g, x, y - 112, 24, 6); }
}

// 终点：拉一下绳子，吊灯亮起，整座老宅来电
function drawChandelier(g, x, y, lit, top) {
  const cy = y - 270;
  g.fillStyle = lit ? '#e6b84c' : '#6d5a94';
  g.fillRect(x - 4, top, 8, cy - top);
  roundRect(g, x - 130, cy, 260, 14, 7); g.fill();
  poly(g, [[x - 34, cy], [x, cy - 46], [x + 34, cy]]);
  poly(g, [[x - 46, cy + 14], [x + 46, cy + 14], [x, cy + 54]]);
  for (const dx of [-116, -58, 58, 116]) {
    g.fillStyle = lit ? COLORS.paper : '#8875b0'; g.fillRect(x + dx - 7, cy - 32, 14, 32);
    g.fillStyle = lit ? COLORS.lamp : '#4b3d6c'; ellipse(g, x + dx, cy - 46, 9, 16);
  }
  g.fillStyle = '#b9a4e6';
  g.fillRect(x - 2, cy + 50, 4, 118 + (lit ? 16 : 0));
  g.fillStyle = '#ff7a5c'; circle(g, x, cy + 174 + (lit ? 16 : 0), 11);
}
