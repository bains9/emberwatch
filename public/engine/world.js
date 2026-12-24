// Makes a new world: a window of glass panes (a Voronoi diagram), five realms, the Waste in the north and the Watch between.
import { rand, int, pick, shuffle, chance } from './dice.js';

export const W = 1000, H = 640;
export const REALMS = {
  ruby: { device: 'diamond' }, cobalt: { device: 'ring' }, emerald: { device: 'chevron' }, amber: { device: 'square' }, violet: { device: 'triangle' },
};
export const TRAITS = ['bold', 'cautious', 'greedy', 'pious', 'cunning'];
const REALM_NAMES = [['Carrowmark', 'Carrow'], ['Vessaly', 'Vessal'], ['Orrinvale', 'Orrin'], ['Thornhold', 'Thorn'], ['Saltreach', 'Salt'], ['Ildermoor', 'Ilder'], ['Brannoch', 'Brannoch'], ['Kesseldown', 'Kessel']];
const A = ['Ash', 'Bram', 'Cold', 'Dun', 'Eller', 'Fen', 'Gar', 'Hollow', 'Iven', 'Kel', 'Lorn', 'Mar', 'Nether', 'Oster', 'Pell', 'Raven', 'Stone', 'Tarn', 'Under', 'Wether', 'Yar', 'Black', 'Swan', 'Thistle', 'Marl', 'Quill', 'Har', 'Sel'];
const B = ['ford', 'wick', 'mere', 'fell', 'stead', 'holt', 'garth', 'combe', 'ley', 'watch', 'bridge', 'barrow', 'march', 'den', 'moor', 'reach', 'cross', 'haven'];
const FIRST = ['Aldis', 'Berrin', 'Corwen', 'Dessa', 'Edric', 'Fenna', 'Garrow', 'Hesta', 'Ismay', 'Joran', 'Kestra', 'Loric', 'Maudry', 'Nerys', 'Osric', 'Perrin', 'Quenna', 'Rosk', 'Sabeth', 'Tamsin', 'Ulric', 'Vanya', 'Wystan', 'Ysolt', 'Brenna', 'Cadoc', 'Elowen', 'Hale', 'Ingrith', 'Teague'];
const LAST = ['Ashdown', 'Blackwater', 'Coldwell', 'Dray', 'Eastmere', 'Fallow', 'Greaves', 'Harrow', 'Kilbride', 'Longstride', 'Marsh', 'Nightingale', 'Orme', 'Pike', 'Quickthorn', 'Reeve', 'Sorrel', 'Thatcher', 'Underhill', 'Vane', 'Wren', 'Yarrow'];

export const personName = (s) => `${pick(s, FIRST)} ${pick(s, LAST)}`;
export const firstName = (s) => pick(s, FIRST);
export function placeName(s, used) {
  for (let i = 0; i < 60; i++) { const n = pick(s, A) + pick(s, B); if (!used.has(n)) { used.add(n); return n; } }
  const n = `New ${pick(s, A)}${pick(s, B)}`; used.add(n); return n;
}

/** The cell of point i: the window cut by the line halfway to every other point. Each edge remembers who is beyond it. */
function cellOf(pts, i) {
  const [x, y] = pts[i];
  let poly = [[0, 0, -1], [W, 0, -1], [W, H, -1], [0, H, -1]]; // each corner carries the neighbour along the edge that starts there
  for (let j = 0; j < pts.length; j++) {
    if (j === i) continue;
    const [u, v] = pts[j], mx = (x + u) / 2, my = (y + v) / 2, dx = u - x, dy = v - y;
    const side = (p) => (p[0] - mx) * dx + (p[1] - my) * dy;
    const out = [];
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length], sa = side(a), sb = side(b);
      if (sa <= 0) out.push(a);
      if ((sa <= 0) !== (sb <= 0)) {
        const t = sa / (sa - sb), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        out.push([...p, sa <= 0 ? j : a[2]]);
      }
    }
    poly = out;
  }
  return poly;
}

function makeCells(s) {
  const cols = 10, rows = 7, pts = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    pts.push([(c + 0.5 + (r % 2 ? 0.25 : -0.25) + (rand(s) - 0.5) * 0.5) * W / cols, (r + 0.5 + (rand(s) - 0.5) * 0.5) * H / rows]);
  }
  const phase = rand(s) * 6, used = new Set();
  return pts.map((p, i) => {
    const raw = cellOf(pts, i), nb = [];
    raw.forEach((a, k) => { const b = raw[(k + 1) % raw.length]; if (a[2] >= 0 && Math.hypot(a[0] - b[0], a[1] - b[1]) > 9) nb.push(a[2]); });
    const cx = raw.reduce((n, q) => n + q[0], 0) / raw.length, cy = raw.reduce((n, q) => n + q[1], 0) / raw.length;
    const row = Math.floor(i / cols), col = i % cols;
    // The sea takes the south, and bites into it unevenly.
    const sea = cy > H * (0.84 + 0.11 * Math.sin(cx / 130 + phase)) && row > 0;
    const waste = row === 0;
    return { id: i, name: sea ? null : placeName(s, used), x: Math.round(cx), y: Math.round(cy), sx: Math.round(p[0] * 10) / 10, sy: Math.round(p[1] * 10) / 10, row, col, nb, poly: raw.map((q) => [Math.round(q[0] * 10) / 10, Math.round(q[1] * 10) / 10]),
      kind: sea ? 'sea' : waste ? 'waste' : 'land', owner: sea ? null : waste ? 'dark' : null, value: int(s, 1, 3), troops: waste ? 3 : 0, fort: 0, cap: false, hit: -99 };
  });
}

