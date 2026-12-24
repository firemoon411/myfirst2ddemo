// 第 3 关的高塔美术，画法约定同 art.js。
// 塔是剖开的：墙上的窗洞真的能看见外面的天空，越往上天越黑。

const SKY = ['#f7b27a', '#ee8f86', '#b0699a', '#5f4a91', '#2c2a5e'];   // 塔底到塔顶
const STONE = { main: '#5b4566', top: '#8d7396', light: '#a88fae', dark: '#4b3856' };
const FLOOR_WALLS = ['#dfcbbf', '#d3bfcb', '#bfb5d2', '#a5a6cf'];

function drawTowerSky(g, view, level, time) {
  const climb = Math.max(0, Math.min(1, 1 - (view.y + view.h / 2 - 500) / (level.height - 1000)));
  const k = Math.min(climb * (SKY.length - 1), SKY.length - 1.001);
  const i = Math.floor(k);
  g.fillStyle = mix(SKY[i], SKY[i + 1], k - i);
  g.fillRect(view.x, view.y, view.w, view.h);

  // 星星：爬过一半才慢慢亮起来
  const stars = Math.max(0, climb * 2 - 1);
  g.fillStyle = '#fff3c9';
  for (let s = 0; stars && s < 70; s++) {
    g.globalAlpha = stars * (0.55 + 0.45 * Math.sin(time * 1.5 + s * 2));
    circle(g, view.x + view.w * rand(s), view.y + view.h * ((rand(s + 200) + climb * 0.4) % 1), 1.5 + 2.5 * rand(s + 400));
  }
  g.globalAlpha = 1;

  // 夕阳和远山，随着往上爬沉到画面下方
  const horizon = view.y + view.h * (0.72 + climb * 1.1);
  g.fillStyle = '#ffd29a'; circle(g, view.x + view.w * 0.9, horizon - 90, 150);
  g.fillStyle = '#fff0c2'; circle(g, view.x + view.w * 0.9, horizon - 90, 96);
  for (const [c, base, size, gap] of [['#b8688a', 0, 150, 300], ['#7d4f80', 110, 120, 210]]) {
    g.fillStyle = c;
    for (let x = -100, n = 0; x < view.w + 200; x += gap, n++) ellipse(g, view.x + x, horizon + base + 40, gap * 0.8, size * (0.6 + 0.6 * rand(n + base)));
    g.fillRect(view.x, horizon + base + 40, view.w, view.h * 2);
  }

  // 云：比塔动得慢，显得远
  g.fillStyle = mix('#ffe0bd', '#6d5fa6', climb);
  for (let n = 0; n < 16; n++) {
    const y = view.y * 0.45 + 120 + n * 210;
    if (y < view.y - 80 || y > view.y + view.h + 80) continue;
    const span = view.w + 500;
    const x = view.x - 250 + ((rand(n + 30) * span + time * (6 + 8 * rand(n))) % span);
    roundRect(g, x - 120, y, 240, 34, 17); g.fill();
    circle(g, x - 30, y, 38); circle(g, x + 34, y + 4, 28);
  }
}

// 窗洞、挂旗等装饰的位置都由楼层算出来
function towerWindows(level) {
  return level.floors.slice(0, -1).flatMap((y, f) => {
    const left = f % 2 ? 930 : 330;
    return [{ x: left, y: y - 330 }, { x: 1260 - left, y: y - 640 }];
  });
}

function drawTowerInside(g, view, level) {
  const { floors } = level;
  const holes = towerWindows(level);
  for (let f = 0; f < floors.length - 1; f++) {
    const top = floors[f + 1];
    const h = floors[f] - top;
    if (top > view.y + view.h || floors[f] < view.y) continue;
    const windows = holes.filter((o) => o.y < floors[f] && o.y > top);
    g.fillStyle = FLOOR_WALLS[f];
    g.beginPath();
    g.rect(40, top + 20, level.width - 80, h);
    for (const o of windows) g.roundRect(o.x - 62, o.y - 190, 124, 200, [62, 62, 4, 4]);
    g.fill('evenodd');
    // 零散的砖
    g.fillStyle = 'rgba(80,50,95,.09)';
    for (let n = 0; n < 34; n++) {
      const row = Math.floor(rand(n + f * 50) * (h / 44 - 2)) + 2;
      const x = 60 + Math.floor(rand(n + f * 50 + 9) * 12) * 96 + (row % 2) * 48;
      const y = top + row * 44;
      if (x + 88 > 1250 || windows.some((o) => x + 88 > o.x - 86 && x < o.x + 86 && y + 36 > o.y - 214 && y < o.y + 30)) continue;
      roundRect(g, x, y, 88, 36, 5); g.fill();
    }
    for (const o of windows) {
      g.strokeStyle = STONE.light; g.lineWidth = 12;
      roundRect(g, o.x - 62, o.y - 190, 124, 200, [62, 62, 4, 4]); g.stroke();
      g.fillStyle = STONE.light;
      g.fillRect(o.x - 4, o.y - 190, 8, 200);
      g.fillStyle = STONE.top; roundRect(g, o.x - 84, o.y + 6, 168, 20, 6); g.fill();
    }
  }
}

