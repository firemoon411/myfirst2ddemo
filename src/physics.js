// 游戏规则与物理，不涉及任何绘制，方便单独测试。
// 坐标单位为“世界像素”，y 轴向下；玩家的 (x, y) 是脚底中心。

const BLUE = 'blue';
const ORANGE = 'orange';

// 想调手感，改这里就行。
const TUNING = {
  step: 1 / 120,
  runSpeed: 430,
  groundAccel: 4200,
  groundBrake: 5200,
  airAccel: 2900,
  jumpSpeed: 1000,
  gravityUp: 2600,
  gravityDown: 3300,
  maxFall: 1150,
  jumpCut: 0.45,     // 提前松开跳跃键时，保留多少上升速度
  coyoteTime: 0.1,   // 离开平台后仍可起跳的时间
  jumpBuffer: 0.13,  // 落地前提前按跳跃也算数的时间
  respawnDelay: 0.55,
  crumbleDelay: 1.0,  // 会塌的砖踩上后还能站多久
  crumbleGone: 2.2,   // 塌掉后过多久长回来
};
const HALF_W = 20;
const BODY_H = 64;

// 移动平台在 clock 时刻的位置；两头慢、中间快
function moverAt(m, clock) {
  const k = (1 - Math.cos((clock / m.period) * Math.PI * 2)) / 2;
  return { x: m.x + m.dx * k, y: m.y + m.dy * k };
}

function createWorld(level) {
  return {
    level,
    color: level.flashlight ? 'torch' : BLUE,
    player: {
      x: level.start.x, y: level.start.y, vx: 0, vy: 0, facing: 1,
      grounded: true, coyote: 0, buffer: 0, jumping: false, dead: 0,
      ride: -1,   // 正踩着第几个移动平台，-1 为没有
    },
    aim: 0,                                      // 手电筒方向（弧度，0 朝右，负数朝上）
    glow: (level.tiles || []).map(() => 0),      // 每块光路砖还能站多少秒
    clock: 0,                                    // 机关用的时钟，重来时也不停
    movers: (level.movers || []).map((m) => ({ ...moverAt(m, 0), px: m.x, py: m.y })),   // px, py 为上一步的位置
    crumble: (level.crumblers || []).map(() => 0),   // 每块会塌的砖踩上后过了多少秒，0 为完好
    ghosts: new Set(),   // 换色时正好与玩家重叠的墙，等玩家离开后才变实
    lit: new Set(),
    found: new Set(),
    checkpoint: { ...level.start },
    time: 0,
    falls: 0,
    won: false,
    events: [],
  };
}

function overlaps(p, r) {
  return p.x + HALF_W > r.x && p.x - HALF_W < r.x + r.w && p.y > r.y && p.y - BODY_H < r.y + r.h;
}

function activeWalls(world) {
  return world.level.walls.filter((w) => w.color === world.color && !world.ghosts.has(w));
}

function toggleColor(world) {
  world.color = world.color === BLUE ? ORANGE : BLUE;
  world.ghosts.clear();
  for (const w of world.level.walls) {
    if (w.color === world.color && overlaps(world.player, w)) world.ghosts.add(w);
  }
  world.events.push('switch');
}

function approach(value, target, amount) {
  return value < target ? Math.min(value + amount, target) : Math.max(value - amount, target);
}

function die(world) {
  world.player.dead = TUNING.respawnDelay;
  world.falls += 1;
  world.events.push('die');
}

function respawn(world) {
  Object.assign(world.player, {
    x: world.checkpoint.x, y: world.checkpoint.y, vx: 0, vy: 0,
    grounded: true, coyote: 0, buffer: 0, jumping: false, dead: 0, ride: -1,
  });
  world.ghosts.clear();
  world.glow.fill(0);
  world.crumble.fill(0);
  world.events.push('respawn');
}

// 移动平台前进一步，会塌的砖计时
function updateMachines(world, dt) {
  const { level, crumble } = world;
  world.clock += dt;
  if (level.movers) world.movers = level.movers.map((m, i) => ({ ...moverAt(m, world.clock), px: world.movers[i].x, py: world.movers[i].y }));
  crumble.forEach((t, i) => {
    if (!t) return;
    crumble[i] = t + dt;
    if (t < TUNING.crumbleDelay && crumble[i] >= TUNING.crumbleDelay) world.events.push('crumble');
    if (crumble[i] >= TUNING.crumbleDelay + TUNING.crumbleGone) crumble[i] = 0;
  });
}

// 踩着移动平台时跟着走；被墙挡住就留在原地，让平台自己过去
function carry(world, solids) {
  const p = world.player;
  const m = world.movers[p.ride];
  if (!m) return;
  const { color } = world.level.movers[p.ride];
  if (color && color !== world.color) return;
  p.y = m.y;
  const x = p.x;
  p.x += m.x - m.px;
  if (solids.some((r) => overlaps(p, r))) p.x = x;
}

