// Quests: something wrong in one pane of the map, and one to three companions to send.
import { int, pick, chance, check, shuffle } from './dice.js';
import { log, give, cheer, befriend, learn, wound, kill, freeCell } from './index.js';

export const SKILLS = { blade: 'Blade', craft: 'Craft', lore: 'Lore' };
const KINDS = [
  { skill: 'blade', title: (c) => `Clear the road at ${c.name}`, text: (c) => `Six men with good boots and stolen horses are taking a toll at ${c.name}. The village has nothing left to pay with.`, win: ['The road is open, and the horses are back with their owners.', 'Five ran. The sixth asked for work.'], lose: ['There were more than six.', 'The toll-takers had been warned, and had moved the toll.'], miss: (c) => `The road past ${c.name} is given up. Carters go the long way round.` },
  { skill: 'craft', title: (c) => `Find the children lost at ${c.name}`, text: (c) => `Two children went into the wood above ${c.name} after a goat. The goat came back.`, win: ['Both found, up a tree, furious about the goat.', 'Found in a charcoal burner’s hut, being taught to whistle.'], lose: ['The trail ended at a stream.', 'They found one shoe, and stood in the wood a long time.'], miss: (c) => `At ${c.name} they have stopped calling in the wood.` },
  { skill: 'lore', title: (c) => `Open the barrow at ${c.name}`, text: (c) => `A plough broke through a roof at ${c.name}. There is a stair under it, and writing on the wall that the priest will not read aloud.`, win: ['The writing was a warning, and they heeded it. They took only what was offered.', 'A king nobody has heard of, and his accounts. He was owed a great deal.'], lose: ['The door closed behind them for three days.', 'Someone had been there already, and had left something behind to wait.'], loot: 1.6, risk: 1.4 },
  { skill: 'blade', title: (c) => `Hunt the thing at ${c.name}`, text: (c) => `It takes sheep from inside a barred fold at ${c.name}. The dogs will not track it.`, win: ['It is dead. Nobody agrees what it was.', 'It was old, and tired, and let them come close.'], lose: ['It is not dead.', 'They hunted it for four nights, and on the fifth it hunted them.'], loot: 1.2, risk: 1.5, miss: (c) => `${c.name} has no more sheep.` },
  { skill: 'craft', title: (c) => `Bring a caravan past ${c.name}`, text: (c) => `Eleven wagons of salt and iron are stuck at ${c.name}, with a broken axle and a frightened factor. He pays by the wagon.`, win: ['Eleven wagons left. Eleven wagons arrived.', 'The factor paid in full, and wept, and paid a little more.'], lose: ['Four wagons are in the river.', 'The factor ran in the night with the cashbox.'], loot: 1.7, risk: 0.6 },
  { skill: 'lore', title: (c) => `Sit with the dead at ${c.name}`, text: (c) => `Nobody buried at ${c.name} since midsummer has stayed quiet. They ask for someone who knows the old words.`, win: ['They sleep now. It took all the old words, and one new one.', 'They only wanted their names read out. It took until morning.'], lose: ['The words were the wrong ones.', 'The dead were patient. The living were not.'], risk: 1.2 },
  { skill: 'craft', title: (c) => `Steal back the bell of ${c.name}`, text: (c) => `The bell of ${c.name} hangs in a rich man’s garden forty miles off. He knows whose it is.`, win: ['The bell rang at dawn, and the whole valley came out to hear it.', 'It came home under a load of turnips.'], lose: ['A bell is not a quiet thing to steal.', 'They got it as far as the ford.'], risk: 0.8 },
  { skill: 'blade', title: (c) => `Hold the bridge at ${c.name}`, text: (c) => `Deserters are coming down the valley to ${c.name}, sixty or so, hungry. There is one bridge.`, win: ['The bridge held, and sixty hungry men went another way.', 'Nobody fought. Somebody had thought to bring soup.'], lose: ['The bridge is gone, and the deserters are over it.', 'They held it until dark. It was a long time after dark that the rest came.'], loot: 0.8 },
  { skill: 'lore', title: (c) => `Read the star that fell on ${c.name}`, text: (c) => `It fell on ${c.name} without a sound, and the snow around it will not melt. Two realms have already sent for it.`, win: ['It is iron, and very old, and now it is in the cellar at Emberwatch.', 'It was a door handle. They have written down which way it turned.'], lose: ['Somebody else’s scholars were quicker.', 'It was gone when they got there, and the snow had not come back.'], loot: 1.4 },
  { skill: 'lore', title: (c) => `Settle the quarrel at ${c.name}`, text: (c) => `Two villages under ${c.name} both have the deed to one mill. Both deeds are genuine. Somebody has started carrying a hatchet to church.`, win: ['Both deeds are good, and the mill now grinds for one on odd days and the other on even.', 'It was the same clerk, eighty years ago, on the same day, drunk.'], lose: ['The mill burned down, which settled it.', 'They agreed on one thing, and threw the Watch out together.'], loot: 0.9, risk: 0.5 },
  { skill: 'craft', title: (c) => `Map the caves under ${c.name}`, text: (c) => `The well at ${c.name} has begun to breathe. Cold air in the morning, warm at night. They have lowered a lamp forty fathoms and heard it land on wood.`, win: ['A floor, a table, and a way out by the river. The well has a lid now.', 'The map is good. The last page of it is locked in the Warden’s desk.'], lose: ['The rope came up cut.', 'They came out nine miles away, and will not say how.'], loot: 1.3, risk: 1.3 },
  { skill: 'blade', title: (c) => `Answer the challenge at ${c.name}`, text: (c) => `A knight in grey has stood at the ford by ${c.name} for eleven days and beaten everyone. No ransom asked. The knight only wants to know who is next.`, win: ['Beaten, on the third pass. The knight laughed, and paid, and was much younger than anyone thought.', 'They fought until noon and then had lunch. The ford is open.'], lose: ['The Watch was next.', 'Thrown in the ford twice, in front of everyone.'], loot: 1.5, risk: 0.9 },
];
const DARK = { skill: 'blade', title: (c) => `Carry a flame to ${c.name}`, text: (c) => `${c.name} went dark, but there is still a light in one window. Somebody is alive in there.`, win: ['They carried the flame in and the people out.', 'Nineteen people were in the cellar, singing to keep awake.'], lose: ['The flame went out on the threshold.', 'The light in the window was not a lamp.'], loot: 0.6, risk: 1.7, dark: true, miss: (c) => `The last light in ${c.name} goes out.` };