function drawStone(g, r) {
  g.fillStyle = STONE.main;
  g.fillRect(r.x, r.y, r.w, r.h + (r.y + r.h > 5000 ? 1600 : 0));
  g.fillStyle = STONE.dark;
  if (r.h > r.w) {
    for (let y = r.y + 60, n = 0; y < r.y + r.h - 40; y += 70, n++) g.fillRect(r.x + (n % 2 ? r.w * 0.45 : 0), y, r.w * 0.55, 8);
  } else {
    for (let x = r.x + 60, n = 0; x < r.x + r.w - 40; x += 110, n++) roundRect(g, x, r.y + 28, 50, 10, 3), g.fill();
  }
  if (r.w <= 50 && r.h > 1000) return;   // 外墙没有可站的顶面
  g.fillStyle = STONE.top; g.fillRect(r.x, r.y, r.w, 16);
  g.fillStyle = STONE.light; g.fillRect(r.x, r.y, r.w, 6);
}

// 塔顶边缘的城垛，只是装饰
function drawBattlements(g, level) {
  const y = level.floors[level.floors.length - 1];
  for (const x of [-26, 58, level.width - 114, level.width - 30]) {
    g.fillStyle = STONE.dark; g.fillRect(x, y - 52, 56, 54);
    g.fillStyle = STONE.top; g.fillRect(x, y - 52, 56, 10);
  }
  g.fillStyle = STONE.dark;
  poly(g, [[-26, y], [level.width + 26, y], [level.width, y + 60], [0, y + 60]]);
}

function drawTowerDoor(g, x, y) {
  g.fillStyle = STONE.top; roundRect(g, x - 62, y - 168, 124, 168, [62, 62, 0, 0]); g.fill();
  g.fillStyle = '#7a5137'; roundRect(g, x - 48, y - 154, 96, 154, [48, 48, 0, 0]); g.fill();
  g.fillStyle = '#5f3f2e'; g.fillRect(x - 3, y - 154, 6, 154);
  g.fillStyle = COLORS.lamp; circle(g, x + 16, y - 70, 5);
}

// 木台和活板门
function drawShelf(g, p) {
  g.fillStyle = '#6b4330'; roundRect(g, p.x, p.y, p.w, 26, 6); g.fill();
  g.fillStyle = '#b97a4a'; roundRect(g, p.x, p.y, p.w, 15, 6); g.fill();
  g.fillStyle = '#6b4330';
  for (let x = p.x + 44; x < p.x + p.w - 10; x += 44) g.fillRect(x, p.y, 3, 15);
}

// 移动平台的轨道：看得出它会走到哪里
function drawTrack(g, m) {
  const x = m.x + m.w / 2;
  const y = m.y + 14;
  // 塔顶背景是夜空，轨道换成浅色才看得清
  const c = m.y < 1000 ? '200,185,235' : '60,38,75';
  g.strokeStyle = `rgba(${c},.38)`;
  g.fillStyle = `rgba(${c},.5)`;
  g.lineWidth = 6;
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + m.dx, y + m.dy); g.stroke();
  circle(g, x, y, 10); circle(g, x + m.dx, y + m.dy, 10);
}

function drawMover(g, m, x, y, active) {
  if (m.color) drawColorBlock(g, x, y, m.w, 30, m.color, active, 10);
  else {
    g.fillStyle = '#23685f'; roundRect(g, x, y, m.w, 30, 10); g.fill();
    g.fillStyle = '#4fb3a0'; roundRect(g, x, y, m.w, 21, 10); g.fill();
    g.fillStyle = '#c9f0df'; roundRect(g, x + 12, y + 4, m.w - 24, 4, 2); g.fill();
  }
  if (m.color && !active) return;
  g.fillStyle = COLORS.ink; circle(g, x + m.w / 2, y + 24, 10);
  g.fillStyle = COLORS.paper; circle(g, x + m.w / 2, y + 24, 4);
}

