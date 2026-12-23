// 主循环：输入、镜头、绘制和界面。
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const g = canvas.getContext('2d', { alpha: false });
const FONT = getComputedStyle(document.body).fontFamily;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const VIEW_H = 900;      // 镜头高度（世界像素）
const MIN_VIEW_W = 900;  // 竖屏时至少能看到这么宽

const game = {
  world: createWorld(LEVEL_1),
  playing: false,
  touch: matchMedia('(pointer: coarse)').matches,
  time: 0,
  view: { x: 0, y: 0, w: 1600, h: VIEW_H },
  scale: 1,
  dawn: 0,
  prev: { x: 0, y: 0 },
  run: 0,
  squash: 0,
  scarf: [],
  sparks: [],
  rings: [],
};

// ---------- 输入 ----------
// 用 event.code（按键位置），这样开着中文输入法也能操作
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
  ShiftLeft: 'switch', ShiftRight: 'switch', KeyJ: 'switch',
};
const held = new Set();         // 正按着的键或触屏按钮
const pressed = new Set();      // 自上一步以来刚按下的动作
let lastDir = 0;                // 左右同时按时，以后按的为准
const isHeld = (action) => [...held].some((k) => k.action === action);
const sources = {};

function press(id, action) {
  sources[id] ||= { action };
  if (held.has(sources[id])) return;
  held.add(sources[id]);
  pressed.add(action);
  if (action === 'left') lastDir = -1;
  if (action === 'right') lastDir = 1;
}
function release(id) { held.delete(sources[id]); }
function releaseAll() { held.clear(); pressed.clear(); }

addEventListener('keydown', (e) => {
  if (!game.playing || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyR' && !e.repeat) { retry(); return; }
  if (!KEYS[e.code]) return;
  // 焦点在界面按钮上时，空格留给按钮
  if (e.code === 'Space' && e.target.closest?.('button')) return;
  e.preventDefault();
  if (!e.repeat) press(e.code, KEYS[e.code]);
});
addEventListener('keyup', (e) => release(e.code));
addEventListener('blur', releaseAll);
document.addEventListener('visibilitychange', releaseAll);

for (const [id, action] of [['t-left', 'left'], ['t-right', 'right'], ['t-jump', 'jump'], ['t-switch', 'switch']]) {
  const b = $(id);
  b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(id, action); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, () => release(id));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
}
addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch' && !game.touch) { game.touch = true; showControls(); }
});

function readInput() {
  const l = isHeld('left');
  const r = isHeld('right');
  const input = {
    dir: l && r ? lastDir : r ? 1 : l ? -1 : 0,
    jump: isHeld('jump'),
    jumpPressed: pressed.has('jump'),
    switchPressed: pressed.has('switch'),
  };
  pressed.clear();
  return input;
}

// ---------- 界面 ----------
function showControls() {
  $('touch').hidden = !(game.touch && game.playing);
  $('keys-touch').hidden = !game.touch;
  $('keys-board').hidden = game.touch;
}

function updateHud() {
  const n = game.world.found.size;
  $('flies').innerHTML = `${LEVEL_1.fireflies.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<span>萤火虫 ${n}/${LEVEL_1.fireflies.length}</span>`;
  $('t-switch').classList.toggle('orange', game.world.color === ORANGE);
}

function begin() {
  Sound.unlock();
  releaseAll();
  Object.assign(game, { world: createWorld(LEVEL_1), playing: true, sparks: [], rings: [], squash: 0 });
  game.prev = { x: game.world.player.x, y: game.world.player.y };
  resetScarf();
  $('title').hidden = true;
  $('result').hidden = true;
  $('hud').hidden = false;
  document.activeElement?.blur();
  showControls();
  updateHud();
  moveCamera(1);
}

function retry() {
  const { world } = game;
  if (game.playing && !world.won && !world.player.dead) die(world);
}

function showResult() {
  const { world } = game;
  const s = Math.round(world.time);
  const n = world.found.size;
  const total = LEVEL_1.fireflies.length;
  $('score').textContent = `用时 ${Math.floor(s / 60)} 分 ${s % 60} 秒，萤火虫 ${n}/${total}，重来 ${world.falls} 次。`;
  $('hint').textContent = n === total ? '萤火虫都找齐了，太棒了！' : `还有 ${total - n} 只萤火虫藏在岔路上，抬头或低头找找看。`;
  game.playing = false;
  $('result').hidden = false;
  showControls();
  $('again').focus();
}

