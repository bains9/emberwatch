// A world and its clock: what the server does with the one on a PC, and the website with the one in a browser.
// `now` tells the time, and `keep` puts the world away after every change.
import { advance, act, beacon } from './index.js';
import { view, chronicleMd } from './view.js';

export function tend(s, { dayMs, now, keep }) {
  const catchUp = () => { if (advance(s, Math.floor((now() - s.start) / dayMs))) keep(s); return s; };
  return {
    catchUp,
    view: () => ({ ...view(catchUp()), dayMs, now: now() }),
    beacon: () => beacon(catchUp()),
    chronicle: () => chronicleMd(catchUp()),
    /** Carries out an order and returns what was written of it. A refused one throws, and changes nothing. */
    act(a) {
      catchUp();
      const before = structuredClone(s), from = s.log.length;
      try { act(s, a); } catch (e) { s = before; throw e; }
      keep(s);
      return s.log.slice(from);
    },
  };
}
