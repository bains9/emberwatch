// What a screen is told: the world without what the Warden can't know (the dice to come, the letters' hidden data).
import { dateOf, dateText, toLongNight } from './calendar.js';
import { nightOutlook, beacon, workCost, workDays, WORKS, MAX_LEVEL, heroRoom, monthly, cellsOf, strength, HIRE, TRAIN, GIFT } from './index.js';
import { ravenView } from './ravens.js';

export function view(s, { log = 160 } = {}) {
  return {
    rev: s.rev, day: s.day, date: { ...dateOf(s.day), text: dateText(s.day), toNight: toLongNight(s.day) }, start: s.start,
    cells: s.cells, wars: s.wars, age: s.age, warden: s.warden, wardens: s.wardens, dark: s.dark ?? null, lastNight: s.lastNight ?? null,
    realms: Object.values(s.realms).map((r) => ({ ...r, land: cellsOf(s, r.id).length, troops: strength(s, r.id), canGift: r.alive && (r.gift == null || s.day - r.gift >= 24) })),
    watch: { ...s.watch, monthly: monthly(s), room: heroRoom(s), works: Object.keys(WORKS).map((k) => ({ k, ...WORKS[k], level: s.watch.build[k], max: s.watch.build[k] >= MAX_LEVEL, cost: workCost(s, k), days: workDays(s, k) })) },
    prices: { hire: HIRE, train: TRAIN, gift: GIFT },
    night: nightOutlook(s), beacon: beacon(s), heroes: s.heroes, fallen: s.fallen,
    quests: s.quests, ravens: s.ravens.map((r) => ravenView(s, r)), log: s.log.slice(-log), logSize: s.log.length,
  };
}
/** The whole chronicle as a Markdown note. */
export function chronicleMd(s) {
  const out = ['---', 'type: log', 'project: personal', 'status: active', '---', '# The Chronicle of Emberwatch', ''];
  let head = '';
  for (const e of s.log) {
    const d = dateOf(e.d), h = `## Year ${d.year}, ${d.monthName}`;
    if (h !== head) { out.push('', h, ''); head = h; }
    const roll = e.roll ? ` _(${e.roll.dice.join(' + ')}${e.roll.bonus < 0 ? ` − ${-e.roll.bonus}` : ` + ${e.roll.bonus}`} = ${e.roll.total} against ${e.roll.target})_` : '';
    out.push(`- **${d.dom}.** ${e.big ? `**${e.t}**` : e.t}${roll}`);
  }
  if (s.fallen.length) out.push('', '## The names on the stair', '', ...s.fallen.map((f) => `- ${f.name}, ${f.calling}, level ${f.level}: ${f.how}, ${dateText(f.d)}`));
  return `${out.join('\n')}\n`;
}