// 眼下能站的单向平台。was 是它上一步的高度，vy 是它的升降速度
function footholds(world) {
  const { level } = world;
  const still = (r) => ({ r, was: r.y, vy: 0, mover: -1, brick: -1 });
  return [
    ...level.platforms.map(still),
    ...(level.tiles || []).filter((_, i) => world.glow[i] > 0).map(still),
    ...world.movers.map((m, i) => ({
      r: { ...level.movers[i], x: m.x, y: m.y }, was: m.py, vy: (m.y - m.py) / TUNING.step, mover: i, brick: -1,
    })),
    ...(level.crumblers || []).map((r, i) => ({ ...still(r), brick: i })).filter((f) => world.crumble[f.brick] < TUNING.crumbleDelay),
  ].filter(({ r }) => !r.color || r.color === world.color);
}

// input: { dir: -1|0|1, jump: 是否按住, jumpPressed: 本步刚按下, switchPressed: 本步刚按下, aim: 手电筒方向 }
function stepWorld(world, input) {
  const p = world.player;
  const { level } = world;
  const dt = TUNING.step;

  updateMachines(world, dt);
  if (p.dead > 0) {
    p.dead -= dt;
    if (p.dead <= 0) respawn(world);
    return;
  }
  if (!world.won) {
    world.time += dt;
    if (input.switchPressed && !level.flashlight) toggleColor(world);
  }
  if (level.flashlight) {
    world.aim = input.aim;
    updateLight(world, dt);
  }
  const dir = world.won ? 0 : input.dir;

  // 水平移动
  if (dir) p.facing = dir;
  const turning = dir !== 0 && Math.sign(p.vx) === -dir;
  const accel = !p.grounded ? TUNING.airAccel
    : dir === 0 || turning ? TUNING.groundBrake : TUNING.groundAccel;
  p.vx = approach(p.vx, dir * TUNING.runSpeed, accel * dt);

  // 跳跃
  p.coyote = p.grounded ? TUNING.coyoteTime : p.coyote - dt;
  p.buffer = input.jumpPressed && !world.won ? TUNING.jumpBuffer : p.buffer - dt;
  if (p.buffer > 0 && p.coyote > 0) {
    p.vy = -TUNING.jumpSpeed;
    p.buffer = 0;
    p.coyote = 0;
    p.jumping = true;
    world.events.push('jump');
  }
  if (p.jumping && p.vy < 0 && !input.jump) {
    p.vy *= TUNING.jumpCut;
    p.jumping = false;
  }
  if (p.vy >= 0) p.jumping = false;
  p.vy = Math.min(p.vy + (p.vy < 0 ? TUNING.gravityUp : TUNING.gravityDown) * dt, TUNING.maxFall);

  const solids = level.grounds.concat(activeWalls(world));

  carry(world, solids);
  p.x += p.vx * dt;
  for (const r of solids) {
    if (!overlaps(p, r)) continue;
    p.x = p.vx > 0 ? r.x - HALF_W : r.x + r.w + HALF_W;
    p.vx = 0;
  }
  p.x = Math.max(HALF_W, Math.min(level.width - HALF_W, p.x));

  const wasGrounded = p.grounded;
  const oldY = p.y;
  const impact = p.vy;
  p.grounded = false;
  p.ride = -1;
  p.y += p.vy * dt;
  for (const r of solids) {
    if (!overlaps(p, r)) continue;
    if (p.vy >= 0) {
      p.y = r.y;
      p.grounded = true;
    } else {
      p.y = r.y + r.h + BODY_H;
    }
    p.vy = 0;
  }
  // 平台都是单向的：可以从下面跳穿，只有从上方落下才会站住
  const fallSpeed = p.vy;
  for (const { r, was, vy, mover, brick } of footholds(world)) {
    if (fallSpeed < Math.min(vy, 0)) continue;
    if (p.x + HALF_W <= r.x || p.x - HALF_W >= r.x + r.w) continue;
    if (oldY > Math.max(r.y, was) || p.y < r.y) continue;
    p.y = r.y;
    p.vy = 0;
    p.grounded = true;
    p.ride = mover;
    if (brick >= 0 && !world.crumble[brick]) {
      world.crumble[brick] = TUNING.step;
      world.events.push('crack');
    }
  }
  if (p.grounded && !wasGrounded && impact > 260) world.events.push('land');

  for (const w of world.ghosts) if (!overlaps(p, w)) world.ghosts.delete(w);

  // 荆棘判定略小于画面，擦边不算
  const hurt = level.thorns.some((t) => overlaps(p, { x: t.x + 10, y: t.y + 12, w: t.w - 20, h: t.h }));
  if (hurt || p.y > level.height + 60) {
    die(world);
    return;
  }

  level.lamps.forEach((lamp, i) => {
    if (world.lit.has(i) || Math.abs(p.x - lamp.x) > 45 || Math.abs(p.y - lamp.y) > 90) return;
    world.lit.add(i);
    world.checkpoint = { x: lamp.x, y: lamp.y };
    world.events.push('lamp');
  });
  level.fireflies.forEach((f, i) => {
    if (world.found.has(i) || Math.hypot(p.x - f.x, p.y - BODY_H / 2 - f.y) > 52) return;
    world.found.add(i);
    world.events.push('firefly');
  });
  if (!world.won && p.grounded && Math.abs(p.x - level.goal.x) < 50 && Math.abs(p.y - level.goal.y) < 90) {
    world.won = true;
    world.events.push('win');
  }
}