// age：踩上后过了多少秒，0 为完好
function drawCrumbler(g, c, age, active, time) {
  const { crumbleDelay: delay, crumbleGone: gone } = TUNING;
  if (age >= delay) {
    const t = age - delay;
    // 碎块往下掉
    if (t < 0.7 && active) {
      g.fillStyle = c.color ? COLORS[c.color].main : '#9a8a78';
      g.globalAlpha = 1 - t / 0.7;
      for (let i = 0; i < 5; i++) {
        const s = c.w / 5;
        g.save();
        g.translate(c.x + s * (i + 0.5), c.y + 14 + 700 * t * t + 60 * t * rand(i));
        g.rotate((rand(i + 4) - 0.5) * 5 * t);
        g.fillRect(-s / 2 + 2, -11, s - 4, 22);
        g.restore();
      }
      g.globalAlpha = 1;
    }
    // 快长回来时，虚线框由淡变实
    g.strokeStyle = c.color ? COLORS[c.color].main : '#6b5a4e';
    g.globalAlpha = 0.2 + 0.5 * Math.min(1, t / gone);
    g.lineWidth = 3;
    g.setLineDash([6, 10]);
    roundRect(g, c.x + 2, c.y + 2, c.w - 4, 24, 6); g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
    return;
  }
  const shake = age > 0 ? Math.sin(time * 70) * (1 + 3 * (age / delay)) : 0;
  const x = c.x + shake;
  if (c.color) drawColorBlock(g, x, c.y, c.w, 30, c.color, active, 4);
  else {
    g.fillStyle = '#7d6d5e'; roundRect(g, x, c.y, c.w, 30, 4); g.fill();
    g.fillStyle = '#c2b19a'; roundRect(g, x, c.y, c.w, 21, 4); g.fill();
  }
  // 裂纹，踩上后变粗；颜色不对时也淡淡地显示，好提前看出会塌
  g.globalAlpha = c.color && !active ? 0.45 : 1;
  g.strokeStyle = c.color ? COLORS.ink : '#4c3f38';
  g.lineWidth = age > 0 ? 5 : 3;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const f of [0.22, 0.55, 0.82]) {
    const cx = x + c.w * f;
    g.beginPath(); g.moveTo(cx - 5, c.y + 1); g.lineTo(cx + 5, c.y + 10); g.lineTo(cx - 3, c.y + 17); g.lineTo(cx + 6, c.y + 28); g.stroke();
  }
  g.globalAlpha = 1;
}

// 终点：塔顶的大灯。点亮后光束绕着转
function drawBeacon(g, x, y, lit, time) {
  const cy = y - 222;
  if (lit) {
    g.fillStyle = 'rgba(255,225,77,.2)';
    for (const a of [0, Math.PI]) {
      const r = time * 0.5 + a;
      poly(g, [[x, cy], [x + Math.cos(r - 0.13) * 1700, cy + Math.sin(r - 0.13) * 1700], [x + Math.cos(r + 0.13) * 1700, cy + Math.sin(r + 0.13) * 1700]]);
    }
    circle(g, x, cy, 210 + 8 * Math.sin(time * 2));
    g.fillStyle = 'rgba(255,225,77,.35)'; circle(g, x, cy, 130);
  }
  g.fillStyle = '#a8433f'; poly(g, [[x - 92, y - 290], [x, y - 372], [x + 92, y - 290]]);
  g.fillStyle = STONE.light; g.fillRect(x - 3, y - 404, 6, 40); circle(g, x, y - 406, 9);
  g.fillStyle = STONE.dark;
  g.fillRect(x - 76, y - 292, 12, 292); g.fillRect(x + 64, y - 292, 12, 292);
  g.fillStyle = STONE.top;
  roundRect(g, x - 84, y - 296, 168, 16, 5); g.fill();
  g.fillStyle = STONE.light; g.fillRect(x - 2, y - 282, 4, 20);
  g.fillStyle = lit ? COLORS.lamp : '#8a7ea6'; ellipse(g, x, cy, 46, 48);
  g.fillStyle = lit ? '#fffbe9' : '#a79cbd'; ellipse(g, x, cy, 19, 46);
  g.fillStyle = COLORS.ink; roundRect(g, x - 26, cy - 54, 52, 12, 4); g.fill(); roundRect(g, x - 24, cy + 42, 48, 12, 4); g.fill();
}
