// 用搜索算法自动试玩第 3 关：每层都能爬上去、3 只萤火虫都拿得到、机关规则没有漏洞。
// 运行：node tests/check-level3.js
const fs = require('fs');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const { LEVEL_3, TUNING, createWorld, stepWorld, solve, clone, HOLD } = require('./solver');

const { lamps, fireflies, goal, floors } = LEVEL_3;
let failed = false;
const report = (ok, text) => { console.log(`${ok ? '通过' : '失败'}  ${text}`); if (!ok) failed = true; };

function atLamp(i) {
  const w = createWorld(LEVEL_3);
  if (i >= 0) {
    for (let k = 0; k <= i; k++) w.lit.add(k);
    w.checkpoint = { ...lamps[i] };
    Object.assign(w.player, lamps[i]);
  }
  return w;
}

const flat = { dir: 0, jump: false, jumpPressed: false, switchPressed: false, aim: 0 };

// 像人一样先站着等一会儿再起跳：依次试不同的等待时间，每次只做小范围搜索
const IDLE = { dir: 0, jump: false, sw: false, aim: 0 };
function waitAndSolve(from, to, reached) {
  const w = clone(from);
  const waited = [];
  for (let n = 0; n < 160 && !w.player.dead; n++) {
    if (n % 5 === 0) {
      const r = solve(w, to, reached, { limit: 4000, giveUp: true });
      if (r) return { world: r.world, acts: waited.concat(r.acts) };
    }
    for (let i = 0; i < HOLD; i++) stepWorld(w, flat);
    waited.push(IDLE);
  }
  return null;
}

// 分段搜索：依次站上 stops 里的每个落脚点，最后到达目标。m/c/p 加序号指 movers/crumblers/platforms/grounds
const LISTS = { m: 'movers', c: 'crumblers', p: 'platforms', g: 'grounds' };
let problem = '';
function travel(from, stops, target, done) {
  let world = from;
  const acts = [];
  const legs = stops.map((s) => {
    const i = +s.slice(1);
    const r = LEVEL_3[LISTS[s[0]]][i];
    const middle = { x: r.x + (r.w + (r.dx || 0)) / 2, y: r.y + (r.dy || 0) / 2 };
    return [middle, (w) => w.player.grounded && (s[0] === 'm' ? w.player.ride === i
      : w.player.y === r.y && w.player.x > r.x && w.player.x < r.x + r.w), s];
  });
  for (const [to, reached, name] of [...legs, [target, done, '目标']]) {
    const r = waitAndSolve(world, to, reached);
    if (!r) { problem = `，卡在 ${name}`; return null; }
    world = r.world;
    acts.push(...r.acts);
  }
  return { world, acts };
}

const run = (w, seconds) => { for (let t = 0; t < seconds; t += TUNING.step) stepWorld(w, flat); };

function ruleChecks() {
  // 规则：站着不动会被移动平台带走，横移和升降都不会掉下去
  LEVEL_3.movers.forEach((m, i) => {
    const w = createWorld({ ...LEVEL_3, walls: [], thorns: [] });
    w.color = m.color || w.color;
    Object.assign(w.player, { x: m.x + m.w / 2, y: m.y });
    let held = true;
    for (let t = 0; t < m.period * 1.2; t += TUNING.step) { stepWorld(w, flat); held &&= w.player.ride === i; }
    report(held && Math.abs(w.player.x - w.movers[i].x - m.w / 2) < 1, `移动平台 ${i + 1} 稳稳载人走完一圈`);
  });
  {
    const w = createWorld(LEVEL_3);
    const c = LEVEL_3.crumblers[0];
    Object.assign(w.player, { x: c.x + 70, y: c.y });
    run(w, TUNING.crumbleDelay - 0.1);
    const before = w.player.y === c.y;
    run(w, 0.8);
    const fell = w.player.y === floors[1];
    run(w, TUNING.crumbleGone);
    report(before && fell && w.crumble[0] === 0, '裂砖踩上会塌，之后会长回来');
  }
  {
    const w = createWorld(LEVEL_3);
    Object.assign(w.player, { x: goal.x, y: floors[0] });
    run(w, 0.1);
    report(!w.won, '在塔底走到终点正下方不算通关');
  }
}

const jobs = [];
[
  ['m0', 'p4', 'm1', 'p5', 'm2'],
  ['c0', 'c1', 'c2', 'c3', 'g10', 'c5', 'c6'],
  ['m3', 'p7', 'm4', 'm5', 'p8', 'p9'],
  ['c7', 'm6', 'p10', 'c8', 'c9', 'p11', 'm7'],
  ['m8', 'm9'],
].forEach((stops, i) => jobs.push(() => {
  const last = i === lamps.length;
  const r = travel(atLamp(i - 1), stops, last ? goal : lamps[i], last ? (w) => w.won : (w) => w.lit.has(i));
  return {
    ok: !!r,
    text: `第 ${i + 1} 层${last ? '（塔顶）→ 终点' : ` → 存档灯 ${i + 1}`}${r ? `，约 ${(r.acts.length * HOLD / 120).toFixed(1)} 秒` : problem}`,
    route: r && { from: i - 1, acts: r.acts },
  };
}));

// [出发的灯, 去的路, 回主路]
[
  [-1, ['m0', 'p4', 'm1', 'p6'], ['p4', 'm1', 'p5']],
  [0, ['c0', 'c1', 'c2', 'c3', 'c4'], ['c5', 'c6']],
  [2, ['c7', 'm6', 'p10', 'c8', 'c9', 'p11', 'm7', 'c10', 'c11'], ['p10', 'c8']],
].forEach(([lamp, there, back], fly) => jobs.push(() => {
  const a = travel(atLamp(lamp), there, fireflies[fly], (w) => w.found.has(fly));
  const stop = back.pop();
  const [list, k] = [LEVEL_3[LISTS[stop[0]]], +stop.slice(1)];
  const b = a && travel(a.world, back, { x: list[k].x + 70, y: list[k].y }, (w) => w.player.grounded && w.player.y === list[k].y);
  return {
    ok: !!b,
    text: `萤火虫 ${fly + 1} 能拿到且能回到主路${b ? '' : problem}`,
    route: b && { from: lamp, fly, acts: a.acts.concat(b.acts) },
  };
}));

// 每段路线放到单独的线程里搜索，几段同时跑
async function main() {
  ruleChecks();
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
