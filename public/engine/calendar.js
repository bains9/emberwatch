// One real hour is a day in the world, so one real day is a month and twelve are a year.
export const DAY_MS = 3_600_000;
export const MONTH = 24;
export const YEAR = MONTH * 12;
export const MONTHS = ['Thaw', 'Seedmoon', 'Blossom', 'Highsun', 'Haymoon', 'Emberday', 'Harvest', 'Rustleaf', 'Mistfall', 'Firstfrost', 'Longnight', 'Wolfmoon'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const NIGHT_MONTH = 10, NIGHT_DAY = 12; // the Long Night: the 13th of Longnight
export function dateOf(day) {
  const inYear = day % YEAR, month = Math.floor(inYear / MONTH);
  return { year: Math.floor(day / YEAR) + 1, month, dom: inYear % MONTH + 1, season: SEASONS[Math.floor(month / 3)], monthName: MONTHS[month] };
}
export const dateText = (day) => { const d = dateOf(day); return `${d.dom} ${d.monthName}, year ${d.year}`; };
/** Days until the next Long Night; 0 on the night itself. */
export function toLongNight(day) {
  const at = NIGHT_MONTH * MONTH + NIGHT_DAY, now = day % YEAR;
  return now <= at ? at - now : YEAR - now + at;
}
