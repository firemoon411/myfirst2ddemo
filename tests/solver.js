// 关卡检查共用的自动试玩搜索，直接运行游戏本身的规则代码。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '../src', f), 'utf8');
const rules = vm.runInThisContext(`(() => {${['physics.js', 'light.js', 'level1.js', 'level2.js', 'level3.js'].map(read).join('\n')}
return { LEVEL_1, LEVEL_2, LEVEL_3, LIGHT, TUNING, createWorld, stepWorld, torchOrigin, reflectPoint, isLit }; })()`);
const { stepWorld } = rules;

const HOLD = 8; // 每个动作保持的步数（约 0.07 秒，接近人的反应粒度）

function clone(w) {
  return {
    ...w, player: { ...w.player }, ghosts: new Set(w.ghosts), lit: new Set(w.lit),
    found: new Set(w.found), glow: w.glow.slice(), crumble: w.crumble.slice(), checkpoint: { ...w.checkpoint }, events: [],
  };
}
function key(w, held) {
  const p = w.player;
  return [p.x / 14 | 0, p.y / 14 | 0, Math.round(p.vx / 215), Math.round(p.vy / 200),
    p.grounded, held, w.color, w.ghosts.size,
    w.glow.map((t) => Math.ceil(t / 0.8)).join(''),
    // 只看附近的机关，不然状态太多搜不完
    w.movers.map((m) => (Math.abs(m.y - p.y) < 260 ? [m.x / 40 | 0, m.y / 40 | 0, m.x + m.y > m.px + m.py] : '')).join(),
    w.crumble.map((t) => Math.ceil(t / 0.4)).join('')].join();
}

// 朝目标点做启发式搜索，直到 done(world)。返回最终状态和输入记录。
// 找到的是一条可行路线，不保证最快。aims(world) 给出值得尝试的手电筒方向。
// 超出 limit 时默认报错；giveUp 为真则返回 null，由调用者换个时机再试。
function solve(from, target, done, { canSwitch = true, aims = () => [0], limit = 400000, giveUp = false } = {}) {
  const stepDist = 430 * HOLD / 120;
  const seen = new Set();
  const buckets = [[{ w: clone(from), held: false, cost: 0, prev: null, act: null }]];
  for (let b = 0; b < buckets.length; b++) {
    while (buckets[b] && buckets[b].length) {
      const node = buckets[b].pop();
      const angles = aims(node.w);
      for (const dir of [1, -1, 0]) for (const jump of [false, true]) for (const sw of canSwitch ? [false, true] : [false]) for (const aim of angles) {
        const w = clone(node.w);
        const act = { dir, jump, sw, aim };
        for (let i = 0; i < HOLD && !w.player.dead; i++) {
          stepWorld(w, { dir, jump, aim, jumpPressed: i === 0 && jump && !node.held, switchPressed: i === 0 && sw });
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
        if (seen.size > limit && giveUp) return null;
        if (seen.size > limit) throw new Error('搜索超出上限，结论不可靠');
        const h = Math.hypot(w.player.x - target.x, w.player.y - target.y) / stepDist;
        const at = Math.max(b, Math.round(n.cost + 2 * h));
        (buckets[at] ||= []).push(n);
      }
    }
  }
  return null;
}

module.exports = { ...rules, solve, clone, HOLD };
