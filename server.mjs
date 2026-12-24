// Emberwatch's server: keeps one world in data/world.json, lets its days pass, and serves the screens.
//   node server.mjs          this PC only, http://localhost:4870
//   node server.mjs --lan    the home network too, with the keys it prints
//   node server.mjs --new    puts the present world away (nothing is deleted) and begins another
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { newWorld } from './public/engine/world.js';
import { opening, advance, act, beacon, RuleError } from './public/engine/index.js';
import { DAY_MS } from './public/engine/calendar.js';
import { view, chronicleMd } from './public/engine/view.js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), PUBLIC = path.join(HERE, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

/** Written beside the file first and then moved over it, so a power cut can't leave half a world. */
function save(file, text) { fs.writeFileSync(`${file}.tmp`, text); fs.renameSync(`${file}.tmp`, file); }

/** The world and its file. `dayMs` and `now` are for trying things out quickly. */
export function openWorld({ dir, dayMs = DAY_MS, now = Date.now, seed = randomInt(1, 2 ** 31) }) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'world.json');
  let s;
  if (fs.existsSync(file)) s = JSON.parse(fs.readFileSync(file, 'utf8')); // a file that can't be read stops the server: never begin again over it
  else { s = newWorld(seed, now()); opening(s); save(file, JSON.stringify(s)); }
  const keep = () => {
    save(file, JSON.stringify(s));
    const copy = path.join(dir, `backup-${['a', 'b', 'c'][Math.floor(s.day / 24) % 3]}.json`), marked = s.day - s.day % 24;
    if (s.copied !== marked) { s.copied = marked; save(copy, JSON.stringify(s)); }
  };
  const catchUp = () => { if (advance(s, Math.floor((now() - s.start) / dayMs))) keep(); return s; };
  return {
    catchUp,
    view: () => ({ ...view(catchUp()), dayMs, now: now() }),
    beacon: () => beacon(catchUp()),
    chronicle: () => chronicleMd(catchUp()),
    act(a) {
      catchUp();
      const before = structuredClone(s), from = s.log.length;
      try { act(s, a); } catch (e) { s = before; throw e; }
      keep();
      return s.log.slice(from);
    },
  };
}
export function putAway(dir) {
  const file = path.join(dir, 'world.json');
  if (!fs.existsSync(file)) return null;
  const to = path.join(dir, `world-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.renameSync(file, to);
  return to;
}
function keysOf(dir) {
  const file = path.join(dir, 'keys.json');
  if (!fs.existsSync(file)) { fs.mkdirSync(dir, { recursive: true }); save(file, JSON.stringify({ play: randomBytes(18).toString('base64url'), look: randomBytes(18).toString('base64url') })); }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
const same = (a, b) => typeof a === 'string' && a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function makeServer(world, keys, lan) {
  const local = (req) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');
  /** 'play' for the Warden, 'look' for a screen that only watches, null for neither. */
  const right = (req, url) => {
    if (local(req)) return 'play';
    if (!lan) return null;
    const cookie = /(?:^|; )ember=([\w-]+)/.exec(req.headers.cookie ?? '')?.[1], given = [req.headers['x-ember-key'], url.searchParams.get('key'), cookie];
    return given.some((k) => k && same(k, keys.play)) ? 'play' : given.some((k) => k && same(k, keys.look)) ? 'look' : null;
  };
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://ember'), who = right(req, url);
    const send = (code, body, type = 'application/json; charset=utf-8', more = {}) => {
      res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', ...more });
      res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
    };
    const csp = (frames) => ({ 'Content-Security-Policy': `default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors ${frames}` });
    try {
      if (req.method === 'POST' && url.pathname === '/api/act') {
        if (who !== 'play') return send(403, { error: 'This screen can only watch.' });
        // Another site's page can't send this type without asking first, and is never told yes.
        const origin = req.headers.origin;
        if (!/^application\/json/.test(req.headers['content-type'] ?? '') || (origin && new URL(origin).host !== req.headers.host)) return send(403, { error: 'Not from here.' });
        let body = '';
        req.on('data', (d) => { body += d; if (body.length > 4096) req.destroy(); });
        req.on('end', () => {
          try { const news = world.act(JSON.parse(body)); send(200, { news, world: world.view() }); }
          catch (e) {
            if (e instanceof RuleError) return send(409, { error: e.message });
            if (e instanceof SyntaxError) return send(400, { error: 'That order couldn’t be read.' });
            console.error(e); send(500, { error: 'Something went wrong, and nothing was changed.' });
          }
        });
        return;
      }
      if (req.method !== 'GET') return send(405, { error: 'No.' });
      if (url.pathname.startsWith('/api/')) {
        if (!who) return send(403, { error: 'A key is needed from here.' });
        if (url.pathname === '/api/world') { const v = world.view(); return url.searchParams.get('rev') === String(v.rev) ? send(204, '') : send(200, v); }
        if (url.pathname === '/api/beacon') return send(200, world.beacon());
        if (url.pathname === '/api/chronicle.md') return send(200, world.chronicle(), 'text/markdown; charset=utf-8', { 'Content-Disposition': 'attachment; filename="Emberwatch chronicle.md"' });
        return send(404, { error: 'Nothing here.' });
      }
      if (url.pathname === '/') {
        if (who !== 'play') return send(403, 'Emberwatch needs its key from this device. Open the address the server printed.', 'text/plain; charset=utf-8');
        if (url.searchParams.has('key')) return send(303, '', 'text/plain', { Location: '/', ...(!local(req) && { 'Set-Cookie': `ember=${keys.play}; Path=/; HttpOnly; SameSite=Strict; Max-Age=31536000` }) });
        return send(200, fs.readFileSync(path.join(PUBLIC, 'index.html')), TYPES['.html'], csp("'none'"));
      }
      if (url.pathname === '/window') {
        if (!who) return send(403, 'This window needs its key.', 'text/plain; charset=utf-8');
        return send(200, fs.readFileSync(path.join(PUBLIC, 'window.html')), TYPES['.html'], csp('*')); // Home Assistant may frame it: there is nothing on it to press
      }
      const file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
      if (!file.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(file)] || !fs.existsSync(file)) return send(404, 'Nothing here.', 'text/plain; charset=utf-8');
      return send(200, fs.readFileSync(file), TYPES[path.extname(file)], path.extname(file) === '.woff2' ? { 'Cache-Control': 'max-age=31536000' } : {});
    } catch (e) { console.error(e); if (!res.headersSent) send(500, { error: 'Something went wrong.' }); }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = process.env.EMBERWATCH_DATA ?? path.join(HERE, 'data'), port = Number(process.env.PORT ?? 4870), lan = process.argv.includes('--lan');
  if (process.argv.includes('--new')) { const to = putAway(dir); if (to) console.log(`The old world is kept in ${to}`); }
  const world = openWorld({ dir, dayMs: Number(process.env.EMBERWATCH_DAY_MS) || DAY_MS }), keys = keysOf(dir);
  world.catchUp();
  setInterval(() => { try { world.catchUp(); } catch (e) { console.error(e); } }, 60_000);
  makeServer(world, keys, lan).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
    console.log(`Emberwatch: http://localhost:${port}\nThe window alone: http://localhost:${port}/window`);
    if (lan) console.log(`\nFrom the home network, with this PC's address in place of THIS-PC:\n  play:   http://THIS-PC:${port}/?key=${keys.play}\n  window: http://THIS-PC:${port}/window?key=${keys.look}\n  beacon: http://THIS-PC:${port}/api/beacon?key=${keys.look}`);
  });
}
