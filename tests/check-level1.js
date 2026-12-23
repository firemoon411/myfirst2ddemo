// 用搜索算法自动试玩第 1 关，确认主路线能通关、3 只萤火虫都拿得到。
// 运行：node tests/check-level1.js
const fs = require('fs');
const { LEVEL_1, createWorld, solve, HOLD } = require('./solver');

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
