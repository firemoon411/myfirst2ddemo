// 手电筒的光：哪些“光路”砖被照到、光束画成什么形状。不涉及绘制，方便单独测试。

const LIGHT = {
  range: 700,
  halfAngle: 0.26,
  afterglow: 1.6,     // 光移开后，砖还能站多久（秒）
  spillRange: 135,    // 手边的散光：近处照得更宽，低头看路不用太精确
  spillAngle: 1.05,
};

function torchOrigin(p) { return { x: p.x, y: p.y - 40 }; }

function angleGap(a, b) {
  return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
}

// 从 (ox, oy) 沿单位方向 (dx, dy) 射出，返回最近的阻挡 { t, mirror }。
// 只有实心地面和墙挡光；木板、光路砖都透光。
function castRay(level, ox, oy, dx, dy, max, skipMirror) {
  let t = max;
  let mirror = null;
  for (const r of level.grounds) {
    let near = 0;
    let far = t;
    if (dx) {
      const a = (r.x - ox) / dx;
      const b = (r.x + r.w - ox) / dx;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    } else if (ox <= r.x || ox >= r.x + r.w) continue;
    if (dy) {
      const a = (r.y - oy) / dy;
      const b = (r.y + r.h - oy) / dy;
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    } else if (oy <= r.y || oy >= r.y + r.h) continue;
    if (near < far) t = near;
  }
  for (const m of level.mirrors) {
    if (m === skipMirror) continue;
    const ex = m.x2 - m.x1;
    const ey = m.y2 - m.y1;
    const det = dx * ey - dy * ex;
    if (Math.abs(det) < 1e-9) continue;
    const d = ((m.x1 - ox) * ey - (m.y1 - oy) * ex) / det;
    const u = ((m.x1 - ox) * dy - (m.y1 - oy) * dx) / det;
    if (d > 0 && d < t && u >= 0 && u <= 1) { t = d; mirror = m; }
  }
  return { t, mirror };
}

// 点 (x, y) 关于镜面所在直线的对称点
function reflectPoint(m, x, y) {
  const ex = m.x2 - m.x1;
  const ey = m.y2 - m.y1;
  const k = ((x - m.x1) * ex + (y - m.y1) * ey) / (ex * ex + ey * ey);
  return { x: 2 * (m.x1 + ex * k) - x, y: 2 * (m.y1 + ey * k) - y };
}

function isLit(level, o, aim, x, y) {
  const dx = x - o.x;
  const dy = y - o.y;
  const d = Math.hypot(dx, dy);
  const gap = angleGap(Math.atan2(dy, dx), aim);
  const inBeam = d < LIGHT.range && gap < LIGHT.halfAngle;
  const inSpill = d < LIGHT.spillRange && gap < LIGHT.spillAngle;
  if ((inBeam || inSpill) && castRay(level, o.x, o.y, dx / d, dy / d, d).t >= d - 0.5) return true;

  // 经镜子反射一次：把目标翻到镜子背面，看直线能不能连上
  for (const m of level.mirrors) {
    const v = reflectPoint(m, x, y);
    const vx = v.x - o.x;
    const vy = v.y - o.y;
    const vd = Math.hypot(vx, vy);
    if (vd >= LIGHT.range || angleGap(Math.atan2(vy, vx), aim) >= LIGHT.halfAngle) continue;
    const hit = castRay(level, o.x, o.y, vx / vd, vy / vd, vd);
    if (hit.mirror !== m) continue;
    const mx = o.x + (vx / vd) * hit.t;
    const my = o.y + (vy / vd) * hit.t;
    const rest = vd - hit.t;
    if (castRay(level, mx, my, (x - mx) / rest, (y - my) / rest, rest, m).t >= rest - 0.5) return true;
  }
  return false;
}

// 每一步更新所有砖的余辉；脚下踩着的砖不会熄灭
function updateLight(world, dt) {
  const { level, player: p, glow } = world;
  const o = torchOrigin(p);
  let fresh = false;
  level.tiles.forEach((q, i) => {
    if (Math.abs(q.x - p.x) < LIGHT.range && isLit(level, o, world.aim, q.x + q.w / 2, q.y - 6)) {
      if (glow[i] <= 0) fresh = true;
      glow[i] = LIGHT.afterglow;
      return;
    }
    const standing = p.grounded && p.y === q.y && p.x + HALF_W > q.x && p.x - HALF_W < q.x + q.w;
    if (glow[i] > 0 && !standing) glow[i] = Math.max(0, glow[i] - dt);
  });
  if (fresh) world.events.push('road');
}

// 光束形状：一组多边形，第一个是直射，其余是镜子反射出去的部分
function beamShapes(level, o, aim, half) {
  const RAYS = 90;
  const PAST = 26;   // 光稍微照进墙面一点，才看得见墙和地板
  const direct = [[o.x, o.y]];
  const bounced = [];
  let strip = null;
  for (let i = 0; i <= RAYS; i++) {
    const a = aim - half + (2 * half * i) / RAYS;
    const dx = Math.cos(a);
    const dy = Math.sin(a);
    const hit = castRay(level, o.x, o.y, dx, dy, LIGHT.range);
    const reach = hit.mirror ? hit.t : Math.min(LIGHT.range, hit.t + PAST);
    direct.push([o.x + dx * reach, o.y + dy * reach]);
    if (!hit.mirror) { strip = null; continue; }
    const mx = o.x + dx * hit.t;
    const my = o.y + dy * hit.t;
    const v = reflectPoint(hit.mirror, o.x, o.y);
    const rx = (mx - v.x) / hit.t;
    const ry = (my - v.y) / hit.t;
    const rest = LIGHT.range - hit.t;
    const end = Math.min(rest, castRay(level, mx, my, rx, ry, rest, hit.mirror).t + PAST);
    if (!strip || strip.mirror !== hit.mirror) { strip = { mirror: hit.mirror, near: [], far: [] }; bounced.push(strip); }
    strip.near.push([mx, my]);
    strip.far.push([mx + rx * end, my + ry * end]);
  }
  return [direct, ...bounced.filter((s) => s.near.length > 1).map((s) => s.near.concat(s.far.reverse()))];
}