function flood(cells, starts, ok) {
  const dist = new Map(starts.map((i) => [i, 0])), q = [...starts];
  while (q.length) { const i = q.shift(); for (const j of cells[i].nb) if (!dist.has(j) && ok(cells[j])) { dist.set(j, dist.get(i) + 1); q.push(j); } }
  return dist;
}

/** A companion of the Watch. */
export const CALLINGS = {
  sellsword: { blade: 4, craft: 1, lore: 0 }, ranger: { blade: 2, craft: 3, lore: 1 }, hedgewitch: { blade: 0, craft: 1, lore: 4 },
  scholar: { blade: 0, craft: 2, lore: 3 }, thief: { blade: 1, craft: 4, lore: 0 }, knight: { blade: 3, craft: 0, lore: 2 },
};
export const MANNERS = ['laughs too loudly', 'never sleeps before midnight', 'writes home every week', 'trusts nobody from the south', 'sings on the walls', 'owes money in three towns', 'keeps a tame crow', 'has not said why they came', 'mends everyone’s boots', 'counts the stars aloud', 'cheats at dice, badly', 'prays before every meal'];
export function newHero(s, calling = pick(s, Object.keys(CALLINGS))) {
  const names = new Set([...s.heroes, ...(s.fallen ?? [])].map((h) => h.name));
  let name = personName(s);
  for (let i = 0; i < 20 && names.has(name); i++) name = personName(s);
  const h = { id: s.nextId++, name, calling, manner: pick(s, MANNERS), level: 1, xp: 0, ...CALLINGS[calling], state: 'home', until: 0, deeds: 0, since: s.day };
  h[pick(s, ['blade', 'craft', 'lore'])] += 1;
  return h;
}

export function newWorld(seed, now) {
  for (let attempt = 0; ; attempt++) {
    const s = { v: 1, seed, rng: (seed + attempt * 7919) | 0, start: now, day: 0, nextId: 1, rev: 1, cells: [], realms: {}, wars: [], heroes: [], fallen: [], quests: [], ravens: [], log: [], age: 1, wardens: [] };
    s.cells = makeCells(s);
    const land = s.cells.filter((c) => c.kind === 'land');
    // The Watch stands under the Waste, near the middle.
    const watch = land.filter((c) => c.row === 1 && c.nb.some((j) => s.cells[j].kind === 'waste')).sort((a, b) => Math.abs(a.x - W / 2) - Math.abs(b.x - W / 2))[0];
    const reach = watch && flood(s.cells, [watch.id], (c) => c.kind === 'land');
    if (!watch || reach.size < 36) continue;
    for (const c of land) if (!reach.has(c.id)) { c.kind = 'sea'; c.owner = null; c.name = null; }
    Object.assign(watch, { owner: 'watch', cap: true, fort: 2, value: 0, name: 'Emberwatch' });
    // Capitals as far from each other as they can be.
    const caps = [], ids = Object.keys(REALMS), free = s.cells.filter((c) => c.kind === 'land' && c !== watch && !watch.nb.includes(c.id));
    while (caps.length < ids.length) {
      const far = (c) => Math.min(...[watch, ...caps].map((d) => Math.hypot(c.x - d.x, c.y - d.y)));
      caps.push(free.filter((c) => !caps.includes(c)).sort((a, b) => far(b) - far(a))[0]);
    }
    const names = shuffle(s, REALM_NAMES);
    shuffle(s, ids).forEach((id, i) => {
      s.realms[id] = { id, name: names[i][0], adj: names[i][1], gold: 6, rel: int(s, -10, 20), alive: true, ruler: newRuler(s), device: REALMS[id].device };
      caps[i].owner = id; caps[i].cap = true; caps[i].value = 5; caps[i].fort = 1;
    });
    let open = true;
    while (open) { // each realm grows a pane at a time
      open = false;
      for (const id of ids) {
        const next = s.cells.filter((c) => c.kind === 'land' && !c.owner && c.nb.some((j) => s.cells[j].owner === id));
        if (next.length) { pick(s, next).owner = id; open = true; }
      }
    }
    for (const c of s.cells) if (c.kind === 'land' && !c.owner) c.owner = pick(s, ids);
    for (const c of s.cells) if (s.realms[c.owner]) { c.troops = c.cap ? 6 : int(s, 1, 3); if (!c.cap && chance(s, 0.15)) c.fort = 1; }
    s.watch = newWatch(s);
    s.heroes = ['sellsword', 'ranger', 'hedgewitch'].map((k) => newHero(s, k));
    s.warden = { n: 1, since: 0, nights: 0 };
    return s;
  }
}
export function newRuler(s) { return { name: firstName(s), trait: pick(s, TRAITS), since: s.day, until: s.day + int(s, 400, 1600) }; }
export const newWatch = () => ({ coin: 60, stores: 24, hope: 2, garrison: 10, build: { walls: 1, hall: 1, infirmary: 0, rookery: 0, beacon: 1 }, work: null });
