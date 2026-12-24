// The rules. advance() lets the days pass; act() is the Warden doing something. Nothing here reads a clock.
import { rand, int, pick, chance, check, odds, twoOfThree } from './dice.js';
import { MONTH, YEAR, dateOf, toLongNight, NIGHT_DAY, NIGHT_MONTH } from './calendar.js';
import { newHero, newRuler, newWatch } from './world.js';
import { spawnRaven, ravenOptions, answerRaven } from './ravens.js';
import { spawnQuest, questBonus, finishQuest } from './quests.js';

export class RuleError extends Error {}
const no = (m) => { throw new RuleError(m); };

export function log(s, kind, text, { big = false, realms = [], roll = null, cell = null } = {}) {
  s.log.push({ d: s.day, k: kind, t: text, ...(big && { big }), ...(realms.length && { r: realms }), ...(roll && { roll }), ...(cell != null && { c: cell }) });
}
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const living = (s) => Object.values(s.realms).filter((r) => r.alive);
export const cellsOf = (s, id) => s.cells.filter((c) => c.owner === id);
export const strength = (s, id) => cellsOf(s, id).reduce((n, c) => n + c.troops, 0);
export const atWar = (s, a, b) => s.wars.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));
export const warsOf = (s, id) => s.wars.filter((w) => w.a === id || w.b === id);
export const borders = (s, a, b) => s.cells.some((c) => c.owner === a && c.nb.some((j) => s.cells[j].owner === b));
export const allies = (s) => living(s).filter((r) => r.rel >= 40);
export const befriend = (s, id, n) => { const r = s.realms[id]; if (r) r.rel = clamp(r.rel + n, -100, 100); };
export const cheer = (s, n) => { s.watch.hope = clamp(s.watch.hope + n, -4, 4); };
export const give = (s, what, n) => { s.watch[what] = Math.max(0, s.watch[what] + n); };

