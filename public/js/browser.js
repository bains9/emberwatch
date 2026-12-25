// The website's world: kept in the visitor's own browser, with no server behind it. The PC version's world.json is the
// same thing, so a copy can go either way. Every tab reads it afresh each time, so two of them can't disagree.
import { newWorld } from '../engine/world.js';
import { opening, advance, RuleError } from '../engine/index.js';
import { DAY_MS } from '../engine/calendar.js';
import { tend } from '../engine/keeper.js';
import { view } from '../engine/view.js';

/** A quick world's day. The Long Night comes on day 252, so in 42 minutes. */
export const QUICK_MS = 10_000;
const KEY = 'emberwatch.world', ASIDE = 'emberwatch.unread', AWAY = 30_000;
const NOT_ONE = 'That file isn’t an Emberwatch world. Nothing was changed.';

function parse(text) {
  const s = JSON.parse(text);
  if (!s || !Number.isInteger(s.day) || !Number.isFinite(s.start) || !Array.isArray(s.cells) || !Array.isArray(s.log) || typeof s.watch !== 'object') throw new Error('not a world');
  return s;
}
/** `storage` is asked for each time, because a browser that forbids it refuses even that. */
export function browserWorld({ storage = () => localStorage, now = Date.now, seed = () => 1 + crypto.getRandomValues(new Uint32Array(1))[0] % (2 ** 31 - 2) } = {}) {
  let memory = null, draft = null, seen = null, told = false; // `memory`: the world, where the browser won't keep it
  const read = () => { if (memory !== null) return memory; try { return storage().getItem(KEY); } catch { return null; } };
  const write = (s) => { const text = JSON.stringify(s); try { storage().setItem(KEY, text); memory = null; } catch { memory = text; } };
  const pace = (s) => (s.quick ? QUICK_MS : DAY_MS), setClock = (s) => { s.start = now() - s.day * pace(s); };
  const unseen = () => { if (!draft) { draft = newWorld(seed(), now()); opening(draft); } return draft; };
  function world() {
    const s = parse(read()), t = now();
    if (s.quick && (seen === null || t - seen > AWAY || t < seen)) { setClock(s); write(s); } // its days pass only while somebody looks
    seen = t;
    return tend(s, { dayMs: pace(s), now, keep: write });
  }
  const show = () => { const w = world(); return { ...w.view(), quick: !!parse(read()).quick, begun: true, kept: memory === null }; };
  return {
    website: true,
    /** What there is to see, or null when nothing changed since `rev`. Before a world is begun, the one that is waiting. */
    look(rev) {
      const text = read(); let v;
      try { v = text === null ? null : show(); } catch (e) { if (!told) console.error(e); told = true; }
      v ??= { ...view(unseen()), dayMs: DAY_MS, now: now(), quick: false, begun: false, unread: text !== null, kept: true };
      return v.rev === rev ? null : v;
    },
    order(a) { const news = world().act(a); return { news, world: show() }; },
    chronicle: () => world().chronicle(),
    copy: read,
    begin(quick) {
      const s = unseen(), old = read();
      if (old !== null) { try { parse(old); } catch { storage().setItem(ASIDE, old); } }
      if (quick) s.quick = true;
      setClock(s); write(s); draft = null; seen = now();
    },
    open(text) {
      let s;
      try { s = parse(text); const trial = structuredClone(s); advance(trial, trial.day + 1); view(trial); } catch { throw new RuleError(NOT_ONE); }
      const missed = (now() - s.start) / pace(s) - s.day;
      if (s.quick || !(missed >= 0 && missed < 100_000)) setClock(s);
      write(s); draft = null; seen = now();
    },
  };
}