$('start').addEventListener('click', begin);
$('again').addEventListener('click', begin);
$('retry').addEventListener('click', (e) => { e.currentTarget.blur(); retry(); });
$('sound').addEventListener('click', (e) => {
  Sound.on = !Sound.on;
  e.currentTarget.textContent = `声音：${Sound.on ? '开' : '关'}`;
  e.currentTarget.setAttribute('aria-pressed', Sound.on);
  e.currentTarget.blur();
});

// ---------- 特效 ----------
function burst(x, y, color, n, speed) {
  if (calm.matches) return;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const v = speed * (0.5 + Math.random() * 0.6);
    game.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 5, life: 1, color });
  }
}

function handleEvents() {
  const { world } = game;
  const p = world.player;
  for (const ev of world.events) {
    Sound.play(ev, world.color);
    if (ev === 'jump') game.squash = -0.16;
    if (ev === 'land') { game.squash = 0.2; burst(p.x, p.y - 2, '#b9dba0', 6, 90); }
    if (ev === 'switch') {
      if (!calm.matches) game.rings.push({ x: p.x + p.facing * 45, y: p.y - 34, life: 1, color: COLORS[world.color].main });
      updateHud();
    }
    if (ev === 'die') burst(p.x, p.y - 36, COLORS[world.color].main, 16, 300);
    if (ev === 'respawn') { game.prev = { x: p.x, y: p.y }; resetScarf(); }
    if (ev === 'firefly') { burst(p.x, p.y - 40, COLORS.lamp, 16, 260); updateHud(); }
    if (ev === 'lamp') burst(p.x, p.y - 128, COLORS.lamp, 14, 240);
    if (ev === 'win') { burst(LEVEL_1.goal.x, LEVEL_1.goal.y - 222, COLORS.lamp, 34, 460); setTimeout(showResult, 1700); }
  }
  world.events.length = 0;
}

function resetScarf() {
  const p = game.world.player;
  game.scarf = [1, 2, 3, 4].map((i) => ({ x: p.x - p.facing * i * 9, y: p.y - 45 + i * 4 }));
}

function animate(dt) {
  const p = game.world.player;
  game.time += dt;
  if (p.grounded) game.run += Math.abs(p.vx) * dt * 0.042;
  game.squash *= Math.exp(-dt * 13);
  const goal = game.world.won ? 1 : 0.15 + 0.6 * (game.world.lit.size / LEVEL_1.lamps.length);
  game.dawn += (goal - game.dawn) * (1 - Math.exp(-dt * 1.5));

  // 围巾：每一节追着前一节，保持固定间距
  let ax = p.x - p.facing * 8;
  let ay = p.y - 46;
  for (const s of game.scarf) {
    s.x += (-p.facing * 26 + (calm.matches ? 0 : Math.sin(game.time * 7 + ax * 0.05) * 14)) * dt;
    s.y += 85 * dt;
    const d = Math.hypot(s.x - ax, s.y - ay) || 1;
    if (d > 10) { s.x = ax + ((s.x - ax) / d) * 10; s.y = ay + ((s.y - ay) / d) * 10; }
    ax = s.x; ay = s.y;
  }
  for (const s of game.sparks) { s.x += s.vx * dt; s.y += s.vy * dt; s.vy += 420 * dt; s.life -= dt * 1.7; }
  for (const r of game.rings) r.life -= dt * 2.4;
  game.sparks = game.sparks.filter((s) => s.life > 0);
  game.rings = game.rings.filter((r) => r.life > 0);
}

// ---------- 镜头与绘制 ----------
const BARE_SPOTS = [
  ...LEVEL_1.thorns, ...LEVEL_1.walls,
  ...[...LEVEL_1.signs, ...LEVEL_1.lamps].map((o) => ({ x: o.x, w: 0 })),
];

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  game.scale = Math.min(canvas.height / VIEW_H, canvas.width / MIN_VIEW_W);
  game.view.w = canvas.width / game.scale;
  game.view.h = canvas.height / game.scale;
  moveCamera(1);
}

