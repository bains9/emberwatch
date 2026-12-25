// Where the world is kept: with the server on a PC or, on the website, in this browser. The website's page says which.
import { browserWorld } from './browser.js';
import { RuleError } from '../engine/index.js';

const server = {
  website: false,
  async look(rev) {
    const r = await fetch(`api/world${rev === undefined ? '' : `?rev=${rev}`}`);
    if (r.status === 204) return null;
    if (r.status !== 200) throw new Error(`The server said ${r.status}`);
    return r.json();
  },
  async order(a) {
    const r = await fetch('api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a) }), b = await r.json();
    if (!r.ok) throw new RuleError(b.error);
    return b;
  },
};
export const home = document.documentElement.dataset.keeper === 'browser' ? browserWorld() : server;
