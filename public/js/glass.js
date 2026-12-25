// The window: every pane is glass in lead, lit from outside by the hour. Drawn once and again only when the world or the light changes.
import { W, H } from '../engine/world.js';
export const EDGE = 34, FULL_W = W + EDGE * 2, FULL_H = H + EDGE * 2;
export const GLASS = { ruby: [355, 70, 40], cobalt: [217, 68, 40], emerald: [152, 58, 31], amber: [33, 82, 49], violet: [280, 40, 44], sea: [188, 30, 60], dark: [265, 16, 11], watch: [46, 92, 80] };
const SEASON = { spring: [96, 38, 58], summer: [48, 78, 60], autumn: [18, 66, 50], winter: [205, 42, 74] };
const LEAD = '#0d0c10';
const hsl = ([h, s, l], dl = 0, a = 1) => `hsl(${h} ${s}% ${Math.max(3, Math.min(96, l + dl))}% / ${a})`;
/** The same scatter for the same pane every time. */
const noise = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** How the light stands at an hour of the day (0 to 24): where it comes from, and how much of it there is. */
export function lightAt(hour) {
  const up = Math.max(0, Math.sin((hour - 6.5) / 12.5 * Math.PI)), day = hour > 6.5 && hour < 19 ? up : 0;
  return { x: W * Math.max(0, Math.min(1, (hour - 6.5) / 12.5)), y: H * (0.75 - 0.75 * up), day, night: day < 0.12 };
}
function trace(g, poly) { g.beginPath(); poly.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); }

function pane(g, poly, colour, id, light) {
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, own = (noise(id) - 0.5) * 9;
  g.save(); trace(g, poly); g.clip();
  const far = Math.hypot(cx - light.x, cy - light.y) / 1100, lift = light.day * (15 - far * 17);
  const f = g.createLinearGradient(x0, y0, x1, y1);
  f.addColorStop(0, hsl(colour, own + lift + 7)); f.addColorStop(0.55, hsl(colour, own + lift)); f.addColorStop(1, hsl(colour, own + lift - 8));
  g.fillStyle = f; g.fillRect(x0, y0, x1 - x0, y1 - y0);
  for (let i = 0; i < 4; i++) { // the pull of the glass
    const t = noise(id * 7 + i), y = y0 + t * (y1 - y0), bend = (noise(id * 3 + i) - 0.5) * 36, tilt = (noise(id + 40) - 0.5) * 50;
    g.strokeStyle = i % 2 ? hsl(colour, own + lift + 17, 0.22) : hsl(colour, own + lift - 15, 0.24); g.lineWidth = 3 + noise(id + i * 11) * 9;
    g.beginPath(); g.moveTo(x0 - 5, y - tilt); g.bezierCurveTo(x0 + (x1 - x0) / 3, y + bend, x0 + (x1 - x0) * 2 / 3, y - bend, x1 + 5, y + tilt); g.stroke();
  }
  for (let i = 0; i < 3; i++) { g.fillStyle = hsl(colour, own + lift + 26, 0.4); g.beginPath(); g.arc(x0 + noise(id * 13 + i) * (x1 - x0), y0 + noise(id * 17 + i) * (y1 - y0), 0.8 + noise(id + i) * 1.3, 0, 7); g.fill(); }
  g.restore();
}
function came(g, a, b, w) { // a strip of lead, with the light catching its upper side
  g.strokeStyle = LEAD; g.lineWidth = w; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
  g.strokeStyle = 'rgb(255 255 255 / .2)'; g.lineWidth = Math.max(0.7, w / 6); g.beginPath(); g.moveTo(a[0] - w * 0.16, a[1] - w * 0.2); g.lineTo(b[0] - w * 0.16, b[1] - w * 0.2); g.stroke();
}
/** The five devices, so that no realm is told by its colour alone. */
export function device(g, kind, x, y, r) {
  g.beginPath();
  if (kind === 'diamond') { g.moveTo(x, y - r); g.lineTo(x + r * 0.8, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.8, y); g.closePath(); g.fill(); }
  else if (kind === 'ring') { g.arc(x, y, r * 0.68, 0, 7); g.lineWidth = r * 0.42; g.stroke(); }
  else if (kind === 'chevron') { g.lineWidth = r * 0.46; g.lineJoin = 'miter'; g.moveTo(x - r * 0.85, y + r * 0.5); g.lineTo(x, y - r * 0.45); g.lineTo(x + r * 0.85, y + r * 0.5); g.stroke(); }
  else if (kind === 'square') { g.rect(x - r * 0.68, y - r * 0.68, r * 1.36, r * 1.36); g.fill(); }
  else { g.moveTo(x, y - r * 0.85); g.lineTo(x + r * 0.9, y + r * 0.7); g.lineTo(x - r * 0.9, y + r * 0.7); g.closePath(); g.fill(); }
}
function words(g, text, x, y, size) {
  g.font = `600 ${size}px "Grenze Gotisch", serif`; g.textAlign = 'center'; g.lineJoin = 'round';
  g.strokeStyle = 'rgb(13 12 16 / .82)'; g.lineWidth = size / 4; g.strokeText(text, x, y); g.fillStyle = '#fbf5e4'; g.fillText(text, x, y);
}