function moveCamera(k) {
  const { view, world: { player: p } } = game;
  const clamp = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v)));
  // 标题画面时把小狐狸放在右侧，给面板让位
  const wide = innerWidth > 900;
  const tx = game.playing || game.world.won
    ? clamp(p.x + p.facing * 90 - view.w / 2, 0, LEVEL_1.width - view.w)
    : wide ? p.x - view.w * 0.68 : p.x - view.w / 2;
  const ty = clamp(p.y - view.h * 0.6, -200, LEVEL_1.height - view.h);
  view.x += (tx - view.x) * k;
  view.y += (ty - view.y) * k;
}

function render(alpha) {
  const { world, view, time } = game;
  const p = world.player;
  g.setTransform(game.scale, 0, 0, game.scale, -view.x * game.scale, -view.y * game.scale);
  drawBackdrop(g, view, game.dawn, LEVEL_1.height);

  const visible = (r) => r.x < view.x + view.w + 60 && r.x + r.w > view.x - 60;
  const near = (o, m = 330) => o.x > view.x - m && o.x < view.x + view.w + m;

  // 标题画面左侧超出地图，用地面补上
  if (view.x < 0) drawGround(g, { x: -2400, y: 1200, w: 2402, h: 400 }, false);
  if (near(LEVEL_1.goal, 500)) drawGoal(g, LEVEL_1.goal.x, LEVEL_1.goal.y, world.won, time);
  LEVEL_1.thorns.filter(visible).forEach((t) => drawThorns(g, t));
  for (const r of LEVEL_1.grounds.filter(visible)) {
    drawPlants(g, r, BARE_SPOTS);
    drawGround(g, r, r.y + r.h < LEVEL_1.height);
  }
  LEVEL_1.signs.filter((s) => near(s)).forEach((s) => drawSign(g, s, game.touch, FONT));
  LEVEL_1.lamps.forEach((l, i) => { if (near(l)) drawLamp(g, l.x, l.y, world.lit.has(i), time); });
  LEVEL_1.platforms.filter(visible).forEach((q) => drawPlatform(g, q, q.color === world.color));
  LEVEL_1.walls.filter(visible).forEach((w) => drawColorBlock(g, w.x, w.y, w.w, w.h, w.color, w.color === world.color, 14));
  LEVEL_1.fireflies.forEach((f, i) => { if (!world.found.has(i) && near(f)) drawFirefly(g, f.x, f.y, time); });

  for (const r of game.rings) {
    g.strokeStyle = r.color;
    g.globalAlpha = r.life * 0.7;
    g.lineWidth = 12 * r.life;
    g.beginPath(); g.arc(r.x, r.y, 40 + 230 * (1 - r.life), 0, Math.PI * 2); g.stroke();
  }
  g.globalAlpha = 1;

  if (!p.dead) {
    const x = game.prev.x + (p.x - game.prev.x) * alpha;
    const y = game.prev.y + (p.y - game.prev.y) * alpha;
    drawFox(g, x, y, {
      facing: p.facing, vx: p.vx, vy: p.vy, grounded: p.grounded, color: world.color,
      run: game.run, squash: game.squash, time,
      scarf: game.scarf.map((s) => ({ x: s.x - p.x, y: s.y - p.y })),
    });
  }
  for (const s of game.sparks) {
    g.fillStyle = s.color;
    circle(g, s.x, s.y, s.r * s.life);
  }
}

let last = 0;
let left = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000 || 0, 0.05); // 切走标签页再回来时不会瞬移
  last = now;
  left += dt;
  while (left >= TUNING.step) {
    left -= TUNING.step;
    const p = game.world.player;
    game.prev = { x: p.x, y: p.y };
    if (game.playing) {
      stepWorld(game.world, readInput());
      handleEvents();
    }
  }
  animate(dt);
  moveCamera(1 - Math.exp(-dt * 6));
  render(left / TUNING.step);
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resetScarf();
game.dawn = 0.15;
showControls();
resize();
requestAnimationFrame(frame);