// ---- the realms ----
function take(s, c, to, troops) {
  const from = c.owner, wasCap = c.cap;
  Object.assign(c, { owner: to, troops, fort: Math.max(0, c.fort - 1), hit: s.day, cap: false });
  const r = s.realms[from];
  if (!r) return;
  const left = cellsOf(s, from);
  if (!left.length) {
    r.alive = false; r.gold = 0;
    s.wars = s.wars.filter((w) => w.a !== from && w.b !== from);
    log(s, 'fall', `${r.name} is no more. ${r.ruler.name} rides into exile with a dozen followers.`, { big: true, realms: [from] });
  } else if (wasCap) {
    const seat = left.sort((a, b) => b.value - a.value || b.troops - a.troops)[0];
    seat.cap = true; seat.value = Math.max(seat.value, 4); seat.fort = Math.max(seat.fort, 1);
    log(s, 'war', `${c.name}, the seat of ${r.name}, has fallen${s.realms[to] ? ` to ${s.realms[to].name}` : ' to the Dark'}. The court flees to ${seat.name}.`, { big: true, realms: [from, to].filter((x) => s.realms[x]), cell: c.id });
  }
}
function campaign(s, w) {
  if (!chance(s, dateOf(s.day).season === 'winter' ? 0.08 : 0.26)) return;
  const [a, b] = chance(s, 0.6) ? [w.a, w.b] : [w.b, w.a];
  const fronts = cellsOf(s, a).filter((c) => c.troops >= 3).flatMap((c) => c.nb.filter((j) => s.cells[j].owner === b).map((j) => [c, s.cells[j]]));
  if (!fronts.length) return;
  const [from, to] = fronts.sort((x, y) => (y[0].troops - y[1].troops - y[1].fort * 2) - (x[0].troops - x[1].troops - x[1].fort * 2))[int(s, 0, Math.min(2, fronts.length - 1))];
  const A = s.realms[a], B = s.realms[b], guard = Math.min(8, to.troops) + to.fort * 2, foe = int(s, 1, 10) + int(s, 1, 10);
  const roll = check(s, Math.min(8, from.troops), foe + guard);
  from.hit = to.hit = s.day;
  if (roll.ok) {
    const move = Math.max(1, Math.floor(from.troops / 2)), cap = to.cap;
    from.troops -= move;
    if (!cap) log(s, 'war', pick(s, [`${A.name} takes ${to.name} from ${B.name}.`, `The banners of ${A.name} go up over ${to.name}.`, `${to.name} opens its gates to ${A.name} after a ${pick(s, ['short', 'bitter', 'wet', 'three-day'])} siege.`]), { realms: [a, b], cell: to.id });
    take(s, to, a, move);
    w.took = (w.took ?? 0) + 1;
  } else {
    from.troops = Math.max(1, from.troops - Math.ceil(from.troops / 3));
    to.troops = Math.max(1, to.troops - 1);
    log(s, 'war', pick(s, [`${B.name} holds ${to.name} against ${A.name}.`, `${A.name} breaks on the walls of ${to.name}.`, `${A.name} marches on ${to.name} and marches home again.`]), { realms: [a, b], cell: to.id });
  }
}
const REASONS = ['a disputed ford', 'an insult at a wedding', 'grain tolls', 'a missing envoy', 'a claim three generations old', 'cattle driven over the border', 'a forged letter', 'the ownership of a bridge'];
export function declareWar(s, a, b, why = pick(s, REASONS)) {
  if (a === b || atWar(s, a, b) || !s.realms[a]?.alive || !s.realms[b]?.alive) return false;
  s.wars.push({ a, b, since: s.day, why });
  log(s, 'war', `${s.realms[a].name} goes to war with ${s.realms[b].name} over ${why}.`, { big: true, realms: [a, b] });
  return true;
}
export function makePeace(s, w, how = '') {
  s.wars = s.wars.filter((x) => x !== w);
  log(s, 'peace', `${s.realms[w.a].name} and ${s.realms[w.b].name} make peace${how}.`, { big: true, realms: [w.a, w.b] });
}
const TEMPER = { bold: 0.2, greedy: 0.14, cunning: 0.12, pious: 0.06, cautious: 0.04 };
function realmsMonth(s) {
  const { season } = dateOf(s.day), landTotal = s.cells.filter((c) => c.kind === 'land').length;
  for (const r of living(s)) {
    const mine = cellsOf(s, r.id), cap = mine.length * 3 + 8;
    r.gold += Math.round(mine.reduce((n, c) => n + c.value, 0) / 2) + 2;
    if (s.day >= r.ruler.until) {
      const old = r.ruler.name;
      r.ruler = newRuler(s); r.rel = Math.round(r.rel * 0.6);
      log(s, 'realm', `${old} of ${r.name} is dead. ${r.ruler.name}, called ${r.ruler.trait}, takes the seat.`, { big: true, realms: [r.id] });
    }
    // Soldiers go where the enemy is; without one, to the thinnest pane.
    const foes = warsOf(s, r.id).map((w) => (w.a === r.id ? w.b : w.a));
    const front = mine.filter((c) => c.nb.some((j) => foes.includes(s.cells[j].owner)));
    while (r.gold >= 3 && strength(s, r.id) < cap) {
      const c = front.length ? pick(s, front) : [...mine].sort((x, y) => x.troops - y.troops)[0];
      c.troops++; r.gold -= 3;
    }
    if (r.gold >= 12 && chance(s, 0.3)) { const c = pick(s, mine); if (c.fort < 2) { c.fort++; r.gold -= 10; } }
    if (!foes.length && chance(s, TEMPER[r.ruler.trait] * (season === 'winter' ? 0.25 : 1.2))) {
      const marks = living(s).filter((x) => x !== r && borders(s, r.id, x.id)).sort((x, y) => strength(s, x.id) - strength(s, y.id));
      if (marks.length && strength(s, r.id) > strength(s, marks[0].id) * 0.85) declareWar(s, r.id, marks[0].id);
    }
    // A realm grown too wide comes apart.
    if (mine.length > landTotal * 0.38 && chance(s, 0.3)) {
      const seat = mine.find((c) => c.cap) ?? mine[0];
      const start = [...mine].filter((c) => !c.cap).sort((x, y) => Math.hypot(y.x - seat.x, y.y - seat.y) - Math.hypot(x.x - seat.x, x.y - seat.y))[0];
      const part = [start];
      for (let i = 0; i < part.length && part.length < 7; i++) for (const j of part[i].nb) if (s.cells[j].owner === r.id && !s.cells[j].cap && !part.includes(s.cells[j]) && part.length < 7) part.push(s.cells[j]);
      const heir = Object.values(s.realms).find((x) => !x.alive) ?? living(s).filter((x) => x !== r).sort((x, y) => cellsOf(s, x.id).length - cellsOf(s, y.id).length)[0];
      const back = !heir.alive;
      if (back) Object.assign(heir, { alive: true, ruler: newRuler(s), gold: 10, rel: 10 });
      for (const c of part) Object.assign(c, { owner: heir.id, troops: 3, hit: s.day });
      if (back) { start.cap = true; start.fort = 2; start.value = Math.max(4, start.value); }
      log(s, 'realm', back ? `${r.name} has grown too wide to hold. ${start.name} rises, and the old banner of ${heir.name} flies again under ${heir.ruler.name}.` : `${start.name} and the lands about it forswear ${r.name} and go over to ${heir.name}.`, { big: true, realms: [r.id, heir.id], cell: start.id });
    }
  }
  for (const w of [...s.wars]) {
    const months = (s.day - w.since) / MONTH, tired = strength(s, w.a) < cellsOf(s, w.a).length * 1.3 || strength(s, w.b) < cellsOf(s, w.b).length * 1.3;
    if (!borders(s, w.a, w.b) || (months >= 3 && chance(s, tired ? 0.45 : 0.2))) makePeace(s, w, pick(s, ['', ', and neither calls it a defeat', ' at a bridge, in the rain', ', on terms nobody likes']));
  }
}
/** The Dark spreads in the cold half of the year and is driven back in the warm half. */
function darkDay(s) {
  const { month } = dateOf(s.day);
  if (month >= 8) {
    if (!chance(s, 0.1)) return;
    const edge = s.cells.filter((c) => s.realms[c.owner] && c.nb.some((j) => s.cells[j].owner === 'dark'));
    if (!edge.length) return;
    const c = pick(s, edge), r = s.realms[c.owner];
    c.hit = s.day;
    if (check(s, 4, 11 + Math.min(7, c.troops) + c.fort * 2).ok) {
      log(s, 'dark', pick(s, [`The lights go out in ${c.name}. No one comes down the road.`, `${c.name} is lost to the Dark.`, `Snow, then silence. ${r.name} has lost ${c.name}.`]), { realms: [r.id], cell: c.id });
      take(s, c, 'dark', 3);
    } else { c.troops = Math.max(1, c.troops - 1); if (chance(s, 0.4)) log(s, 'dark', `Something came out of the Waste at ${c.name}, and was driven off.`, { realms: [r.id], cell: c.id }); }
  } else if (month >= 1 && chance(s, 0.12)) {
    const lost = s.cells.filter((c) => c.kind === 'land' && c.owner === 'dark' && c.name !== 'Emberwatch' && c.nb.some((j) => s.realms[s.cells[j].owner]));
    if (lost.length) freeCell(s, pick(s, lost));
  }
}
/** A pane taken back from the Dark goes to whoever is beside it. */
export function freeCell(s, c) {
  const by = pick(s, c.nb.map((j) => s.cells[j].owner).filter((o) => s.realms[o]?.alive));
  if (!by) return null;
  Object.assign(c, { owner: by, troops: 2, fort: 0, hit: s.day });
  log(s, 'realm', `${s.realms[by].name} relights the hearths of ${c.name}.`, { realms: [by], cell: c.id });
  return by;
}

