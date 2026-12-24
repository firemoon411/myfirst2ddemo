// 主循环：输入、镜头、绘制和界面。
const $ = (id) => document.getElementById(id);
const canvas = $('view');
const g = canvas.getContext('2d', { alpha: false });
const FONT = getComputedStyle(document.body).fontFamily;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const VIEW_H = 900;      // 镜头高度（世界像素）
const MIN_VIEW_W = 900;  // 竖屏时至少能看到这么宽

const LEVELS = [LEVEL_1, LEVEL_2, LEVEL_3];
let level = LEVEL_1;
// 黑暗层单独一张画布，手电筒的光在上面挖洞
const dark = document.createElement('canvas').getContext('2d');

const game = {
  world: createWorld(level),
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
  look: 1,         // 画面上小狐狸朝哪边；拿手电筒时跟着光走
  lastRoad: 0,
  floor: 0,        // 界面上正显示的楼层
};

// ---------- 输入 ----------
// 用 event.code（按键位置），这样开着中文输入法也能操作
const KEYS = {
  ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
  ShiftLeft: 'switch', ShiftRight: 'switch', KeyJ: 'switch',
  KeyQ: 'aimUp', KeyE: 'aimDown',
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

// 手电筒瞄准，三种方式，用哪种就切到哪种：
// keys 跟着面朝方向，Q/E 调高低；mouse 指向光标；point 锁定手指点过的位置
const aim = { mode: 'keys', tilt: 0.05, sx: 0, sy: 0, x: 0, y: 0 };
const toWorld = (cx, cy) => ({
  x: game.view.x + (cx * canvas.width) / innerWidth / game.scale,
  y: game.view.y + (cy * canvas.height) / innerHeight / game.scale,
});
addEventListener('pointermove', (e) => {
  if (!game.playing || e.pointerType === 'touch') return;
  Object.assign(aim, { mode: 'mouse', sx: e.clientX, sy: e.clientY });
});
for (const type of ['pointerdown', 'pointermove']) {
  canvas.addEventListener(type, (e) => {
    if (game.playing && e.pointerType === 'touch') Object.assign(aim, { mode: 'point' }, toWorld(e.clientX, e.clientY));
  });
}

function readAim() {
  const p = game.world.player;
  const turn = (isHeld('aimDown') ? 1 : 0) - (isHeld('aimUp') ? 1 : 0);
  if (turn) {
    if (aim.mode !== 'keys') Object.assign(aim, { mode: 'keys', tilt: 0.05 });
    aim.tilt = Math.max(-1.5, Math.min(1.5, aim.tilt + turn * 2.4 * TUNING.step));
  }
  // 走过了点过的位置，就恢复朝前照
  if (aim.mode === 'point' && ((aim.x - p.x) * Math.sign(p.vx) < -140 || Math.hypot(aim.x - p.x, aim.y - p.y) > 1600)) {
    Object.assign(aim, { mode: 'keys', tilt: 0.05 });
  }
  if (aim.mode === 'keys') return p.facing > 0 ? aim.tilt : Math.PI - aim.tilt;
  const t = aim.mode === 'mouse' ? toWorld(aim.sx, aim.sy) : aim;
  const o = torchOrigin(p);
  return Math.atan2(t.y - o.y, t.x - o.x);
}

function readInput() {
  const l = isHeld('left');
  const r = isHeld('right');
  const input = {
    dir: l && r ? lastDir : r ? 1 : l ? -1 : 0,
    jump: isHeld('jump'),
    jumpPressed: pressed.has('jump'),
    switchPressed: pressed.has('switch'),
    aim: readAim(),
  };
  pressed.clear();
  return input;
}

// ---------- 界面 ----------
function showControls() {
  $('touch').hidden = !(game.touch && game.playing);
  $('t-switch').hidden = !!level.flashlight;
  canvas.classList.toggle('aiming', !!level.flashlight && game.playing);
  $('keys-touch').hidden = !game.touch;
  $('keys-board').hidden = game.touch;
}

// 爬塔时在第几层；其他关卡为 0
function currentFloor() {
  const { player: p } = game.world;
  return level.floors ? Math.max(1, level.floors.filter((y) => p.y <= y + 1).length) : 0;
}

function updateHud() {
  const n = game.world.found.size;
  $('flies').innerHTML = `${level.fireflies.map((_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}<span>萤火虫 ${n}/${level.fireflies.length}</span>`;
  const floor = currentFloor();
  $('floor').hidden = !floor;
  $('floor').textContent = floor === level.floors?.length ? '塔顶' : `第 ${floor} 层`;
  $('t-switch').classList.toggle('orange', game.world.color === ORANGE);
}

function begin(index) {
  level = LEVELS[index];
  bareSpots = findBareSpots();
  Object.assign(aim, { mode: 'keys', tilt: 0.05 });
  Sound.unlock();
  releaseAll();
  Object.assign(game, { world: createWorld(level), playing: true, sparks: [], rings: [], squash: 0, look: 1, dawn: level.flashlight ? 0 : 0.15 });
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
  const total = level.fireflies.length;
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  $('result-title').textContent = level.doneText;
  $('next').hidden = !next;
  $('first').hidden = !!next;
  $('score').textContent = `用时 ${Math.floor(s / 60)} 分 ${s % 60} 秒，萤火虫 ${n}/${total}，重来 ${world.falls} 次。`;
  $('hint').textContent = n === total ? '萤火虫都找齐了，太棒了！' : `还有 ${total - n} 只萤火虫藏在岔路上，抬头或低头找找看。`;
  game.playing = false;
  $('result').hidden = false;
  showControls();
  (next ? $('next') : $('again')).focus();
}

$('start-1').addEventListener('click', () => begin(0));
$('start-2').addEventListener('click', () => begin(1));
$('start-3').addEventListener('click', () => begin(2));
$('again').addEventListener('click', () => begin(LEVELS.indexOf(level)));
$('next').addEventListener('click', () => begin(LEVELS.indexOf(level) + 1));
$('first').addEventListener('click', () => begin(0));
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
    if (ev === 'road') {
      // 扫光时会连续照亮很多砖，声音隔一会儿才响一次
      if (game.time - game.lastRoad > 0.25) Sound.play(ev);
      game.lastRoad = game.time;
      continue;
    }
    Sound.play(ev, world.color);
    if (ev === 'jump') game.squash = -0.16;
    if (ev === 'land') { game.squash = 0.2; burst(p.x, p.y - 2, level.flashlight ? '#cdb8ff' : level.tower ? '#e9dcea' : '#b9dba0', 6, 90); }
    if (ev === 'switch') {
      if (!calm.matches) game.rings.push({ x: p.x + p.facing * 45, y: p.y - 34, life: 1, color: COLORS[world.color].main });
      updateHud();
    }
    if (ev === 'die') burst(p.x, p.y - 36, COLORS[world.color].main, 16, 300);
    if (ev === 'respawn') { game.prev = { x: p.x, y: p.y }; resetScarf(); }
    if (ev === 'firefly') { burst(p.x, p.y - 40, COLORS.lamp, 16, 260); updateHud(); }
    if (ev === 'lamp') burst(p.x, p.y - 128, COLORS.lamp, 14, 240);
    if (ev === 'win') { burst(level.goal.x, level.goal.y - 222, COLORS.lamp, 34, 460); setTimeout(showResult, 1700); }
  }
  world.events.length = 0;
  if (level.floors && currentFloor() !== game.floor) { game.floor = currentFloor(); updateHud(); }
}

