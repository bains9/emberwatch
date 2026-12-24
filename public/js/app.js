// The Warden's screen.
import { drawWindow, lightAt, cellAt, device, GLASS, EDGE, FULL_W, FULL_H } from './glass.js';
import { questBonus, SKILLS } from '/engine/quests.js';
import { odds } from '/engine/dice.js';
import { h, svg, dice, hourNow } from './ui.js';

const $ = (id) => document.getElementById(id), pct = (p) => `${Math.round(p * 100)}%`, plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
let w = null, tab = null, picked = null, busy = false, tipFor = null;
const chosen = new Map(); // quest id -> the companions ticked for it

/** When a day of the world comes, on the clock here. */
function when(day) {
  const at = new Date(w.start + day * w.dayMs), now = new Date(), days = Math.round((new Date(at).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 864e5);
  const time = at.toLocaleTimeString('en-CA', { hour: 'numeric', minute: '2-digit' }).replace(/\s?([ap])\.m\.$/i, (_, x) => ` ${x.toUpperCase()}M`);
  return days <= 0 ? `today, ${time}` : days === 1 ? `tomorrow, ${time}` : `${at.toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric' })}, ${time}`;
}
const realm = (id) => w.realms.find((r) => r.id === id);
function badge(id) {
  const c = h('canvas', { class: 'badge', width: 44, height: 44, 'aria-hidden': 'true' }), g = c.getContext('2d'), [a, b, l] = GLASS[id];
  g.fillStyle = `hsl(${a} ${b}% ${l}%)`; g.beginPath(); g.arc(22, 22, 21, 0, 7); g.fill(); g.fillStyle = g.strokeStyle = '#fbf5e4'; device(g, realm(id).device, 22, 22, 13);
  return c;
}

async function order(action) {
  if (busy) return;
  busy = true; document.body.classList.add('busy');
  try {
    const r = await fetch('/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action) }), b = await r.json();
    if (!r.ok) { say([h('p', {}, b.error)]); await look(); return; }
    w = b.world; say(b.news.length ? b.news.map((e) => h('p', {}, e.roll && dice(e.roll), ' ', e.t)) : [h('p', {}, action.type === 'train' ? 'Five more spears for the wall.' : 'Done.')]); render();
  } catch { say([h('p', {}, 'Emberwatch can’t be reached. Is its server running? Nothing was sent.')]); } finally { busy = false; document.body.classList.remove('busy'); }
}
let sayTimer;
function say(kids) { if (!kids.length) return; $('say').replaceChildren(...kids); $('say').classList.add('up'); clearTimeout(sayTimer); sayTimer = setTimeout(() => $('say').classList.remove('up'), 5000 + kids.length * 2000); }

// ---- the desk ----
const TABS = {
  ravens: { name: 'Ravens', n: () => w.ravens.length, draw: ravens }, quests: { name: 'Quests', n: () => w.quests.filter((q) => !q.party).length, draw: quests },
  keep: { name: 'The keep', draw: keep }, realms: { name: 'Realms', draw: realms },
};
function ravens() {
  if (!w.ravens.length) return [h('p', { class: 'none' }, 'No letters waiting. The rookery window is open. Two or three birds come on most days.')];
  return w.ravens.map((r) => h('article', { class: 'letter' },
    h('h3', {}, r.realm && badge(r.realm), r.from ?? 'Unsigned'),
    h('p', { class: 'text' }, r.text),
    h('div', { class: 'answers' }, r.options.map((o, i) => h('button', { disabled: !!o.blocked, onclick: () => order({ type: 'answer', id: r.id, option: i }) }, h('b', {}, o.label), h('span', {}, o.blocked ?? o.does)))),
    h('p', { class: 'small' }, `The bird waits until ${when(r.until)}. Silence will be taken as “${r.options[r.silent].label}”.`)));
}
function quests() {
  const open = w.quests.filter((q) => !q.party), out = w.quests.filter((q) => q.party), home = w.heroes.filter((x) => x.state === 'home'), kids = [];
  for (const q of open) {
    const set = chosen.get(q.id) ?? chosen.set(q.id, new Set()).get(q.id);
    for (const id of set) if (!home.some((x) => x.id === id)) set.delete(id);
    const party = home.filter((x) => set.has(x.id)), bonus = questBonus(q, party), late = w.date.toNight && q.days >= w.date.toNight;
    kids.push(h('article', { class: 'quest', id: `quest-${q.id}` },
      h('h3', {}, q.title), h('p', { class: 'text' }, q.text),
      h('p', { class: 'facts' }, h('b', {}, SKILLS[q.skill]), ` against ${q.target}. ${plural(q.days, 'day')} there and back. ${q.coin} coin. ${q.risk > 1.25 ? 'Very dangerous.' : q.risk < 0.85 ? 'Not very dangerous.' : 'Dangerous.'}`),
      home.length ? h('div', { class: 'party', role: 'group', 'aria-label': `Who goes: ${q.title}` }, home.map((x) => h('button', { class: 'who', 'data-focus': `${q.id}-${x.id}`, 'aria-pressed': String(set.has(x.id)), disabled: !set.has(x.id) && set.size >= 3, onclick: () => { set.has(x.id) ? set.delete(x.id) : set.add(x.id); panel(); } }, x.name.split(' ')[0], h('span', {}, `${SKILLS[q.skill].toLowerCase()} ${x[q.skill]}`)))) : h('p', { class: 'small' }, 'Nobody is home to send.'),
      h('div', { class: 'go' }, h('button', { class: 'main', disabled: !party.length, onclick: () => { order({ type: 'send', id: q.id, heroes: [...set] }); } }, party.length ? `Send ${party.length === 1 ? 'one' : party.length === 2 ? 'two' : 'three'}` : 'Choose who goes'),
        party.length > 0 && h('p', {}, h('b', { class: 'odds' }, pct(odds(bonus, q.target))), ` with 2d10+${bonus}. Back ${when(w.day + q.days)}.${late ? ' They would miss the Long Night.' : ''}`)),
      h('p', { class: 'small' }, `Open until ${when(q.until)}.`)));
  }
  if (!open.length) kids.push(h('p', { class: 'none' }, 'Nothing is asked of the Watch just now. That never lasts.'));
  if (out.length) kids.push(h('h3', { class: 'part' }, 'On the road'), h('ul', { class: 'plain' }, out.map((q) => h('li', {}, h('b', {}, q.party.map((i) => w.heroes.find((x) => x.id === i)?.name.split(' ')[0]).filter(Boolean).join(', ')), ` ${q.title[0].toLowerCase()}${q.title.slice(1)}. ${pct(odds(q.bonus, q.target))}. Back ${when(q.back)}.`))));
  return kids;
}
function keep() {
  const k = w.watch, n = w.night, m = k.monthly;
  return [
    h('section', {}, h('h3', {}, n.days ? `The Long Night, ${when(w.day + n.days)}` : 'The Long Night is tonight'),
      h('p', { class: 'text' }, h('b', { class: 'odds' }, pct(n.hold)), ` to hold as things stand. Three watches are rolled, 2d10+${n.bonus} against ${n.target}, and two of them must hold.`),
      h('ul', { class: 'sum' }, n.parts.map(([name, v]) => h('li', {}, h('span', {}, name), h('b', {}, v < 0 ? `−${-v}` : `+${v}`)))),
      n.dark > 1 && h('p', { class: 'small' }, `The Dark holds ${n.dark} lands below the Waste. Every two of them make the night harder by one.`)),
    h('section', {}, h('h3', {}, 'Companions'), h('ul', { class: 'heroes' }, w.heroes.map((x) => h('li', {}, h('div', {}, h('b', {}, x.name), h('span', {}, ` ${x.calling}, level ${x.level}`), h('p', { class: 'small' }, `${x.manner[0].toUpperCase()}${x.manner.slice(1)}. ${x.state === 'home' ? 'At home.' : x.state === 'hurt' ? `Wounded until ${when(x.until)}.` : `Back ${when(x.until)}.`}`)),
      h('dl', {}, ['blade', 'craft', 'lore'].map((q) => h('div', {}, h('dt', {}, q), h('dd', {}, String(x[q])))))))),
      h('button', { disabled: w.heroes.length >= k.room || k.coin < w.prices.hire, onclick: () => order({ type: 'hire' }) }, h('b', {}, 'Send for another companion'), h('span', {}, w.heroes.length >= k.room ? `The hall sleeps ${k.room}. A bigger hall would help.` : `${w.prices.hire} coin. You don’t choose who comes.`))),
    h('section', {}, h('h3', {}, 'Works'),
      k.work && h('p', { class: 'text' }, `The masons are at the ${w.watch.works.find((x) => x.k === k.work.k).name.toLowerCase()} until ${when(k.work.until)}.`),
      h('div', { class: 'works' }, k.works.map((x) => h('button', { disabled: !!k.work || x.max || k.coin < x.cost, onclick: () => order({ type: 'build', what: x.k }) }, h('b', {}, x.name, h('i', { class: 'level', role: 'img', 'aria-label': `level ${x.level} of 5` }, [1, 2, 3, 4, 5].map((i) => h('i', { class: i <= x.level ? 'on' : '' })))), h('span', {}, `${x.gives[0].toUpperCase()}${x.gives.slice(1)}. ${x.max ? 'Finished.' : `${x.cost} coin, ${x.days} days.`}`)))),
      h('button', { disabled: k.coin < w.prices.train || k.garrison >= 40, onclick: () => order({ type: 'train' }) }, h('b', {}, 'Train five spears'), h('span', {}, k.garrison >= 40 ? 'Forty is all the walls have room for.' : `${w.prices.train} coin. Every five add 1 to the Long Night, and eat 1 of the stores a month.`))),
    h('section', {}, h('h3', {}, 'Going away?'), h('p', { class: 'text' }, 'The steward builds walls and the beacon, and trains spears before the Long Night. He answers no letters and sends nobody out.'),
      h('button', { onclick: () => order({ type: 'steward' }) }, h('b', {}, k.steward ? 'Take the keys back' : 'Leave the keys with the steward'), h('span', {}, k.steward ? 'He has them now. Any other order takes them back too.' : 'For a holiday, or a busy week.'))),
    h('p', { class: 'small' }, `Each month: ${m.coin} coin comes in; ${m.stores} stores come in this season, and ${m.eats} are eaten.`),
    w.fallen.length > 0 && h('section', {}, h('h3', {}, 'The names on the stair'), h('ul', { class: 'plain' }, w.fallen.toReversed().map((f) => h('li', {}, h('b', {}, f.name), `, ${f.calling}, level ${f.level}, ${f.how}.`)))),
  ];
}
const feel = (n) => (n >= 40 ? 'Will stand with you on the Long Night' : n >= 15 ? 'Friendly' : n > -15 ? 'Civil' : n > -40 ? 'Cold' : 'Hostile');
function realms() {
  return w.realms.map((r) => {
    const wars = w.wars.filter((x) => x.a === r.id || x.b === r.id);
    if (!r.alive) return h('article', { class: 'realm gone' }, h('h3', {}, badge(r.id), r.name), h('p', { class: 'text' }, 'Fallen. Its banner is in somebody’s attic.'));
    return h('article', { class: 'realm' }, h('h3', {}, badge(r.id), r.name),
      h('p', { class: 'text' }, `${r.ruler.name}, called ${r.ruler.trait}. ${plural(r.land, 'land')}, ${plural(r.troops, 'company', 'companies')}.${wars.map((x) => ` At war with ${realm(x.a === r.id ? x.b : x.a).name} over ${x.why}.`).join('')}`),
      h('div', { class: 'regard' }, h('div', { class: 'scale', role: 'img', 'aria-label': `Regard ${r.rel} of 100` }, h('i', { style: `left:${(r.rel + 100) / 2}%` })), h('span', {}, `${feel(r.rel)} (${r.rel > 0 ? '+' : r.rel < 0 ? '−' : ''}${Math.abs(r.rel)})`)),
      h('button', { disabled: !r.canGift || w.watch.coin < w.prices.gift, onclick: () => order({ type: 'gift', realm: r.id }) }, h('b', {}, 'Send gifts'), h('span', {}, r.canGift ? `${w.prices.gift} coin, +10 regard` : 'They had some this month')));
  });
}
function panel() {
  const focus = document.activeElement?.dataset?.focus;
  $('panel').replaceChildren(...(w.dark ? [h('p', { class: 'none' }, `Emberwatch is dark. A new Warden reaches it ${when(w.dark)}, and the stones will still be there.`)] : TABS[tab].draw()).filter(Boolean));
  if (focus) document.querySelector(`[data-focus="${focus}"]`)?.focus();
}
function go(t, focus) { tab = t; $('panel').scrollTop = 0; desk(); if (focus) $(`tab-${t}`).focus(); }
function desk() {
  const names = Object.keys(TABS), k = w.watch;
  $('purse').replaceChildren(...[['Coin', k.coin], ['Stores', k.stores], ['Spears', k.garrison], ['Hope', ['despair', 'dread', 'grim', 'low', 'steady', 'good', 'high', 'very high', 'shining'][k.hope + 4]]].map(([a, b]) => h('p', {}, h('span', {}, a), h('b', {}, String(b)))));
  $('tabs').replaceChildren(...names.map((t) => { const n = TABS[t].n?.(); return h('button', { role: 'tab', id: `tab-${t}`, 'aria-selected': String(t === tab), 'aria-controls': 'panel', tabindex: t === tab ? 0 : -1, onclick: () => go(t, true), onkeydown: (e) => { const i = names.indexOf(t) + ({ ArrowRight: 1, ArrowLeft: -1 }[e.key] ?? NaN); if (!Number.isNaN(i)) go(names[(i + names.length) % names.length], true); } }, TABS[t].name, n ? h('b', { 'aria-label': `${n} waiting` }, String(n)) : null); }));
  $('panel').setAttribute('aria-labelledby', `tab-${tab}`);
  panel();
}

// ---- the window ----
function glass() {
  const hour = hourNow(), box = $('map').parentElement.getBoundingClientRect(), scale = Math.max(0.6, Math.min(2, box.width / FULL_W * Math.min(2, devicePixelRatio)));
  document.documentElement.dataset.light = lightAt(hour).night ? 'night' : 'day';
  drawWindow($('map'), w, { hour, scale, pick: picked }); drawWindow($('spill'), w, { hour, scale: 0.1 });
}
function marks() {
  $('marks').replaceChildren(...w.quests.map((q) => { const c = w.cells[q.cell]; return h('button', { class: q.party ? 'mark away' : 'mark', style: `left:${(c.x + EDGE + (c.cap ? (c.x > 900 ? -42 : 42) : 0)) / FULL_W * 100}%;top:${(c.y + EDGE - (c.cap ? 14 : 4)) / FULL_H * 100}%`, 'aria-label': `${q.party ? 'On the road' : 'Quest'}: ${q.title}`, title: q.title, onclick: () => { go('quests'); document.getElementById(`quest-${q.id}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); } }, svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, svg('path', { d: q.party ? 'M5 19c4-9 10-9 14-14M19 5h-6M19 5v6' : 'M12 5v9M12 18v.5' }))); }));
}
function tip(c) {
  if (c?.id === tipFor) return;
  tipFor = c?.id;
  const t = $('tip'); t.hidden = !c || c.kind === 'sea';
  if (t.hidden) return;
  const r = realm(c.owner);
  t.replaceChildren(h('b', {}, c.name), h('span', {}, c.owner === 'watch' ? 'The Watch' : c.kind === 'waste' ? 'The Waste, where nobody lives' : c.owner === 'dark' ? 'Lost to the Dark' : `${c.cap ? 'Seat of ' : ''}${r.name}. ${plural(c.troops, 'company', 'companies')}${c.fort ? `, ${plural(c.fort, 'fort')}` : ''}`));
  t.style.left = `${Math.max(12, Math.min(88, (c.x + EDGE) / FULL_W * 100))}%`; t.style.top = `${(Math.min(...c.poly.map((p) => p[1])) + EDGE) / FULL_H * 100}%`;
}
const under = (e) => { const b = $('map').getBoundingClientRect(); return cellAt(w, (e.clientX - b.left) / b.width * FULL_W - EDGE, (e.clientY - b.top) / b.height * FULL_H - EDGE); };
$('map').addEventListener('pointermove', (e) => { if (w && e.pointerType === 'mouse') tip(under(e)); });
$('map').addEventListener('pointerleave', () => { tipFor = null; $('tip').hidden = true; });
$('map').addEventListener('click', (e) => { if (!w) return; const c = under(e); picked = c && c.kind !== 'sea' && c.id !== picked ? c.id : null; glass(); tip(c); chronicle(); });

// ---- the chronicle ----
function chronicle() {
  const c = picked == null ? null : w.cells[picked], of = c && realm(c.owner), only = $('bigonly').checked;
  const list = w.log.filter((e) => (!only || e.big) && (!c || e.c === c.id || (of && e.r?.includes(of.id)))).slice(-70).sort((a, b) => b.d - a.d), kids = []; // the newest day first, and each day told in order
  if (c) kids.push(h('p', { class: 'text' }, `${of ? `What the chronicle says lately of ${c.name} and ${of.name}. ` : `What the chronicle says lately of ${c.name}. `}`, h('button', { class: 'link', onclick: () => { picked = null; glass(); chronicle(); } }, 'Show everything')));
  if (!list.length) kids.push(h('p', { class: 'none' }, 'Nothing written yet.'));
  let day = null, ul = null;
  for (const e of list) {
    if (e.d !== day) { day = e.d; ul = h('ul'); kids.push(h('div', { class: 'day' }, h('h3', { title: when(e.d) }, dayName(e.d)), ul)); }
    ul.append(h('li', { class: e.big ? 'big' : '' }, e.t, e.roll && dice(e.roll)));
  }
  $('log').replaceChildren(...kids);
}
const MONTHS = ['Thaw', 'Seedmoon', 'Blossom', 'Highsun', 'Haymoon', 'Emberday', 'Harvest', 'Rustleaf', 'Mistfall', 'Firstfrost', 'Longnight', 'Wolfmoon'];
const dayName = (d) => `${d % 24 + 1} ${MONTHS[Math.floor(d % 288 / 24)]}`;
$('bigonly').addEventListener('change', chronicle);

function render() {
  const n = w.night;
  document.title = w.ravens.length ? `(${w.ravens.length}) Emberwatch` : 'Emberwatch';
  $('date').textContent = `${w.date.text}. Warden ${w.warden.n}, ${w.warden.nights ? `${plural(w.warden.nights, 'Long Night')} held` : 'no Long Night held yet'}.`;
  $('night').textContent = w.dark ? 'The beacon is out.' : n.days ? `Long Night in ${plural(n.days, 'day')}, ${pct(n.hold)} to hold` : `The Long Night, ${pct(n.hold)} to hold`;
  $('key').textContent = 'Thick lead is a border. A small square is a fort. Cracked glass is a fight in the last few hours. The top edge counts the days of the month and the bottom edge the months.';
  $('map').setAttribute('aria-label', `The world as a stained-glass window. ${w.realms.filter((r) => r.alive).map((r) => `${r.name} holds ${plural(r.land, 'land')}`).join('; ')}.`);
  tab ??= w.ravens.length ? 'ravens' : w.quests.length ? 'quests' : 'keep';
  glass(); marks(); desk(); chronicle();
}
async function look() {
  try {
    const r = await fetch(`/api/world${w ? `?rev=${w.rev}` : ''}`);
    if (r.status === 200) { w = await r.json(); render(); } else if (r.status !== 204) throw new Error();
    document.body.classList.remove('lost');
  } catch { if (!document.body.classList.contains('lost')) say([h('p', {}, 'Emberwatch can’t be reached. Is its server running? This page keeps trying.')]); document.body.classList.add('lost'); }
}
let sized; addEventListener('resize', () => { clearTimeout(sized); sized = setTimeout(() => w && glass(), 120); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
setInterval(() => { if (!document.hidden) look(); }, 20_000); setInterval(() => { if (w && !document.hidden) glass(); }, 600_000);
document.fonts.load('600 20px "Grenze Gotisch"').finally(look);
