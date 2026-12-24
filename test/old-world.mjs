// node test/old-world.mjs <seed> <day> <ms a day>: a world someone has already kept for a while, put in data/try, for looking at.
import fs from 'node:fs';
import { fresh, careful } from './play.mjs';
import { advance } from '../public/engine/index.js';
const [seed, day, ms] = process.argv.slice(2).map(Number), s = fresh(seed);
for (let d = 5; d < day; d += 5) { advance(s, d); careful(s); }
advance(s, day); s.start = Date.now() - day * ms - ms / 2;
fs.mkdirSync('data/try', { recursive: true }); fs.writeFileSync('data/try/world.json', JSON.stringify(s));
console.log(s.warden, s.lastNight?.held, s.dark ? 'dark' : 'lit', s.log.length);
