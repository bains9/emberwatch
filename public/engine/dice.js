// Chance. The generator's state lives in the world, so the same world always plays out the same way.
export function rand(s) {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const int = (s, a, b) => a + Math.floor(rand(s) * (b - a + 1));
export const chance = (s, p) => rand(s) < p;
export const pick = (s, list) => list[Math.floor(rand(s) * list.length)];
export function shuffle(s, list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = int(s, 0, i); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
/** Two ten-sided dice against a target. Two tens always succeed and two ones always fail. */
export function check(s, bonus, target) {
  const dice = [int(s, 1, 10), int(s, 1, 10)], natural = dice[0] + dice[1], total = natural + bonus;
  const ok = natural === 20 || (natural !== 2 && total >= target);
  return { dice, bonus, total, target, ok, crit: natural === 20 ? 'hit' : natural === 2 ? 'fail' : null };
}
/** The chance that check() succeeds, from 0.01 to 0.99. */
export function odds(bonus, target) {
  let n = 0;
  for (let a = 1; a <= 10; a++) for (let b = 1; b <= 10; b++) if (a + b === 20 || (a + b !== 2 && a + b + bonus >= target)) n++;
  return n / 100;
}
/** The chance of at least two successes in three checks. */
export const twoOfThree = (p) => p * p * (3 - 2 * p);
