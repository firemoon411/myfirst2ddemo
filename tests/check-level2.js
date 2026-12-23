// 用搜索算法自动试玩第 2 关：主路线能通关、3 只萤火虫都拿得到、手电筒和镜子确实有用。
// 运行：node tests/check-level2.js
const fs = require('fs');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { LEVEL_2, LIGHT, createWorld, solve, torchOrigin, reflectPoint, isLit, HOLD } = require('./solver');

// 值得瞄准的方向：附近每段光路的两端和中间，直接照或经镜子照
const spots = LEVEL_2.roads.flatMap((r) => [...new Set([1, Math.ceil(r.n / 2), r.n])].map((i) => ({ x: r.x + i * 50 - 25, y: r.y - 6 })));
function aims(w) {
  const o = torchOrigin(w.player);
  const list = [w.aim];
  for (const s of spots) {
    if (Math.abs(s.x - o.x) > LIGHT.range) continue;
    for (const t of [s, ...LEVEL_2.mirrors.map((m) => reflectPoint(m, s.x, s.y))]) {
      const a = Math.atan2(t.y - o.y, t.x - o.x);
      if (isLit(LEVEL_2, o, a, s.x, s.y) && !list.some((b) => Math.abs(a - b) < 0.15)) list.push(a);
    }
  }
  return list;
}

let failed = false;
const report = (ok, text) => { console.log(`${ok ? '通过' : '失败'}  ${text}`); if (!ok) failed = true; };
const options = { canSwitch: false, aims, limit: 60000 };

function atLamp(i) {
  const w = createWorld(LEVEL_2);
  if (i >= 0) {
    for (let k = 0; k <= i; k++) w.lit.add(k);
    w.checkpoint = { ...LEVEL_2.lamps[i] };
    Object.assign(w.player, LEVEL_2.lamps[i]);
  }
  return w;
}

// 分段搜索：依次踏上 stops 里的每段光路（roads 的序号），最后到达目标
function travel(from, stops, target, done) {
  let world = from;
  const acts = [];
  const legs = stops.map((k) => {
    const r = LEVEL_2.roads[k];
    const end = r.x + r.n * 50;
    return [{ x: (r.x + end) / 2, y: r.y }, (w) => w.player.grounded && w.player.y === r.y && w.player.x > r.x && w.player.x < end];
  });
  for (const [goal, reached] of [...legs, [target, done]]) {
    const r = solve(world, goal, reached, options);
    if (!r) return null;
    world = r.world;
    acts.push(...r.acts);
  }
  return { world, acts };
}

const { lamps, fireflies, goal } = LEVEL_2;
const jobs = [];
[[0], [1, 2, 3], [5, 6, 7], [10], [11, 14]].forEach((stops, i) => jobs.push(() => {
  const last = i === lamps.length;
  const r = travel(atLamp(i - 1), stops, last ? goal : lamps[i], last ? (w) => w.won : (w) => w.lit.has(i));
  const name = `${i ? `存档灯 ${i}` : '起点'} → ${last ? '终点' : `存档灯 ${i + 1}`}`;
  return {
    ok: !!r,
    text: name + (r ? `，约 ${(r.acts.length * HOLD / 120).toFixed(1)} 秒` : ''),
    route: r && { from: i - 1, acts: r.acts },
  };
}));
// [出发的灯, 去的光路, 回来的光路]；第 3 只之后直接走到终点
[[0, [1, 2, 3, 4], [1, 2, 3]], [1, [5, 6, 8, 9], [8, 6, 7]], [3, [12], [13, 11, 14]]].forEach(([lamp, there, back], fly) => jobs.push(() => {
  const a = travel(atLamp(lamp), there, fireflies[fly], (w) => w.found.has(fly));
  const next = lamps[lamp + 1];
  const b = a && travel(a.world, back, next || goal, next ? (w) => w.lit.has(lamp + 1) : (w) => w.won);
  return {
    ok: !!b,
    text: `萤火虫 ${fly + 1} 能拿到且能回到主路`,
    route: b && { from: lamp, fly, acts: a.acts.concat(b.acts) },
  };
}));

function quickChecks() {
  // 手电筒一直朝正上方照不到路，就应该过不去
  const blind = { canSwitch: false, aims: () => [-Math.PI / 2] };
  report(!solve(atLamp(-1), LEVEL_2.lamps[0], (w) => w.lit.has(0), blind), '不照路就过不了第一座桥');

  // 站在矮墙前：直接照不到墙后的路，照镜子才行
  [[3700, 4130, 900, 4240, 900, 0], [5660, 5770, 700, 5880, 640, 1]].forEach(([x1, x2, y, tx, ty, k], i) => {
    const lit = (level) => {
      let n = 0;
      for (let x = x1; x <= x2; x += 10) {
        for (let a = -Math.PI; a < Math.PI; a += 0.05) if (isLit(level, torchOrigin({ x, y }), a, tx + 25, ty - 6)) { n++; break; }
      }
      return n;
    };
    report(lit(LEVEL_2) > 5 && lit({ ...LEVEL_2, mirrors: [] }) === 0, `镜子 ${i + 1}：直接照不到，经镜子才照得到（${lit(LEVEL_2)} 个站位可行）`);
  });
  // 台灯附近不该有光路，否则“灯亮着却没有路”会让人困惑
  report(LEVEL_2.tiles.every((q) => LEVEL_2.lamps.every((l) => Math.hypot(q.x + 25 - l.x, q.y - l.y + 110) > 170)), '光路都不在台灯的光圈里');
}

// 每段路线放到单独的线程里搜索，几段同时跑
async function main() {
  quickChecks();
  const results = [];
  let next = 0;
  const lane = async () => {
    while (next < jobs.length) {
      const i = next++;
      results[i] = await new Promise((resolve) => {
        const w = new Worker(__filename, { workerData: i });
        w.once('message', resolve);
        w.once('error', (e) => resolve({ ok: false, text: `第 ${i + 1} 段：${e.message}` }));
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(4, require('os').cpus().length) }, lane));
  results.forEach((r) => report(r.ok, r.text));
  const route = results.map((r) => r.route).filter(Boolean);
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ hold: HOLD, route }));
  process.exit(failed ? 1 : 0);
}

if (isMainThread) main();
else parentPort.postMessage(jobs[workerData]());