// ---- the Watch ----
export const WORKS = {
  walls: { name: 'Walls', gives: '+2 on the Long Night, each level' }, hall: { name: 'Great hall', gives: '+4 coin a month and room for one more companion, each level' },
  infirmary: { name: 'Infirmary', gives: 'wounds heal faster; fewer of them kill' }, rookery: { name: 'Rookery', gives: 'ravens wait longer for an answer; mediation goes better' }, beacon: { name: 'Beacon', gives: '+1 on the Long Night and more hope, each level' },
};
export const MAX_LEVEL = 5;
export const workCost = (s, k) => 25 * (s.watch.build[k] + 1);
export const workDays = (s, k) => 8 + 6 * (s.watch.build[k] + 1);
export const heroRoom = (s) => 3 + s.watch.build.hall;
export const HIRE = 15, TRAIN = 10, GIFT = 15;
export const monthly = (s) => ({ coin: 8 + 4 * s.watch.build.hall, stores: ({ spring: 7, summer: 10, autumn: 15, winter: 2 })[dateOf(s.day).season], eats: s.heroes.length + Math.ceil(s.watch.garrison / 5) });

/** Everything that stands on the walls on the Long Night, and what comes. */
export function nightOutlook(s) {
  const w = s.watch, home = s.heroes.filter((h) => h.state === 'home');
  const parts = [['Walls', w.build.walls * 2], ['Beacon', w.build.beacon], ['Garrison', Math.min(8, Math.floor(w.garrison / 5))],
    ['Companions at home', Math.min(6, Math.ceil(home.reduce((n, h) => n + h.level, 0) / 2))], ['Friendly realms', Math.min(3, allies(s).length) * 2], ['Hope', w.hope]];
  const bonus = parts.reduce((n, p) => n + p[1], 0), dark = s.cells.filter((c) => c.kind === 'land' && c.owner === 'dark').length;
  // Harder with every night this Warden has held, and not with the age of the world: the next Warden must have a chance too.
  const target = 26 + s.warden.nights * 2 + Math.min(4, Math.floor(dark / 2)), each = odds(bonus, target);
  return { parts, bonus, target, dark, each, hold: twoOfThree(each), days: toLongNight(s.day) };
}
function longNight(s) {
  const o = nightOutlook(s), rolls = [0, 1, 2].map(() => check(s, o.bonus, o.target)), won = rolls.filter((r) => r.ok).length, w = s.watch, n = dateOf(s.day).year;
  log(s, 'night', 'The Long Night. The sun does not come up, and the Waste comes to the walls.', { big: true });
  ['The first watch', 'The deep watch', 'The last watch'].forEach((name, i) => log(s, 'night', `${name} ${rolls[i].crit === 'hit' ? 'is a song already' : rolls[i].ok ? 'holds' : rolls[i].crit === 'fail' ? 'is a slaughter' : 'gives ground'}.`, { roll: rolls[i] }));
  const lost = Math.min(w.garrison, (3 - won) * int(s, 3, 5) + 1);
  w.garrison -= lost;
  s.lastNight = { d: s.day, held: won >= 2, rolls, lost };
  const front = s.heroes.filter((h) => h.state === 'home');
  if (won >= 2) {
    s.warden.nights++; cheer(s, 2); give(s, 'coin', 30);
    for (const h of front) learn(s, h, 3);
    for (const r of living(s)) befriend(s, r.id, 8);
    if (won === 2 && front.length) wound(s, pick(s, front), 'on the walls');
    log(s, 'night', `Dawn. Emberwatch holds. ${lost} of the garrison are not there to see it.`, { big: true });
  } else fall(s, n);
}
function fall(s, year) {
  log(s, 'fall', `Emberwatch falls in the ${ordinal(year)} winter. The beacon goes out, and is seen to go out as far as the sea.`, { big: true });
  s.wardens.push({ ...s.warden, until: s.day });
  for (const h of s.heroes) s.fallen.push({ name: h.name, calling: h.calling, level: h.level, deeds: h.deeds, d: s.day, how: h.state === 'home' ? 'fell with Emberwatch' : 'was away when it fell, and never came back' });
  s.heroes = []; s.quests = []; s.ravens = []; s.watch.work = null;
  const keep = s.cells.find((c) => c.name === 'Emberwatch');
  Object.assign(keep, { owner: 'dark', hit: s.day });
  s.dark = s.day + MONTH * 2;
}
function relight(s) {
  const old = s.watch.build, keep = s.cells.find((c) => c.name === 'Emberwatch');
  delete s.dark;
  s.watch = newWatch();
  for (const k of Object.keys(old)) s.watch.build[k] = Math.max(s.watch.build[k], Math.floor(old[k] / 2)); // the stones are still there
  Object.assign(keep, { owner: 'watch', cap: true });
  s.age++; s.warden = { n: s.warden.n + 1, since: s.day, nights: 0 };
  s.heroes = [newHero(s), newHero(s), newHero(s)];
  for (const r of Object.values(s.realms)) r.rel = Math.round(r.rel / 2);
  log(s, 'keep', `A new Warden, the ${ordinal(s.warden.n)}, climbs to the ruin with three companions and lights the beacon again.`, { big: true });
}
export const ordinal = (n) => ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'][n] ?? `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;

