// Small things every screen uses.
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false));
  return e;
}
const NS = 'http://www.w3.org/2000/svg';
export function svg(tag, props = {}, ...kids) { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...kids); return e; }
/** Two ten-sided dice and what they came to. */
export function dice(roll) {
  const die = (n) => svg('svg', { viewBox: '0 0 24 26', class: 'die', 'aria-hidden': 'true' }, svg('path', { d: 'M12 1 23 14 12 25 1 14Z' }), svg('path', { class: 'fold', d: 'M1 14 6 18 12 25 18 18 23 14M6 18h12' }), Object.assign(svg('text', { x: 12, y: 16 }), { textContent: n }));
  const bonus = roll.bonus < 0 ? `− ${-roll.bonus}` : `+ ${roll.bonus}`;
  return h('span', { class: `roll ${roll.ok ? 'ok' : 'bad'}`, title: `${roll.dice.join(' + ')} ${bonus}` }, die(roll.dice[0]), die(roll.dice[1]), h('span', {}, `${bonus} = ${roll.total} against ${roll.target}`));
}
/** The hour, or the one asked for in the address (?hour=22) to see how it looks. */
const asked = new URLSearchParams(location.search).get('hour');
export const hourNow = () => { if (asked !== null && Number.isFinite(+asked)) return +asked % 24; const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
