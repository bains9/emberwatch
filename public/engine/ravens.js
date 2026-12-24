// Ravens: letters that want an answer. Each kind has `when` (can it come now? its data, or null), `text`, the options, and which
// of them silence counts as. An option's `does` says in the open what it costs; `then` changes the world and returns the chronicle's line.
import { int, pick, chance, check } from './dice.js';
import { dateOf, MONTH } from './calendar.js';
import { log, give, cheer, befriend, living, warsOf, makePeace, declareWar, atWar, borders, strength, allies, heroRoom, cellsOf } from './index.js';
import { newHero } from './world.js';

const R = (s, d) => s.realms[d.r];
const some = (s, ok = () => true) => { const l = living(s).filter(ok); return l.length ? pick(s, l) : null; };
const has = (what, n) => (s) => (s.watch[what] < n ? `That takes ${n} ${what === 'garrison' ? 'spears' : what}.` : null);

export const KINDS = {
  welcome: {
    when: (s) => { const r = some(s); return r && { r: r.id }; }, once: true,
    text: (s, d) => `So there is a light at Emberwatch again. My mother told me that when the beacon burned, the realms sent grain and swords to it before the Long Night. Tell me plainly: will you keep the Watch for all of us, or for whoever pays?`,
    options: [
      { label: 'For all of us', does: 'Every realm thinks a little better of you', then: (s) => { for (const x of living(s)) befriend(s, x.id, 6); return 'The Warden writes to all five courts: the Watch is for everyone.'; } },
      { label: 'For whoever pays', does: '+30 coin; the realms remember it', then: (s, d) => { give(s, 'coin', 30); for (const x of living(s)) befriend(s, x.id, x.id === d.r ? 10 : -6); return `The Warden takes ${R(s, d).name}’s silver.`; } },
    ], silent: 0,
  },
  grain: {
    when: (s) => { const r = some(s); return r && dateOf(s.day).season !== 'autumn' ? { r: r.id, n: int(s, 5, 9) } : null; },
    text: (s, d) => `The harvest at ${s.cells.find((c) => c.owner === d.r && c.cap)?.name ?? 'home'} rotted in the stook. I do not beg. I ask for ${d.n} of your stores, and I will remember who sent them.`,
    options: [
      { label: 'Send the grain', does: (s, d) => `−${d.n} stores, a friend made`, need: (s, d) => has('stores', d.n)(s), then: (s, d) => { give(s, 'stores', -d.n); befriend(s, d.r, 18); return `Carts of grain go down from Emberwatch to ${R(s, d).name}.`; } },
      { label: 'Sell it dear', does: (s, d) => `−${d.n} stores, +${d.n * 3} coin, some bitterness`, need: (s, d) => has('stores', d.n)(s), then: (s, d) => { give(s, 'stores', -d.n); give(s, 'coin', d.n * 3); befriend(s, d.r, -8); return `${R(s, d).name} buys bread from Emberwatch, at Emberwatch’s price.`; } },
      { label: 'We have none to spare', does: 'They will not forget', then: (s, d) => { befriend(s, d.r, -10); return `${R(s, d).name} is refused grain.`; } },
    ], silent: 2,
  },
  mediate: {
    when: (s) => { const w = s.wars.length ? pick(s, s.wars) : null; return w && { r: w.a, o: w.b }; },
    still: (s, d) => atWar(s, d.r, d.o),
    text: (s, d) => `We and ${s.realms[d.o].name} have buried enough. Neither of us can say so first. If the Warden of the Watch called us to a table, we might both be able to come.`,
    options: [
      { label: 'Call them to the table', does: (s) => `2d10+${mediation(s)} against 15 for peace`, then: (s, d) => {
        const roll = check(s, mediation(s), 15), w = s.wars.find((x) => [x.a, x.b].includes(d.r) && [x.a, x.b].includes(d.o));
        if (roll.ok && w) { befriend(s, d.r, 14); befriend(s, d.o, 14); cheer(s, 1); makePeace(s, w, ', at the Warden’s table'); return ['The talks at Emberwatch end in a handshake.', roll]; }
        befriend(s, d.r, -4); befriend(s, d.o, -4); return ['The talks at Emberwatch end with a thrown cup.', roll];
      } },
      { label: 'Lend them ten spears instead', does: '−10 spears; their enemy will know', need: has('garrison', 10), then: (s, d) => { give(s, 'garrison', -10); const c = pick(s, cellsOf(s, d.r)); if (c) c.troops += 5; befriend(s, d.r, 25); befriend(s, d.o, -30); return `Spears of the Watch march under ${R(s, d).name}’s banner.`; } },
      { label: 'It is not our war', does: 'Nothing changes', then: (s, d) => `The Warden leaves ${R(s, d).name} and ${s.realms[d.o].name} to their war.` },
    ], silent: 2,
  },
  heir: {
    when: (s) => { const r = some(s, (x) => x.rel < 70); return r && s.heroes.length < heroRoom(s) ? { r: r.id } : null; },
    text: (s, d) => `You have a guest who gave a false name at your gate. That is ${R(s, d).ruler.name}’s own heir, and ${R(s, d).ruler.name} wants them home. They came to you because they would rather hold a spear on your wall than a seat in that hall.`,
    options: [
      { label: 'Let them take the oath', does: (s, d) => `A knight joins you; ${R(s, d).name} is furious`, need: (s) => (s.heroes.length >= heroRoom(s) ? 'There is no bed for another.' : null), then: (s, d) => { const h = newHero(s, 'knight'); h.manner = 'ran from a throne'; s.heroes.push(h); befriend(s, d.r, -28); return `The heir of ${R(s, d).name} takes the oath, under the name of ${h.name}.`; } },
      { label: 'Send them home with an escort', does: 'A debt owed to you, and less hope in the hall', then: (s, d) => { befriend(s, d.r, 22); cheer(s, -1); return `An unwilling heir is taken home to ${R(s, d).name}.`; } },
    ], silent: 1,
  },
  plan: {
    when: (s) => { const r = some(s, (x) => !warsOf(s, x.id).length), o = r && living(s).find((x) => x !== r && borders(s, r.id, x.id) && !atWar(s, r.id, x.id)); return o ? { r: r.id, o: o.id } : null; }, unsigned: true,
    text: (s, d) => `I keep the accounts in ${R(s, d).name}. They have bought four hundred scaling ladders and no apples. The ladders are the height of ${s.realms[d.o].name}’s walls. I would like twenty coin, and never to be asked my name.`,
    options: [
      { label: 'Buy it, and warn them', does: (s, d) => `−20 coin; ${s.realms[d.o].name} arms itself and thanks you`, need: has('coin', 20), then: (s, d) => { give(s, 'coin', -20); befriend(s, d.o, 24); befriend(s, d.r, -10); for (const c of cellsOf(s, d.o).filter((x) => x.nb.some((j) => s.cells[j].owner === d.r))) c.troops++; return `A warning reaches ${s.realms[d.o].name} in time.`; } },
      { label: 'Sell the name of the spy', does: (s, d) => `+15 coin from ${R(s, d).name}; hope falls`, then: (s, d) => { give(s, 'coin', 15); befriend(s, d.r, 12); cheer(s, -2); return `A clerk is hanged in ${R(s, d).name}. The hall is quiet at supper.`; } },
      { label: 'Burn the letter', does: 'Whatever was coming will come', then: (s, d) => { if (chance(s, 0.65) && declareWar(s, d.r, d.o, 'the height of a wall')) return 'The Warden knew, and said nothing.'; return 'An unsigned letter goes on the fire.'; } },
    ], silent: 2,
  },
  oath: {
    when: (s) => (s.heroes.length < heroRoom(s) ? { h: newHero(s) } : null), unsigned: true,
    text: (s, d) => `To the Warden. ${d.h.name}, ${d.h.calling}. I have heard that nobody is asked what they did before. I can be at the gate by morning. I should say that I am told I am someone who ${d.h.manner.replace(/^(\w+)s /, '$1s ')}.`,
    options: [
      { label: 'Open the gate', does: (s, d) => `${d.h.name} joins, blade ${d.h.blade}, craft ${d.h.craft}, lore ${d.h.lore}`, need: (s) => (s.heroes.length >= heroRoom(s) ? 'There is no bed for another.' : null), then: (s, d) => { s.heroes.push({ ...d.h, since: s.day }); return `${d.h.name}, ${d.h.calling}, is at the gate by morning, and takes the oath.`; } },
      { label: 'Give them a meal and a coin', does: '−2 coin, a kindness', then: (s, d) => { give(s, 'coin', -2); cheer(s, 1); return `${d.h.name} eats well at Emberwatch, and goes on.`; } },
    ], silent: 1,
  },
  tribute: {
    when: (s) => { const r = some(s, (x) => x.rel < 0 && ['greedy', 'bold'].includes(x.ruler.trait)); return r && { r: r.id, n: int(s, 4, 8) * 5 }; },
    text: (s, d) => `Your tower throws light on land that is mine. ${d.n} coin a year is not much for the use of a sky. My captain is camped a day from you and will wait for your answer.`,
    options: [
      { label: 'Pay it', does: (s, d) => `−${d.n} coin, and quiet`, need: (s, d) => has('coin', d.n)(s), then: (s, d) => { give(s, 'coin', -d.n); befriend(s, d.r, 12); cheer(s, -1); return `Emberwatch pays ${R(s, d).name} for the use of the sky.`; } },
      { label: 'Show the captain the walls', does: (s) => `2d10+${s.watch.build.walls * 2} against 16, or lose spears`, then: (s, d) => { const roll = check(s, s.watch.build.walls * 2, 16); if (roll.ok) { befriend(s, d.r, 4); cheer(s, 1); return [`The captain of ${R(s, d).name} looks at the walls for an hour, and breaks camp.`, roll]; } give(s, 'garrison', -4); befriend(s, d.r, -6); return [`There is a fight at the gate with ${R(s, d).name}’s men. Four are buried under the wall.`, roll]; } },
      { label: 'Send an empty purse', does: (s, d) => `${R(s, d).name} grows colder; the garrison laughs for a week`, then: (s, d) => { befriend(s, d.r, -18); cheer(s, 2); return `${R(s, d).name} is sent an empty purse, nicely stitched.`; } },
    ], silent: 2,
  },
  fever: {
    when: (s) => (s.day > MONTH ? {} : null), unsigned: true,
    text: () => `From the infirmary. Nine down since the washing day and the well smells of iron. I can close the well and carry water up from the river, or I can wait and see. I do not like waiting and seeing.`,
    options: [
      { label: 'Close the well', does: '−12 coin, and the work of everyone', need: has('coin', 12), then: (s) => { give(s, 'coin', -12); return 'The well is closed and scrubbed. The fever goes.'; } },
      { label: 'Wait and see', does: (s) => `2d10+${s.watch.build.infirmary * 2} against 13, or bury some`, then: (s) => { const roll = check(s, s.watch.build.infirmary * 2, 13); if (roll.ok) return ['The fever burns itself out.', roll]; give(s, 'garrison', -5); cheer(s, -1); return ['Five of the garrison are dead of the fever.', roll]; } },
    ], silent: 1,
  },
  refugees: {
    when: (s) => { const w = s.wars.length ? pick(s, s.wars) : null; return w && { r: w.b, n: int(s, 4, 8) }; },
    text: (s, d) => `They burned the lower town. I have sent the ones who can walk to you, because yours was the only light on the road. There are more of them than I wrote down. Please.`,
    options: [
      { label: 'Take them all in', does: (s, d) => `−${d.n} stores, +5 spears, more hope`, need: (s, d) => has('stores', d.n)(s), then: (s, d) => { give(s, 'stores', -d.n); give(s, 'garrison', 5); cheer(s, 1); befriend(s, d.r, 10); return `The hall sleeps three to a bench. ${R(s, d).name}’s people are at Emberwatch.`; } },
      { label: 'Take the ones who can fight', does: '+5 spears, less hope', then: (s) => { give(s, 'garrison', 5); cheer(s, -2); return 'Five are let in at the gate, and the rest are shown the road.'; } },
      { label: 'Bar the gate', does: 'They go somewhere else', then: (s, d) => { cheer(s, -2); befriend(s, d.r, -8); return 'The gate stays shut. In the morning there is nobody outside it.'; } },
    ], silent: 2,
  },
  swords: {
    when: (s) => { const { month } = dateOf(s.day), r = some(s, (x) => x.rel >= 15 && x.rel < 40); return r && month >= 6 && month <= 9 ? { r: r.id } : null; },
    text: (s, d) => `Winter is coming to your wall before it comes to mine. There are captains here who would stand with you on the Long Night, and others who ask what the Watch has ever done for ${R(s, d).name}. Give me something to answer them with.`,
    options: [
      { label: 'A chest of silver', does: '−25 coin; likely an ally for the Long Night', need: has('coin', 25), then: (s, d) => { give(s, 'coin', -25); befriend(s, d.r, 26); return `Silver goes to ${R(s, d).name}, and a promise comes back.`; } },
      { label: 'The names of our dead', does: (s) => `2d10+${Math.min(8, s.fallen.length + s.warden.nights * 2)} against 14`, then: (s, d) => { const roll = check(s, Math.min(8, s.fallen.length + s.warden.nights * 2), 14); befriend(s, d.r, roll.ok ? 28 : 3); return [roll.ok ? `The names on the stair are read out in ${R(s, d).name}’s hall. The captains stand up.` : `The names on the stair are read out in ${R(s, d).name}’s hall, to polite silence.`, roll]; } },
      { label: 'Nothing. They know where we are', does: 'Pride', then: (s, d) => { befriend(s, d.r, -4); return `${R(s, d).name} is told where to find the Watch.`; } },
    ], silent: 2,
  },
  dream: {
    when: (s) => ([7, 8, 9].includes(dateOf(s.day).month) ? {} : null), unsigned: true,
    text: () => `Three of the night watch have had the same dream: a door in the snow, north of the wall, with a light under it. They drew it. The drawings are the same. The hinges are on our side.`,
    options: [
      { label: 'Go and look', does: 'A companion’s lore against 15: something found, or someone hurt', need: (s) => (s.heroes.some((h) => h.state === 'home') ? null : 'Nobody is home to go.'), then: (s) => {
        const h = s.heroes.filter((x) => x.state === 'home').sort((a, b) => b.lore - a.lore)[0], roll = check(s, h.lore, 15);
        if (roll.ok) { give(s, 'stores', 10); cheer(s, 2); return [`${h.name} finds the door, and behind it the winter stores of a Watch nobody remembers.`, roll]; }
        h.state = 'hurt'; h.until = s.day + 18; return [`${h.name} is found at the wall at dawn with frost on both hands, and will not speak of the door.`, roll];
      } },
      { label: 'Double the watch, burn the drawings', does: '−3 stores', need: has('stores', 3), then: (s) => { give(s, 'stores', -3); return 'The drawings are burned. The dream does not come again.'; } },
      { label: 'It is only a dream', does: 'Perhaps', then: (s) => { cheer(s, -1); return 'Nobody on the night watch talks about the dream.'; } },
    ], silent: 2,
  },
  feast: {
    when: (s) => (dateOf(s.day).season === 'summer' ? {} : null), unsigned: true,
    text: () => `From the kitchen. It is midsummer, there are strawberries, somebody has found a fiddle, and nobody here has laughed since the thaw. I could do something about that with eight from the stores.`,
    options: [
      { label: 'Do it properly', does: '−8 stores, +2 hope', need: has('stores', 8), then: (s) => { give(s, 'stores', -8); cheer(s, 2); return 'There is dancing at Emberwatch, some of it on the walls.'; } },
      { label: 'Strawberries only', does: '−2 stores', need: has('stores', 2), then: (s) => { give(s, 'stores', -2); if (chance(s, 0.5)) cheer(s, 1); return 'There are strawberries at Emberwatch.'; } },
      { label: 'Winter is coming', does: 'It always is', then: (s) => { cheer(s, -1); return 'There is no feast.'; } },
    ], silent: 2,
  },
  smith: {
    when: (s) => { const r = some(s, (x) => x.rel > -20); return r && { r: r.id }; },
    text: (s, d) => `Our forge has ten good spears more than it was paid for, and I have a brother who needs a quiet place to be for a while. Take both, or take the spears at market price, but do not ask me about my brother.`,
    options: [
      { label: 'Take both', does: '+10 spears; trouble may follow him', then: (s, d) => { give(s, 'garrison', 10); if (chance(s, 0.4)) { const o = some(s, (x) => x.id !== d.r); if (o) { befriend(s, o.id, -16); return `Ten spears and a quiet man come to Emberwatch. ${o.name} is looking for him.`; } } return 'Ten spears and a quiet man come to Emberwatch.'; } },
      { label: 'Only the spears', does: '−15 coin, +10 spears', need: has('coin', 15), then: (s) => { give(s, 'coin', -15); give(s, 'garrison', 10); return 'Ten good spears come up the road.'; } },
      { label: 'Neither', does: 'Nothing changes', then: (s, d) => `The smith of ${R(s, d).name} finds another buyer.` },
    ], silent: 2,
  },
};
const mediation = (s) => 2 + s.watch.build.rookery * 2 + Math.min(3, s.warden.nights) + (allies(s).length ? 1 : 0);

