// The window alone, for a wall. It draws when something changed, or the light moved, and is otherwise still.
import { drawWindow, lightAt, FULL_W, FULL_H } from './glass.js';
import { hourNow } from './ui.js';
const $ = (id) => document.getElementById(id), key = new URLSearchParams(location.search).get('key');
let world = null;
function draw() {
  if (!world) return;
  const hour = hourNow(), scale = Math.min(2, Math.min(innerWidth / FULL_W, innerHeight * 0.86 / FULL_H) * Math.min(1.5, devicePixelRatio));
  document.documentElement.dataset.light = lightAt(hour).night ? 'night' : 'day';
  drawWindow($('map'), world, { hour, scale: Math.max(0.5, scale) }); drawWindow($('spill'), world, { hour, scale: 0.1 });
  const waiting = world.ravens.length, latest = world.log.findLast((e) => e.big) ?? world.log.at(-1);
  $('latest').textContent = waiting ? `${waiting === 1 ? 'A raven is' : `${waiting} ravens are`} waiting. ${latest?.t ?? ''}` : latest?.t ?? '';
  $('date').textContent = `${world.date.text}${world.date.toNight ? `, ${world.date.toNight} days to the Long Night` : ', the Long Night'}`;
}
async function look() {
  try {
    const r = await fetch(`/api/world${world ? `?rev=${world.rev}` : ''}`, { headers: key ? { 'x-ember-key': key } : {} });
    if (r.status === 200) world = await r.json(); else if (r.status !== 204) throw new Error();
    draw();
  } catch { $('date').textContent = 'The window can’t reach Emberwatch. It keeps trying.'; }
}
addEventListener('resize', draw);
document.fonts.load('600 20px "Grenze Gotisch"').finally(() => { look(); setInterval(look, 60_000); });
