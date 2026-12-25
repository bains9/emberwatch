// The website: a world kept in the visitor's own browser, and the pages it is made of.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { browserWorld, QUICK_MS } from '../public/js/browser.js';
import { RuleError } from '../public/engine/index.js';
import { openWorld } from '../server.mjs';
import { buildSite } from '../tools/site.mjs';

const HOUR = 3_600_000, KEY = 'emberwatch.world';
function shelf(broken = false) {
  const m = new Map();
  return { m, getItem: (k) => { if (broken) throw new Error('no'); return m.get(k) ?? null; }, setItem: (k, v) => { if (broken) throw new Error('full'); m.set(k, v); } };
}
function visit({ box = shelf(), at = 1e12, seed = 9 } = {}) {
  const clock = { at }, open = () => browserWorld({ storage: () => box, now: () => clock.at, seed: () => seed });
  return { box, clock, open, home: open() };
}
test('nothing is kept until a world is begun, and then it is there on the next visit', () => {
  const { box, clock, home, open } = visit();
  assert.equal(home.look().begun, false); assert.equal(box.m.size, 0);
  home.begin(false); assert.equal(home.look().begun, true); assert.equal(home.look(home.look().rev), null, 'and nothing is drawn again for nothing');
  clock.at += 30 * HOUR; const w = open().look(); assert.equal(w.day, 30); assert.equal(w.quick, false); assert.equal(w.kept, true);
});
test('the same world goes the same way in a browser as on a PC', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-')), { clock, home } = visit(), pc = openWorld({ dir, seed: 9, now: () => clock.at });
  home.begin(false);
  for (const step of [{ type: 'train' }, null, { type: 'build', what: 'walls' }, null, { type: 'steward' }, null]) {
    if (step) { const a = home.order(step), b = pc.act(step); assert.deepEqual(a.news, b); } else clock.at += 50 * HOUR;
  }
  const { quick, begun, kept, ...mine } = home.look(); assert.deepEqual(mine, pc.view()); fs.rmSync(dir, { recursive: true });
});
test('an order the rules refuse says why and changes nothing', () => {
  const { box, home } = visit(); home.begin(false); home.look();
  const was = box.m.get(KEY); assert.throws(() => home.order({ type: 'nonsense' }), RuleError); assert.equal(box.m.get(KEY), was);
});
test('a quick world’s days pass only while somebody looks', () => {
  const { clock, home, open } = visit(); home.begin(true);
  for (let i = 0; i < 10; i++) { clock.at += QUICK_MS / 2; home.look(); }
  assert.equal(home.look().day, 5);
  clock.at += 8 * HOUR; assert.equal(home.look().day, 5, 'the page was hidden'); clock.at += QUICK_MS; assert.equal(home.look().day, 6);
  clock.at += 500 * HOUR; const back = open(); assert.equal(back.look().day, 6, 'the page was shut'); clock.at += QUICK_MS; assert.equal(back.look().day, 7);
});
test('a browser that keeps nothing still plays, and says so', () => {
  const { clock, home } = visit({ box: shelf(true) }); home.begin(false); clock.at += 5 * HOUR;
  assert.equal(home.look().day, 5); assert.equal(home.look().kept, false);
  const n = home.look().watch.garrison; home.order({ type: 'train' }); assert.equal(home.look().watch.garrison, n + 5);
});
test('a world that can’t be read is never written over: it is put aside', () => {
  const { box, home } = visit(); box.m.set(KEY, '{"half');
  const w = home.look(); assert.equal(w.begun, false); assert.equal(w.unread, true); assert.equal(box.m.get(KEY), '{"half'); assert.equal(home.copy(), '{"half');
  assert.throws(() => home.order({ type: 'train' })); assert.equal(box.m.get(KEY), '{"half');
  home.begin(false); assert.equal(home.look().begun, true); assert.ok([...box.m.values()].includes('{"half'));
});
test('a saved copy opens again, here or on a PC, and anything else is refused', () => {
  const a = visit(); a.home.begin(true); for (let i = 0; i < 40; i++) { a.clock.at += QUICK_MS; a.home.look(); }
  const text = a.home.copy(), b = visit({ at: a.clock.at + 90 * HOUR, seed: 4 }); b.home.begin(false); b.home.open(text);
  assert.equal(b.home.look().day, 40); assert.deepEqual(b.home.look().cells, a.home.look().cells);
  const was = b.box.m.get(KEY);
  for (const bad of ['', 'hello', '{}', 'null', '[]', '{"cells":[],"day":1}', JSON.stringify({ ...JSON.parse(text), watch: 7 })]) assert.throws(() => b.home.open(bad), RuleError, bad.slice(0, 20));
  assert.equal(b.box.m.get(KEY), was);
  b.home.open(JSON.stringify({ ...JSON.parse(text), quick: false, start: -1e300 })); assert.equal(b.home.look().day, 40, 'a clock gone wrong is set right');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-')); fs.writeFileSync(path.join(dir, 'world.json'), text);
  let at = 5e12; const pc = openWorld({ dir, now: () => at }); assert.equal(pc.view().day, 40); at += 2 * HOUR; assert.equal(pc.view().day, 42, 'at the PC’s own pace'); fs.rmSync(dir, { recursive: true });
});
test('the website is whole, works from any address, and says it keeps worlds in the browser', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ember-site-')); buildSite(out);
  const files = fs.readdirSync(out, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => fs.statSync(path.join(out, f)).isFile());
  const read = (f) => fs.readFileSync(path.join(out, f), 'utf8'), there = (from, to) => assert.ok(files.includes(path.posix.normalize(path.posix.join(path.posix.dirname(from), to))), `${from} asks for ${to}`);
  assert.match(read('index.html'), /<html [^>]*data-keeper="browser"/); assert.match(read('index.html'), /Content-Security-Policy/);
  assert.doesNotMatch(fs.readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), /data-keeper/, 'the PC version asks its server');
  for (const f of files.filter((x) => x.endsWith('.js'))) for (const [, to] of read(f).matchAll(/from '([^']+)'/g)) { assert.match(to, /^\./, `${f}: ${to}`); there(f, to); }
  for (const [, to] of read('app.css').matchAll(/url\("([^"]+)"\)/g)) there('app.css', to);
  for (const [, to] of read('index.html').matchAll(/(?:href|src)="([^"#:]+)"/g)) if (to !== 'api/chronicle.md') there('index.html', to);
  assert.ok(!files.some((f) => /world\.json|keys|window|\.mjs$/.test(f)), files.join(' ')); fs.rmSync(out, { recursive: true });
});