export function spawnRaven(s, only = null) {
  const waiting = new Set(s.ravens.map((r) => r.kind)), recent = s.lastRavens ?? [];
  const list = only ? [only] : Object.keys(KINDS).filter((k) => !KINDS[k].once && !waiting.has(k) && !recent.includes(k));
  for (let i = 0; i < 6 && list.length; i++) {
    const kind = pick(s, list), data = KINDS[kind].when(s);
    if (!data) continue;
    s.ravens.push({ id: s.nextId++, kind, data, day: s.day, until: s.day + 36 + 8 * s.watch.build.rookery, silent: KINDS[kind].silent });
    s.lastRavens = [kind, ...recent].slice(0, 5);
    return;
  }
}
const say = (x, s, d) => (typeof x === 'function' ? x(s, d) : x);
export const ravenOptions = (s, r) => KINDS[r.kind].options.map((o) => ({ label: o.label, does: say(o.does, s, r.data), blocked: o.need?.(s, r.data) ?? null }));
export function ravenView(s, r) {
  const k = KINDS[r.kind], realm = s.realms[r.data.r];
  return { id: r.id, realm: k.unsigned ? null : realm?.id ?? null, from: k.unsigned ? null : `${realm.ruler.name} of ${realm.name}`, text: k.text(s, r.data), options: ravenOptions(s, r), day: r.day, until: r.until, silent: r.silent };
}
export function answerRaven(s, r, i, late) {
  s.ravens = s.ravens.filter((x) => x !== r);
  const k = KINDS[r.kind];
  // The writer may be gone by now, or the war they wrote about over.
  if ((r.data.r && !s.realms[r.data.r].alive) || (r.data.o && !s.realms[r.data.o].alive) || (k.still && !k.still(s, r.data))) { log(s, 'raven', 'An answer goes out too late to matter.'); return; }
  const did = k.options[i].then(s, r.data), [text, roll] = Array.isArray(did) ? did : [did, null];
  log(s, 'raven', late ? `No answer is sent. ${text}` : text, { roll, realms: r.data.r && !k.unsigned ? [r.data.r] : [] });
}
export { strength };