export function learn(s, h, xp) {
  h.xp += xp;
  while (h.level < 8 && h.xp >= h.level * 4) {
    h.xp -= h.level * 4; h.level++;
    const best = ['blade', 'craft', 'lore'].sort((a, b) => h[b] - h[a])[chance(s, 0.65) ? 0 : 1];
    h[best]++;
    log(s, 'keep', `${h.name} is not who first came to the gate: level ${h.level}, and better in ${best}.`);
  }
}
export function wound(s, h, where) {
  if (h.state === 'dead') return;
  h.state = 'hurt'; h.until = s.day + Math.max(5, 26 - 5 * s.watch.build.infirmary + int(s, 0, 6));
  log(s, 'keep', `${h.name} is wounded ${where}.`);
}
export function kill(s, h, how) {
  h.state = 'dead';
  s.heroes = s.heroes.filter((x) => x !== h);
  s.fallen.push({ name: h.name, calling: h.calling, level: h.level, deeds: h.deeds, d: s.day, how });
  cheer(s, -1);
  log(s, 'fall', `${h.name}, ${h.calling}, ${how}. Their name is cut into the stair.`, { big: true });
}
function watchMonth(s) {
  const w = s.watch, m = monthly(s);
  give(s, 'coin', m.coin);
  const after = w.stores + m.stores - m.eats;
  w.stores = clamp(after, 0, 99);
  if (after < 0) { const gone = Math.min(w.garrison, 3); w.garrison -= gone; cheer(s, -1); log(s, 'keep', `The stores are empty. ${gone ? `${gone} of the garrison walk away in the night.` : 'Everyone is hungry.'}`, { big: true }); }
  if (w.hope > 2) cheer(s, -1); else if (w.hope < Math.min(2, w.build.beacon - 1)) cheer(s, 1);
  for (const r of living(s)) if (Math.abs(r.rel) > 10 && chance(s, 0.6)) r.rel -= Math.sign(r.rel);
}
/** While the Warden is away: walls first, then the beacon, and spears before the Long Night. No quests, and no letters answered. */
function stewardDay(s) {
  const w = s.watch, k = w.build.walls <= w.build.beacon + 1 ? 'walls' : 'beacon', near = toLongNight(s.day) < 60;
  if (!near && !w.work && w.build[k] < MAX_LEVEL && w.coin >= workCost(s, k)) { w.coin -= workCost(s, k); w.work = { k, from: s.day, until: s.day + workDays(s, k) }; }
  else if (near && w.coin >= TRAIN && w.garrison < 40) { w.coin -= TRAIN; w.garrison += 5; }
}
function watchDay(s) {
  const w = s.watch;
  if (w.steward) stewardDay(s);
  if (w.work && s.day >= w.work.until) { const k = w.work.k; w.build[k]++; w.work = null; log(s, 'keep', `The work on the ${WORKS[k].name.toLowerCase()} is done.`, {}); if (k === 'beacon') cheer(s, 1); }
  for (const h of s.heroes) if (h.state === 'hurt' && s.day >= h.until) { h.state = 'home'; log(s, 'keep', `${h.name} is on their feet again.`); }
  for (const q of [...s.quests]) {
    if (q.party && s.day >= q.back) finishQuest(s, q);
    else if (!q.party && s.day >= q.until) { s.quests = s.quests.filter((x) => x !== q); if (q.miss) log(s, 'quest', q.miss, { cell: q.cell }); }
  }
  for (const r of [...s.ravens]) if (s.day >= r.until) answerRaven(s, r, r.silent, true);
  if (s.quests.filter((q) => !q.party).length < 3 && chance(s, 0.16)) spawnQuest(s);
  if (s.ravens.length < 4 && chance(s, s.ravens.length ? 0.1 : 0.22)) spawnRaven(s);
}

