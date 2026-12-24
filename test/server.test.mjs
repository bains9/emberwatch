import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { openWorld, makeServer, putAway } from '../server.mjs';

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ember-'));
const keys = { play: 'p'.repeat(24), look: 'l'.repeat(24) };
async function up(t, lan = false) {
  let at = 0; const d = dir(), world = openWorld({ dir: d, seed: 9, now: () => at }), srv = makeServer(world, keys, lan);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.close(); fs.rmSync(d, { recursive: true }); });
  const port = srv.address().port;
  const ask = (p, { method = 'GET', headers = {}, body } = {}) => new Promise((ok, no) => {
    const q = http.request({ port, host: '127.0.0.1', path: p, method, headers }, (r) => { let b = ''; r.on('data', (x) => { b += x; }); r.on('end', () => ok({ status: r.statusCode, headers: r.headers, body: b })); });
    q.on('error', no); q.end(body);
  });
  return { ask, d, port, world, later: (h) => { at += h * 3_600_000; } };
}
const json = { 'Content-Type': 'application/json' };
test('an hour is a day, and the world is there after a restart', async (t) => {
  const { ask, d, later } = await up(t);
  assert.equal(JSON.parse((await ask('/api/world')).body).day, 0);
  later(30); const w = JSON.parse((await ask('/api/world')).body); assert.equal(w.day, 30);
  assert.equal((await ask(`/api/world?rev=${w.rev}`)).status, 204);
  const again = openWorld({ dir: d, now: () => 30 * 3_600_000 }); assert.equal(again.view().day, 30); assert.equal(again.view().rev, w.rev);
});
test('orders work from this PC; a refused one changes nothing', async (t) => {
  const { ask } = await up(t), w = JSON.parse((await ask('/api/world')).body);
  const r = await ask('/api/act', { method: 'POST', headers: json, body: JSON.stringify({ type: 'train' }) });
  assert.equal(r.status, 200); assert.equal(JSON.parse(r.body).world.watch.garrison, w.watch.garrison + 5);
  const bad = await ask('/api/act', { method: 'POST', headers: json, body: '{"type":"nonsense"}' }); assert.equal(bad.status, 409);
  assert.equal((await ask('/api/act', { method: 'POST', headers: json, body: '{' })).status, 400);
});
test('other sites can’t give orders', async (t) => {
  const { ask } = await up(t), body = '{"type":"train"}';
  assert.equal((await ask('/api/act', { method: 'POST', headers: { ...json, Origin: 'https://evil.example' }, body })).status, 403);
  assert.equal((await ask('/api/act', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body })).status, 403);
  assert.equal((await ask('/api/world', { headers: { Host: 'evil.example' } })).status, 403); // a name pointed at this PC
});
test('on the home network the two keys give two rights', async (t) => {
  const { ask } = await up(t, true), Host = '192.168.0.9:4870', post = (key) => ask('/api/act', { method: 'POST', headers: { ...json, Host, 'x-ember-key': key }, body: '{"type":"train"}' });
  assert.equal((await ask('/api/world', { headers: { Host } })).status, 403);
  assert.equal((await ask(`/api/beacon?key=${keys.look}`, { headers: { Host } })).status, 200);
  assert.equal((await ask(`/window?key=${keys.look}`, { headers: { Host } })).status, 200);
  assert.equal((await ask(`/?key=${keys.look}`, { headers: { Host } })).status, 403);
  assert.equal((await post(keys.look)).status, 403); assert.equal((await post(keys.play)).status, 200);
  const r = await ask(`/?key=${keys.play}`, { headers: { Host } }); assert.equal(r.status, 303); assert.match(r.headers['set-cookie'][0], /HttpOnly; SameSite=Strict/);
});
test('files outside the public folder stay there', async (t) => {
  const { ask } = await up(t);
  for (const p of ['/../server.mjs', '/%2e%2e/server.mjs', '/..%5cserver.mjs', '/%2e%2e/data/keys.json', '/engine/']) assert.equal((await ask(p)).status, 404, p);
});
test('a damaged world is never begun again over, and --new keeps the old one', () => {
  const d = dir(); openWorld({ dir: d, now: () => 0 });
  const kept = putAway(d); assert.ok(fs.existsSync(kept)); assert.equal(putAway(d), null);
  fs.writeFileSync(path.join(d, 'world.json'), '{"half'); assert.throws(() => openWorld({ dir: d }));
  assert.equal(fs.readFileSync(path.join(d, 'world.json'), 'utf8'), '{"half'); fs.rmSync(d, { recursive: true });
});
