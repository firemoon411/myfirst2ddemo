// 用搜索算法自动试玩第 1 关，确认主路线能通关、3 只萤火虫都拿得到。
// 运行：node tests/check-level1.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const api = vm.runInThisContext(`(() => {${read('physics.js')}\n${read('level1.js')}
return { LEVEL_1, createWorld, stepWorld }; })()`);
const { LEVEL_1, createWorld, stepWorld } = api;

const HOLD = 8; // 每个动作保持的步数（约 0.07 秒，接近人的反应粒度）

function clone(w) {
  return {
    ...w, player: { ...w.player }, ghosts: new Set(w.ghosts), lit: new Set(w.lit),
    found: new Set(w.found), checkpoint: { ...w.checkpoint }, events: [],
  };
}
function key(w, held) {
  const p = w.player;
  return [p.x / 14 | 0, p.y / 14 | 0, Math.round(p.vx / 215), Math.round(p.vy / 200),
    p.grounded, held, w.color, w.ghosts.size].join();
}

// 朝目标点做启发式搜索，直到 done(world)。返回最终状态和输入记录。
// 找到的是一条可行路线，不保证约。
function solve(from, target, done, { canSwitch = true, limit = 400000 } = {}) {
  const stepDist = 430 * HOLD / 120;
  const seen = new Set();
  const buckets = [[{ w: clone(from), held: false, cost: 0, prev: null, act: null }]];
  for (let b = 0; b < buckets.length; b++) {
    while (buckets[b] && buckets[b].length) {
      const node = buckets[b].pop();
      for (const dir of [1, -1, 0]) for (const jump of [false, true]) for (const sw of canSwitch ? [false, true] : [false]) {
        const w = clone(node.w);
        const act = { dir, jump, sw };
        for (let i = 0; i < HOLD && !w.player.dead; i++) {
          stepWorld(w, { dir, jump, jumpPressed: i === 0 && jump && !node.held, switchPressed: i === 0 && sw });
        }
        if (w.player.dead) continue;
        const n = { w, held: jump, cost: node.cost + (sw ? 5 : 1), prev: node, act };
        if (done(w)) {
          const acts = [];
          for (let c = n; c.act; c = c.prev) acts.unshift(c.act);
          return { world: w, acts };
        }
        const k = key(w, jump);
        if (seen.has(k)) continue;
        seen.add(k);
        if (seen.size > limit) throw new Error('搜索超出上限，结论不可靠');
        const h = Math.hypot(w.player.x - target.x, w.player.y - target.y) / stepDist;
        const at = Math.max(b, Math.round(n.cost + 2 * h));
        (buckets[at] ||= []).push(n);
      }
    }
  }
  return null;
}

let failed = false;
const report = (ok, text) => { console.log(`${ok ? '通过' : '失败'}  ${text}`); if (!ok) failed = true; };
const route = [];

function atLamp(i) {
  const w = createWorld(LEVEL_1);
  if (i >= 0) {
    for (let k = 0; k <= i; k++) w.lit.add(k);
    w.checkpoint = { ...LEVEL_1.lamps[i] };
    Object.assign(w.player, LEVEL_1.lamps[i]);
  }
  return w;
}

for (let i = 0; i <= LEVEL_1.lamps.length; i++) {
  const last = i === LEVEL_1.lamps.length;
  const r = solve(atLamp(i - 1), last ? LEVEL_1.goal : LEVEL_1.lamps[i], last ? (w) => w.won : (w) => w.lit.has(i));
  const name = `${i ? `存档灯 ${i}` : '起点'} → ${last ? '终点' : `存档灯 ${i + 1}`}`;
  report(r, name + (r ? `，约 ${(r.acts.length * HOLD / 120).toFixed(1)} 秒，换色 ${r.acts.filter((a) => a.sw).length} 次` : ''));
  if (r) route.push({ from: i - 1, acts: r.acts });
}
// 每只萤火虫都要能拿到，并且拿到后还能走到下一盏灯
[[1, 0, 2], [3, 1, 4], [3, 2, 4]].forEach(([lamp, fly, nextLamp]) => {
  const a = solve(atLamp(lamp), LEVEL_1.fireflies[fly], (w) => w.found.has(fly));
  const b = a && solve(a.world, LEVEL_1.lamps[nextLamp], (w) => w.lit.has(nextLamp));
  report(a && b, `萤火虫 ${fly + 1} 能拿到且能回到主路`);
  if (a) route.push({ from: lamp, fly, acts: a.acts });
});
report(!solve(atLamp(0), LEVEL_1.lamps[1], (w) => w.lit.has(1), { canSwitch: false }), '不换色就过不了教学高台');

if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify({ hold: HOLD, route }));
process.exit(failed ? 1 : 0);