export function spawnQuest(s) {
  const busy = new Set(s.quests.map((q) => q.cell)), lost = s.cells.filter((c) => c.kind === 'land' && c.owner === 'dark' && !busy.has(c.id));
  const dark = lost.length > 0 && chance(s, 0.35), k = dark ? DARK : pick(s, KINDS.filter((x) => !s.quests.some((q) => q.k === KINDS.indexOf(x))));
  const spots = dark ? lost : s.cells.filter((c) => s.realms[c.owner] && !busy.has(c.id));
  if (!spots.length) return;
  const c = pick(s, spots), home = s.cells.find((x) => x.name === 'Emberwatch');
  const target = int(s, 14, 19) + Math.min(5, s.warden.nights) + (dark ? 1 : 0);
  s.quests.push({ id: s.nextId++, k: dark ? -1 : KINDS.indexOf(k), cell: c.id, skill: k.skill, title: k.title(c), text: k.text(c), target,
    days: 4 + Math.round(Math.hypot(c.x - home.x, c.y - home.y) / 60) + int(s, 0, 3), coin: Math.round((target - 6) * (k.loot ?? 1)), risk: k.risk ?? 1, until: s.day + int(s, 30, 54), ...(k.miss && { miss: k.miss(c) }) });
}
/** The best of the party in the skill, half of what the others bring, and one for every two levels. */
export function questBonus(q, party) {
  if (!party.length) return 0;
  const by = party.map((h) => h[q.skill]).sort((a, b) => b - a);
  return by[0] + Math.floor(by.slice(1).reduce((n, x) => n + x, 0) / 2) + (party.length - 1) + Math.floor(Math.max(...party.map((h) => h.level)) / 2);
}
export function finishQuest(s, q) {
  s.quests = s.quests.filter((x) => x !== q);
  const k = q.k < 0 ? DARK : KINDS[q.k], c = s.cells[q.cell], party = s.heroes.filter((h) => q.party.includes(h.id)), roll = check(s, q.bonus, q.target);
  if (!party.length) return;
  for (const h of party) h.state = 'home';
  const names = party.map((h) => h.name.split(' ')[0]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  if (roll.ok) {
    const coin = q.coin * (roll.crit ? 2 : 1);
    give(s, 'coin', coin); cheer(s, roll.crit ? 2 : chance(s, 0.4) ? 1 : 0);
    if (s.realms[c.owner]) befriend(s, c.owner, roll.crit ? 14 : 7);
    log(s, 'quest', `${names} at ${c.name}: ${pick(s, k.win)} ${coin} coin.`, { big: !!roll.crit, roll, cell: c.id });
    if (q.k < 0 && c.owner === 'dark') { const by = freeCell(s, c); if (by) befriend(s, by, 12); }
    for (const h of party) { h.deeds++; learn(s, h, roll.crit ? 4 : 2); }
  } else {
    log(s, 'quest', `${names} at ${c.name}: ${pick(s, k.lose)}`, { roll, cell: c.id });
    for (const h of party) learn(s, h, 1);
    const [first, ...rest] = shuffle(s, party);
    const deadly = (roll.crit ? 0.5 : 0.07) * q.risk - 0.03 * s.watch.build.infirmary;
    if (chance(s, deadly)) kill(s, first, `did not come back from ${c.name}`);
    else if (roll.crit || chance(s, 0.6 * q.risk)) wound(s, first, `at ${c.name}`);
    if (roll.crit && rest.length) wound(s, rest[0], `at ${c.name}`);
  }
}
