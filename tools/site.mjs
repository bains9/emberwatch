// node tools/site.mjs [folder]: makes the website out of the same files the PC version serves, in `site`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), HOME = 'https://bains9.github.io/emberwatch/';
const ABOUT = 'A small fantasy world behind stained glass. Five realms fight over it, and you keep the one keep between them and the Waste. Free, in your browser.';
const HEAD = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'">
<meta name="description" content="${ABOUT}">
<meta property="og:type" content="website"><meta property="og:title" content="Emberwatch"><meta property="og:description" content="${ABOUT}">
<meta property="og:url" content="${HOME}"><meta property="og:image" content="${HOME}preview.png"><meta property="og:image:width" content="1440"><meta property="og:image:height" content="900">
<meta name="twitter:card" content="summary_large_image">`;

/** Swaps one thing for another, and stops if it isn't there exactly once: a page that doesn't say it is the website would look for a server. */
function swap(text, from, to) { if (text.split(from).length !== 2) throw new Error(`index.html should have one ${from}`); return text.replace(from, () => to); }
export function buildSite(out) {
  fs.rmSync(out, { recursive: true, force: true });
  const left = ['window.html', path.join('js', 'window.js')].map((f) => path.join(ROOT, 'public', f)); // the wall page is for the PC version
  fs.cpSync(path.join(ROOT, 'public'), out, { recursive: true, filter: (f) => !left.includes(f) });
  fs.copyFileSync(path.join(ROOT, 'docs', 'emberwatch.png'), path.join(out, 'preview.png'));
  const page = path.join(out, 'index.html');
  let text = fs.readFileSync(page, 'utf8');
  text = swap(text, '<html lang="en-CA">', '<html lang="en-CA" data-keeper="browser">');
  text = swap(text, '<title>', `${HEAD}\n<title>`);
  fs.writeFileSync(page, text);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { const out = path.resolve(process.argv[2] ?? path.join(ROOT, 'site')); buildSite(out); console.log(`The website is in ${out}`); }
