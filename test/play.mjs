// Someone who plays the way a person would, looking in every few hours. Used by the tests and by balance.mjs.
import { newWorld } from '../public/engine/world.js';
import { opening, advance, act, nightOutlook, heroRoom, workCost, WORKS, MAX_LEVEL } from '../public/engine/index.js';
import { ravenOptions } from '../public/engine/ravens.js';
import { questBonus } from '../public/engine/quests.js';
import { odds } from '../public/engine/dice.js';

export function fresh(seed) { const s = newWorld(seed, 0); opening(s); return s; }
const tryTo = (s, a) => { try { act(s, a); return true; } catch (e) { if (e.constructor.name !== 'RuleError') throw e; return false; } };
export function careful(s) {
  if (s.dark) return;
  for (const r of [...s.ravens]) { const o = ravenOptions(s, r), i = o.findIndex((x) => !x.blocked); if (i >= 0) tryTo(s, { type: 'answer', id: r.id, option: i }); }
  for (const q of s.quests.filter((x) => !x.party)) {
    if (nightOutlook(s).days < 24) break;
    const home = s.heroes.filter((h) => h.state === 'home').sort((a, b) => b[q.skill] - a[q.skill]).slice(0, 2);
    if (home.length && odds(questBonus(q, home), q.target) >= 0.55) tryTo(s, { type: 'send', id: q.id, heroes: home.map((h) => h.id) });
  }
  if (s.heroes.length < Math.min(4, heroRoom(s)) && s.watch.coin > 40) tryTo(s, { type: 'hire' });
  const k = ['walls', 'beacon', 'hall', 'walls', 'infirmary', 'rookery'].filter((x) => s.watch.build[x] < MAX_LEVEL).sort((a, b) => s.watch.build[a] - s.watch.build[b])[0];
  if (!s.watch.work && k && s.watch.coin >= workCost(s, k) + 10) tryTo(s, { type: 'build', what: k });
  if (nightOutlook(s).days < 40 && s.watch.coin > 20) tryTo(s, { type: 'train' });
}
export function run(seed, years, player, every = 5) {
  const s = fresh(seed);
  for (let d = every; d <= years * 288; d += every) { advance(s, d); player?.(s); }
  return s;
}
export { WORKS };