export function drawWindow(canvas, w, { hour, pick = null, scale = 1 }) {
  const g = canvas.getContext('2d'), light = lightAt(hour), realm = Object.fromEntries(w.realms.map((r) => [r.id, r]));
  canvas.width = Math.round(FULL_W * scale); canvas.height = Math.round(FULL_H * scale);
  g.setTransform(scale, 0, 0, scale, 0, 0); g.fillStyle = LEAD; g.fillRect(0, 0, FULL_W, FULL_H);
  // The border keeps the date: the days of the month along the top, the months along the bottom.
  const tint = SEASON[w.date.season], quiet = [tint[0], tint[1] * 0.4, 25], row = (n, y, on, colour) => {
    const step = (FULL_W - 16) / n;
    for (let i = 0; i < n; i++) {
      const x = 8 + i * step, q = [[x + 2, y], [x + step - 2, y], [x + step - 2, y + EDGE - 14], [x + 2, y + EDGE - 14]];
      pane(g, q, on(i) ? colour(i) : quiet, 900 + i + n, light);
    }
  };
  row(24, 8, (i) => i < w.date.dom, () => tint);
  row(12, FULL_H - EDGE + 6, (i) => i <= w.date.month, (i) => SEASON[['spring', 'summer', 'autumn', 'winter'][Math.floor(i / 3)]]);
  for (let i = 0; i < 8; i++) for (const x of [8, FULL_W - EDGE + 6]) {
    const step = (H - 4) / 8, y = EDGE + 2 + i * step; pane(g, [[x, y + 2], [x + EDGE - 14, y + 2], [x + EDGE - 14, y + step - 2], [x, y + step - 2]], [tint[0], tint[1] * 0.6, 34 + (i % 2) * 8], 700 + i + x, light);
  }
  g.save(); g.translate(EDGE, EDGE);
  for (const c of w.cells) pane(g, c.poly, GLASS[c.kind === 'sea' ? 'sea' : c.owner], c.id, light);
  // Night: the glass goes dim and blue, except where the beacon reaches.
  const keep = w.cells.find((c) => c.name === 'Emberwatch'), dim = 0.5 * (1 - Math.min(1, light.day * 2.4));
  if (dim > 0) {
    const n = g.createRadialGradient(keep.x, keep.y, 10, keep.x, keep.y, 560); n.addColorStop(0, `rgb(14 16 44 / ${w.dark ? dim : 0})`); n.addColorStop(1, `rgb(14 16 44 / ${dim})`);
    g.fillStyle = n; g.fillRect(0, 0, W, H);
  }
  if (!w.dark) { const b = g.createRadialGradient(keep.x, keep.y, 0, keep.x, keep.y, 190); b.addColorStop(0, `rgb(255 196 92 / ${0.25 + dim * 0.7})`); b.addColorStop(1, 'rgb(255 170 70 / 0)'); g.globalCompositeOperation = 'soft-light'; g.fillStyle = b; g.fillRect(0, 0, W, H); g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
  // Where there was fighting lately the glass is cracked.
  for (const c of w.cells) if (c.kind !== 'sea' && w.day - c.hit <= 6 && c.owner !== 'watch') {
    g.save(); trace(g, c.poly); g.clip(); g.strokeStyle = 'rgb(255 255 255 / .62)'; g.lineWidth = 1.1;
    for (let i = 0; i < 5; i++) { let a = (i + noise(c.id + i)) * 1.26, x = c.x + 12, y = c.y + 14; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { a += (noise(c.id * 5 + i * 3 + k) - 0.5) * 1.1; x += Math.cos(a) * 17; y += Math.sin(a) * 17; g.lineTo(x, y); } g.stroke(); }
    g.restore();
  }
  // Thin lead inside a realm, thick along its borders.
  g.lineCap = 'round';
  const group = (c) => (c.kind === 'sea' ? 'sea' : c.owner), thick = [];
  for (const c of w.cells) c.poly.forEach((a, k) => {
    const b = c.poly[(k + 1) % c.poly.length], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1) return;
    const o = c.nb.map((j) => w.cells[j]).find((d) => Math.abs(Math.hypot(mx - d.sx, my - d.sy) - Math.hypot(mx - c.sx, my - c.sy)) < 1.6);
    if (o && o.id < c.id) return;
    if (o && group(o) !== group(c)) thick.push([a, b]); else came(g, a, b, 3.2);
  });
  for (const [a, b] of thick) came(g, a, b, 8);
  for (const c of w.cells) {
    if (c.fort && c.owner !== 'watch' && !c.cap) for (let i = 0; i < c.fort; i++) { g.fillStyle = LEAD; g.fillRect(c.x - 8 + i * 17 - (c.fort - 1) * 8.5, c.y - 8, 15, 15); g.fillStyle = 'rgb(251 245 228 / .85)'; g.fillRect(c.x - 4.5 + i * 17 - (c.fort - 1) * 8.5, c.y - 4.5, 8, 8); }
    if (c.cap && realm[c.owner]) {
      const at = [c.x, c.y - 9];
      g.fillStyle = LEAD; g.beginPath(); g.arc(...at, 20, 0, 7); g.fill();
      g.fillStyle = hsl([42, 60, light.night ? 74 : 86]); g.beginPath(); g.arc(...at, 15.5, 0, 7); g.fill();
      g.fillStyle = g.strokeStyle = hsl(GLASS[c.owner], -10); device(g, realm[c.owner].device, ...at, 10.5);
    }
  }
  if (pick != null) { trace(g, w.cells[pick].poly); g.strokeStyle = '#fff6d8'; g.lineWidth = 4; g.stroke(); }
  for (const c of w.cells) if (c.cap && realm[c.owner]) words(g, realm[c.owner].name, Math.max(62, Math.min(W - 62, c.x)), c.y + 31, 23);
  // The tower itself: a small lit lantern.
  g.fillStyle = LEAD; g.beginPath(); g.moveTo(keep.x, keep.y - 32); g.lineTo(keep.x + 15, keep.y - 13); g.lineTo(keep.x + 12, keep.y + 15); g.lineTo(keep.x - 12, keep.y + 15); g.lineTo(keep.x - 15, keep.y - 13); g.closePath(); g.fill();
  g.fillStyle = w.dark ? '#2b2833' : '#ffb03a'; g.beginPath(); g.moveTo(keep.x, keep.y - 22); g.lineTo(keep.x + 9, keep.y - 10); g.lineTo(keep.x + 7, keep.y + 9); g.lineTo(keep.x - 7, keep.y + 9); g.lineTo(keep.x - 9, keep.y - 10); g.closePath(); g.fill();
  words(g, 'Emberwatch', keep.x, keep.y + 37, 23);
  g.restore();
}
export function cellAt(w, x, y) { // the pane whose edge the point is inside
  return w.cells.find((c) => c.poly.every((a, i) => { const b = c.poly[(i + 1) % c.poly.length]; return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]) >= -0.01; })) ?? null;
}
