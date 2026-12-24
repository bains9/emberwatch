import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, run, careful } from './play.mjs';
import { advance, act, cellsOf, nightOutlook, RuleError } from '../public/engine/index.js';
import { ravenOptions, KINDS } from '../public/engine/ravens.js';
import { odds, check } from '../public/engine/dice.js';
import { dateOf, toLongNight, YEAR } from '../public/engine/calendar.js';
import { view, chronicleMd } from '../public/engine/view.js';

function sound(s) { // what must hold in every world, always
  for (const c of s.cells) {
    if (c.kind === 'sea') assert.equal(c.owner, null);
    if (c.kind === 'waste') assert.equal(c.owner, 'dark');
    if (c.kind === 'land') assert.ok(c.owner === 'dark' || c.owner === 'watch' || s.realms[c.owner]?.alive, `${c.name} is held by ${c.owner}`);
    assert.ok(Number.isInteger(c.troops) && c.troops >= 0);
  }
  for (const r of Object.values(s.realms)) if (r.alive) { assert.ok(cellsOf(s, r.id).length); assert.equal(cellsOf(s, r.id).filter((c) => c.cap).length, 1, `${r.name} has one seat`); }
  for (const w of s.wars) assert.ok(s.realms[w.a].alive && s.realms[w.b].alive && w.a !== w.b);
  for (const k of ['coin', 'stores', 'garrison']) assert.ok(Number.isInteger(s.watch[k]) && s.watch[k] >= 0, k);
  for (const h of s.heroes) assert.ok(['home', 'away', 'hurt'].includes(h.state));
  for (const h of s.heroes.filter((x) => x.state === 'away')) assert.ok(s.quests.some((q) => q.party?.includes(h.id)), 'nobody is lost on the road');
  assert.equal(cellsOf(s, 'watch').length, s.dark ? 0 : 1);
  assert.doesNotMatch(JSON.stringify(s.log), /undefined|NaN|\[object|null,/);
}
test('forty worlds stay sound for five years, played and unplayed', () => {
  for (let seed = 1; seed <= 40; seed++) for (const p of [careful, null]) {
    const s = fresh(seed);
    for (let d = 6; d <= 5 * YEAR; d += 6) { advance(s, d); p?.(s); if (d % 48 === 0) sound(s); }
  }
});
test('the same seed and the same choices give the same world, however often you look in', () => {
  const a = fresh(11), b = fresh(11);
  advance(a, 400); for (let d = 1; d <= 400; d++) advance(b, d);
  delete a.rev; delete b.rev;
  assert.deepEqual(a, b);
  assert.notDeepEqual(fresh(11).cells, fresh(12).cells);
});
test('neighbouring panes agree that they are neighbours', () => {
  for (let i = 1; i < 30; i++) { const s = fresh(i); for (const c of s.cells) for (const j of c.nb) assert.ok(s.cells[j].nb.includes(c.id)); }
});
test('odds are the dice’s own', () => {
  const s = { rng: 5 }; let n = 0;
  for (let i = 0; i < 40000; i++) n += check(s, 4, 16).ok;
  assert.ok(Math.abs(n / 40000 - odds(4, 16)) < 0.01);
  assert.equal(odds(-50, 20), 0.01); assert.equal(odds(50, 20), 0.99);
});
test('every kind of raven comes, reads, and can be answered in every way', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const s = fresh(seed);
    for (let d = 3; d < 280 && !s.dark; d += 3) {
      advance(s, d);
      for (const r of [...s.ravens]) {
        const i = (seed + r.id) % KINDS[r.kind].options.length, o = ravenOptions(s, r)[i], v = view(s).ravens.find((x) => x.id === r.id);
        assert.doesNotMatch(JSON.stringify(v), /undefined|NaN|\[object/);
        if (o.blocked) { assert.throws(() => act(s, { type: 'answer', id: r.id, option: i }), RuleError); continue; }
        act(s, { type: 'answer', id: r.id, option: i }); seen.add(`${r.kind}${i}`); sound(s);
      }
    }
  }
  const all = Object.entries(KINDS).flatMap(([k, v]) => v.options.map((_, i) => `${k}${i}`));
  assert.deepEqual(all.filter((x) => !seen.has(x)), []);
});
test('the Long Night comes once a year, and the date counts down to it', () => {
  const s = fresh(3);
  advance(s, 252); assert.equal(toLongNight(252), 0); assert.equal(s.lastNight.d, 252);
  assert.equal(dateOf(252).monthName, 'Longnight'); assert.equal(toLongNight(253), YEAR - 1);
  assert.equal(s.log.filter((e) => /^The Long Night\./.test(e.t)).length, 1);
});
test('a fallen Watch is lit again by the next Warden, and the names are kept', () => {
  let s; for (let i = 1; !s?.wardens.length; i++) { s = fresh(i); advance(s, 252); }
  assert.ok(s.dark); assert.throws(() => act(s, { type: 'train' }), /dark/); assert.ok(s.fallen.length >= 3);
  advance(s, 252 + 49); assert.equal(s.dark, undefined); assert.equal(s.warden.n, 2); assert.equal(s.heroes.length, 3); sound(s);
});
test('a steward does better than nobody', () => {
  let alone = 0, minded = 0;
  for (let i = 1; i <= 80; i++) {
    const a = fresh(i), b = fresh(i);
    act(b, { type: 'steward' }); advance(a, 252); advance(b, 252);
    alone += a.lastNight.held; minded += b.lastNight.held;
  }
  assert.ok(minded > alone + 10, `${minded} against ${alone}`);
});
test('orders that can’t be carried out are refused', () => {
  const s = fresh(4);
  for (const a of [null, {}, { type: 'build', what: 'constructor' }, { type: 'gift', realm: '__proto__' }, { type: 'send', id: 1e9, heroes: [1] }, { type: 'answer', id: s.ravens[0].id, option: 9 }, { type: 'answer', id: s.ravens[0].id, option: 'length' }, { type: 'send', id: s.quests[0].id, heroes: 'all' }]) assert.throws(() => act(s, a), RuleError);
  s.watch.coin = 0; assert.throws(() => act(s, { type: 'hire' }), RuleError);
});
test('a screen is not told what the Warden can’t know', () => {
  const v = JSON.stringify(view(run(5, 1, careful)));
  assert.doesNotMatch(v, /"rng"|"seed"|"data":/);
  assert.match(chronicleMd(run(5, 1, careful)), /## Year 1, Thaw/);
});
test('the forecast counts only those at home', () => {
  const s = fresh(6), before = nightOutlook(s).bonus;
  s.heroes.forEach((h) => { h.state = 'away'; });
  assert.ok(nightOutlook(s).bonus < before);
});
test('the Warden of an old world has as good a chance as the first', () => {
  let held = 0; const N = 40;
  for (let i = 1; i <= N; i++) {
    const s = fresh(i); advance(s, 20 * YEAR + 20); // twenty winters with nobody at the desk
    assert.ok(!s.dark); const falls = s.wardens.length;
    for (let d = s.day + 5; d <= 20 * YEAR + 255; d += 5) { advance(s, d); careful(s); }
    held += s.wardens.length === falls;
  }
  assert.ok(held > N * 0.4 && held < N * 0.98, `${held} of ${N}`);
});