function resetScarf() {
  const p = game.world.player;
  game.scarf = [1, 2, 3, 4].map((i) => ({ x: p.x - game.look * i * 9, y: p.y - 45 + i * 4 }));
}

function animate(dt) {
  const p = game.world.player;
  game.time += dt;
  if (p.grounded) game.run += Math.abs(p.vx) * dt * 0.042;
  game.squash *= Math.exp(-dt * 13);
  if (!level.flashlight) game.look = p.facing;
  else if (Math.abs(Math.cos(game.world.aim)) > 0.15) game.look = Math.sign(Math.cos(game.world.aim));
  const goal = game.world.won ? 1 : level.flashlight ? 0 : 0.15 + 0.6 * (game.world.lit.size / level.lamps.length);
  game.dawn += (goal - game.dawn) * (1 - Math.exp(-dt * 1.5));

  // 围巾：每一节追着前一节，保持固定间距
  let ax = p.x - game.look * 8;
  let ay = p.y - 46;
  for (const s of game.scarf) {
    s.x += (-game.look * 26 + (calm.matches ? 0 : Math.sin(game.time * 7 + ax * 0.05) * 14)) * dt;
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
const findBareSpots = () => [
  ...level.thorns, ...level.walls,
  ...[...level.signs, ...level.lamps].map((o) => ({ x: o.x, w: 0 })),
];
let bareSpots = findBareSpots();

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  dark.canvas.width = canvas.width;
  dark.canvas.height = canvas.height;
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
  // 拿手电筒时镜头往光照的方向多看一点
  const ahead = level.flashlight ? Math.cos(game.world.aim) * 170 : p.facing * 90;
  const tx = game.playing || game.world.won
    ? clamp(p.x + ahead - view.w / 2, 0, level.width - view.w)
    : wide ? p.x - view.w * 0.68 : p.x - view.w / 2;
  const lift = level.flashlight ? Math.sin(game.world.aim) * 110 : 0;
  const ty = clamp(p.y + lift - view.h * 0.6, -200, level.height - view.h);
  view.x += (tx - view.x) * k;
  view.y += (ty - view.y) * k;
}

const visible = (r) => r.x < game.view.x + game.view.w + 60 && r.x + r.w > game.view.x - 60;
const near = (o, m = 330) => o.x > game.view.x - m && o.x < game.view.x + game.view.w + m;

function drawForestScene() {
  const { world, view, time } = game;
  drawBackdrop(g, view, game.dawn, level.height);

  // 标题画面左侧超出地图，用地面补上
  if (view.x < 0) drawGround(g, { x: -2400, y: 1200, w: 2402, h: 400 }, false);
  if (near(level.goal, 500)) drawGoal(g, level.goal.x, level.goal.y, world.won, time);
  level.thorns.filter(visible).forEach((t) => drawThorns(g, t));
  for (const r of level.grounds.filter(visible)) {
    drawPlants(g, r, bareSpots);
    drawGround(g, r, r.y + r.h < level.height);
  }
  level.signs.filter((s) => near(s)).forEach((s) => drawSign(g, s, game.touch, FONT));
  level.lamps.forEach((l, i) => { if (near(l)) drawLamp(g, l.x, l.y, world.lit.has(i), time); });
  level.platforms.filter(visible).forEach((q) => drawPlatform(g, q, q.color === world.color));
  level.walls.filter(visible).forEach((w) => drawColorBlock(g, w.x, w.y, w.w, w.h, w.color, w.color === world.color, 14));
  level.fireflies.forEach((f, i) => { if (!world.found.has(i) && near(f)) drawFirefly(g, f.x, f.y, time); });
}

function drawIndoorScene(x, y) {
  const { world, view, time } = game;
  const grounds = level.grounds.filter(visible);
  const lampOn = (i) => world.lit.has(i) || world.won;

  // 开着灯的样子
  drawInterior(g, view, level);
  grounds.forEach((r) => drawWoodBlock(g, r));
  level.platforms.filter(visible).forEach((q) => drawPlatform(g, q));

  // 盖上黑暗，再用光挖开
  const o = torchOrigin({ x, y });
  const on = !world.player.dead;
  const wide = on ? beamShapes(level, o, world.aim, LIGHT.halfAngle) : [];
  const core = on ? beamShapes(level, o, world.aim, LIGHT.halfAngle * 0.72) : [];
  const circles = level.lamps.filter((l, i) => lampOn(i) && near(l)).map((l) => ({ x: l.x, y: l.y - 110, r: 170 }));
  if (on) circles.push({ x: o.x, y: o.y, r: 88 });
  drawDarkness(dark, view, game.scale, { wide, core, circles, strength: 1 - game.dawn });
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(dark.canvas, 0, 0);
  g.setTransform(game.scale, 0, 0, game.scale, -view.x * game.scale, -view.y * game.scale);
  g.fillStyle = `rgba(255,232,140,${0.13 * (1 - game.dawn)})`;
  fillShapes(g, wide);

  // 黑暗里也要看得见的东西
  g.globalAlpha = 0.75 * (1 - game.dawn);
  grounds.forEach((r) => drawFloorEdge(g, r));
  level.platforms.filter(visible).forEach((q) => drawFloorEdge(g, q));
  g.globalAlpha = 1;
  if (near(level.goal, 500)) drawChandelier(g, level.goal.x, level.goal.y, world.won, 60);
  level.mirrors.forEach((m) => { if (near({ x: m.x1 })) drawMirror(g, m, time); });
  level.thorns.filter(visible).forEach((t) => drawGlass(g, t));
  level.signs.filter((s) => near(s)).forEach((s) => drawSign(g, s, game.touch, FONT));
  level.lamps.forEach((l, i) => { if (near(l)) drawFloorLamp(g, l.x, l.y, lampOn(i)); });
  level.tiles.forEach((q, i) => { if (visible(q)) drawRoadTile(g, q, world.glow[i], time); });
  level.fireflies.forEach((f, i) => { if (!world.found.has(i) && near(f)) drawFirefly(g, f.x, f.y, time); });
}

function drawTowerScene(alpha) {
  const { world, view, time } = game;
  const inView = (r, h = 60) => r.y < view.y + view.h + 60 && r.y + h > view.y - 60;
  const seen = (o) => inView({ y: o.y - 460 }, 520);   // 有高度的东西，(x, y) 是它的底部
  const solid = (o) => !o.color || o.color === world.color;

  drawTowerSky(g, view, level, time);
  if (inView({ y: level.floors.at(-1) }, 100)) drawBattlements(g, level);
  drawTowerInside(g, view, level);
  if (seen(level.start)) drawTowerDoor(g, level.start.x, level.start.y);
  if (seen(level.goal)) drawBeacon(g, level.goal.x, level.goal.y, world.won, time);
  level.thorns.filter((t) => inView(t)).forEach((t) => drawThorns(g, t));
  // 塔底外面的地面
  if (view.x < 0) drawGround(g, { x: view.x - 60, y: level.start.y, w: view.w + 120, h: 400 }, false);
  level.grounds.filter((r) => inView(r, r.h)).forEach((r) => drawStone(g, r));
  level.movers.forEach((m) => { if (inView({ y: Math.min(m.y, m.y + m.dy) }, Math.abs(m.dy) + 40)) drawTrack(g, m); });
  level.signs.filter(seen).forEach((s) => drawSign(g, s, game.touch, FONT));
  level.lamps.forEach((l, i) => { if (seen(l)) drawLamp(g, l.x, l.y, world.lit.has(i), time); });
  level.platforms.filter((q) => inView(q)).forEach((q) => (q.color ? drawPlatform(g, q, solid(q)) : drawShelf(g, q)));
  level.crumblers.forEach((c, i) => { if (inView(c, 400)) drawCrumbler(g, c, world.crumble[i], solid(c), time); });
  level.movers.forEach((m, i) => {
    const s = world.movers[i];
    if (inView(s)) drawMover(g, m, s.px + (s.x - s.px) * alpha, s.py + (s.y - s.py) * alpha, solid(m));
  });
  level.walls.filter((w) => inView(w, w.h)).forEach((w) => drawColorBlock(g, w.x, w.y, w.w, w.h, w.color, solid(w), 14));
  level.fireflies.forEach((f, i) => { if (!world.found.has(i) && inView(f)) drawFirefly(g, f.x, f.y, time); });
}

function render(alpha) {
  const { world, view, time } = game;
  const p = world.player;
  g.setTransform(game.scale, 0, 0, game.scale, -view.x * game.scale, -view.y * game.scale);
  // 小狐狸在两步物理之间的平滑位置
  const x = game.prev.x + (p.x - game.prev.x) * alpha;
  const y = game.prev.y + (p.y - game.prev.y) * alpha;
  if (level.flashlight) drawIndoorScene(x, y);
  else if (level.tower) drawTowerScene(alpha);
  else drawForestScene();

  for (const r of game.rings) {
    g.strokeStyle = r.color;
    g.globalAlpha = r.life * 0.7;
    g.lineWidth = 12 * r.life;
    g.beginPath(); g.arc(r.x, r.y, 40 + 230 * (1 - r.life), 0, Math.PI * 2); g.stroke();
  }
  g.globalAlpha = 1;

  if (!p.dead) {
    drawFox(g, x, y, {
      facing: game.look, aim: level.flashlight ? world.aim : undefined, vx: p.vx, vy: p.vy, grounded: p.grounded, color: world.color,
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
  render(game.playing ? left / TUNING.step : 1);
  requestAnimationFrame(frame);
}

addEventListener('resize', resize);
resetScarf();
game.dawn = 0.15;
showControls();
resize();
requestAnimationFrame(frame);