/** One day. */
export function tick(s) {
  s.day++;
  const d = dateOf(s.day);
  if (d.dom === 1) { realmsMonth(s); if (!s.dark) watchMonth(s); if (d.month === 0) log(s, 'realm', `Year ${d.year} begins.`); }
  for (const w of [...s.wars]) if (s.wars.includes(w)) campaign(s, w);
  darkDay(s);
  if (s.dark) { if (s.day >= s.dark) relight(s); return; }
  watchDay(s);
  if (d.month === NIGHT_MONTH && d.dom === NIGHT_DAY + 1) longNight(s);
}
export function advance(s, today) {
  const from = s.day;
  while (s.day < today) tick(s);
  if (s.day !== from) s.rev++;
  return s.day - from;
}
export function opening(s) {
  log(s, 'keep', 'The first Warden comes to Emberwatch, with three companions, ten spears and a lamp.', { big: true });
  const [r] = living(s).filter((x) => living(s).some((y) => y !== x && borders(s, x.id, y.id))).sort((x, y) => strength(s, y.id) - strength(s, x.id));
  declareWar(s, r.id, living(s).find((y) => y !== r && borders(s, r.id, y.id)).id); // the world was not waiting for anyone
  for (let i = 0; i < 2; i++) spawnQuest(s);
  spawnRaven(s, 'welcome');
}

