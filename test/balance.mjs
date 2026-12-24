// node test/balance.mjs: how the world goes over many seeds, for tuning.
import { run, careful } from './play.mjs';
import { cellsOf } from '../public/engine/index.js';
for (const [name, p] of [['careful', careful], ['absent', null]]) {
  const N = 60, Y = 8, t = { first: 0, nights: 0, held: 0, wars: 0, fall: 0, alive: 0, big: 0, dark: 0, log: 0, coin: 0, lost: 0, maxshare: 0, dead: 0 };
  for (let i = 1; i <= N; i++) {
    const one = run(i, 1, p); t.first += one.lastNight?.held ? 1 : 0;
    const s = run(i, Y, p);
    t.held += s.wardens.reduce((n, w) => n + w.nights, 0) + s.warden.nights; t.fall += s.wardens.length;
    t.wars += s.log.filter((e) => /goes to war/.test(e.t)).length; t.log += s.log.length; t.big += s.log.filter((e) => e.big).length;
    t.alive += Object.values(s.realms).filter((r) => r.alive).length; t.dark += cellsOf(s, 'dark').length - 10; t.coin += s.watch.coin; t.lost += s.fallen.length;
    t.maxshare += Math.max(...Object.keys(s.realms).map((r) => cellsOf(s, r).length)) / s.cells.filter((c) => c.kind === 'land').length;
    t.dead += s.log.filter((e) => /is no more/.test(e.t)).length;
  }
  console.log(name, Object.fromEntries(Object.entries(t).map(([k, v]) => [k, +(v / N).toFixed(2)])));
}
const s = run(7, 1, careful);
console.log(s.log.slice(0, 70).map((e) => `${e.d} ${e.t}${e.roll ? ` [${e.roll.total}/${e.roll.target}]` : ''}`).join('\n'));