/** The Warden's own doing. Throws RuleError, and leaves the world alone, when it can't be done. */
export function act(s, a) {
  if (s.dark) no('Emberwatch is dark. A new Warden is on the road.');
  const w = s.watch, pay = (n) => { if (w.coin < n) no(`That takes ${n} coin and there is ${w.coin}.`); w.coin -= n; };
  switch (a?.type) {
    case 'steward':
      w.steward = !w.steward;
      log(s, 'keep', w.steward ? 'The Warden rides out. The steward has the keys.' : 'The Warden is back, and takes the keys from the steward.');
      break;
    case 'answer': {
      const r = s.ravens.find((x) => x.id === a.id) ?? no('That raven has already gone.');
      const o = (Number.isInteger(a.option) && ravenOptions(s, r)[a.option]) || no('That isn’t one of the answers.');
      if (o.blocked) no(o.blocked);
      answerRaven(s, r, a.option, false);
      break;
    }
    case 'send': {
      const q = s.quests.find((x) => x.id === a.id && !x.party) ?? no('That chance has passed.');
      const ids = [...new Set(Array.isArray(a.heroes) ? a.heroes : [])], party = ids.map((i) => s.heroes.find((h) => h.id === i));
      if (!party.length || party.length > 3) no('Choose one to three companions.');
      if (party.some((h) => !h || h.state !== 'home')) no('Someone you chose isn’t free to go.');
      if (w.stores < party.length) no('There isn’t food enough for the road.');
      w.stores -= party.length;
      Object.assign(q, { party: ids, bonus: questBonus(q, party), back: s.day + q.days });
      for (const h of party) { h.state = 'away'; h.until = q.back; }
      log(s, 'quest', `${party.map((h) => h.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} set out: ${q.title[0].toLowerCase()}${q.title.slice(1)}.`, { cell: q.cell });
      break;
    }
    case 'build': {
      if (!Object.hasOwn(WORKS, a.what)) no('There is no such work.');
      if (w.work) no('The masons are already busy.');
      if (w.build[a.what] >= MAX_LEVEL) no('That can’t be made any better.');
      const days = workDays(s, a.what);
      pay(workCost(s, a.what));
      w.work = { k: a.what, from: s.day, until: s.day + days };
      log(s, 'keep', `The masons begin on the ${WORKS[a.what].name.toLowerCase()}.`);
      break;
    }
    case 'train': if (w.garrison >= 40) no('Forty spears is all the walls have room for.'); pay(TRAIN); w.garrison += 5; break;
    case 'gift': {
      const r = s.realms[a.realm];
      if (!Object.hasOwn(s.realms, a.realm) || !r.alive) no('There is nobody there to receive it.');
      if (r.gift != null && s.day - r.gift < MONTH) no(`${r.name} had a gift from you this month.`);
      pay(GIFT); r.gift = s.day; befriend(s, a.realm, 10);
      log(s, 'keep', `Gifts go out to ${r.name}.`, { realms: [r.id] });
      break;
    }
    case 'hire': {
      if (s.heroes.length >= heroRoom(s)) no('There is no bed for another. A bigger hall would help.');
      pay(HIRE);
      const h = newHero(s); s.heroes.push(h);
      log(s, 'keep', `${h.name}, ${h.calling}, takes the oath of the Watch.`);
      break;
    }
    default: no('The Watch doesn’t know that order.');
  }
  if (a.type !== 'steward' && w.steward) w.steward = false;
  s.rev++;
}

/** What the beacon shows, for the wall and for Home Assistant. */
export function beacon(s) {
  const n = nightOutlook(s);
  const state = s.dark ? 'out' : n.days === 0 || (s.lastNight && s.day - s.lastNight.d < 3) ? 'long-night' : s.ravens.length ? 'raven' : s.wars.length ? 'war' : 'calm';
  return { state, ravens: s.ravens.length, quests_waiting: s.quests.filter((q) => !q.party).length, companions_home: s.heroes.filter((h) => h.state === 'home').length, wars: s.wars.length, days_to_long_night: n.days, hold_percent: Math.round(n.hold * 100) };
}
export { YEAR, rand };
