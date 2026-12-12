import { Activity, Idea, RecapVisit } from '../types';
import { dayKm } from './recap';
import { Entry, journalDays } from './journal';

/** One full-screen card. Cards whose facts the trip does not have are left out, never filled in. */
export type Card =
  | { kind: 'cover'; photos: string[]; actual: boolean }
  | { kind: 'count'; places: number; food: number; days: number; km: number }
  | { kind: 'day'; n: number; date: string; entries: Entry[]; photo?: string }
  | { kind: 'food'; entries: (Entry & { date: string })[] }
  | { kind: 'longest'; entry: Entry; date: string }
  | { kind: 'plan'; done: number; swapped: number; extra: number; skipped: number; pct: number }
  | { kind: 'type'; rhythm?: string; focus: string; reasons: Phrase[]; photo?: string }
  | { kind: 'poster'; photos: string[]; places: number; food: number; days: number };

/** A translatable sentence and its values. */
export type Phrase = [string, Record<string, string | number>?];

/** A three-week trip would be three weeks of day cards; only the fullest days get one. */
const MAX_DAY_CARDS = 8;

export function buildCards(
  trip: { cover_url?: string },
  dates: string[],
  activities: Activity[],
  visits: RecapVisit[],
  ideas: Idea[],
): Card[] {
  const days = journalDays(dates, activities, visits, ideas);
  const all = days.flatMap(d => d.entries.map(e => ({ ...e, date: d.date, actual: d.actual })));
  if (!all.length) return [];
  const real = all.filter(e => e.actual);
  const unique = <T extends Entry>(es: T[]) => [...new Map(es.map(e => [e.name, e])).values()];
  const food = unique(all.filter(e => e.kind !== 'sight'));
  const places = unique(all).length;
  const photos = [...new Set([...all.map(e => e.photo), trip.cover_url].filter((p): p is string => !!p))];
  const km = dates.reduce((s, d) => s + dayKm(visits.filter(v => v.date === d && !v.hidden)), 0);

  const cards: Card[] = [
    { kind: 'cover', photos: [...new Set([trip.cover_url, ...photos].filter((p): p is string => !!p))].slice(0, 2), actual: real.length > 0 },
    { kind: 'count', places, food: food.length, days: dates.length, km: Math.round(km) },
  ];

  const full = days.map((d, i) => ({ ...d, n: i + 1 })).filter(d => d.entries.length);
  const kept = new Set([...full].sort((a, b) => b.entries.length - a.entries.length).slice(0, MAX_DAY_CARDS));
  for (const d of full) {
    if (kept.has(d)) cards.push({ kind: 'day', n: d.n, date: d.date, entries: d.entries, photo: d.entries.find(e => e.photo)?.photo });
  }

  if (food.length >= 2) cards.push({ kind: 'food', entries: food });

  // Timeline often puts the hours at the Airbnb on the shop next door, so a stop
  // that matched the plan is believed before a longer one that did not.
  const stayed = real.filter(e => (e.minutes ?? 0) >= 60).sort((a, b) => b.minutes! - a.minutes!);
  const longest = stayed.find(e => e.done);
  if (longest) cards.push({ kind: 'longest', entry: longest, date: longest.date });

  const done = real.filter(e => e.done).length;
  const swapped = real.filter(e => e.replaced).length;
  const extra = real.filter(e => e.extra).length;
  const skipped = days.reduce((s, d) => s + d.skipped, 0);
  const planned = done + swapped + skipped;
  const pct = planned ? Math.round((done / planned) * 100) : 0;
  if (planned >= 3) cards.push({ kind: 'plan', done, swapped, extra, skipped, pct });

  cards.push({ kind: 'type', ...travellerType(all, real, { pct, planned, loose: swapped + extra }), photo: photos[photos.length - 1] });
  cards.push({ kind: 'poster', photos: photos.slice(0, 4), places, food: food.length, days: dates.length });
  return cards;
}

/** A title made of how they moved (real stops only) and what they went for. */
function travellerType(all: Entry[], real: Entry[], plan: { pct: number; planned: number; loose: number }) {
  const reasons: Phrase[] = [];
  let rhythm: string | undefined;
  const late = real.filter(e => e.kind !== 'sight' && e.end! >= '23:00').sort((a, b) => b.end!.localeCompare(a.end!))[0];
  const early = real.filter(e => e.time >= '05:00' && e.time < '08:00').sort((a, b) => a.time.localeCompare(b.time))[0];
  if (late) {
    rhythm = '深夜';
    reasons.push(['在 {name} 待到 {time}。', { name: late.name, time: late.end! }]);
  } else if (early) {
    rhythm = '早起';
    reasons.push(['{time} 就到了 {name}。', { name: early.name, time: early.time }]);
  } else if (plan.planned >= 3 && plan.pct >= 80) {
    rhythm = '按表操課的';
    reasons.push(['計畫裡有 {pct}% 都做到了。', { pct: plan.pct }]);
  } else if (plan.loose >= 3) {
    rhythm = '隨興';
    reasons.push(['有 {n} 站是臨時決定的。', { n: plan.loose }]);
  }

  const count = (k: Entry['kind']) => new Set(all.filter(e => e.kind === k).map(e => e.name)).size;
  const bars = count('bar');
  const cafes = count('cafe');
  const eat = bars + cafes + count('food');
  const sights = count('sight');
  if (bars >= 3) reasons.push(['去了 {n} 家酒吧。', { n: bars }]);
  else if (cafes >= 3) reasons.push(['喝了 {n} 家咖啡。', { n: cafes }]);
  else if (eat > sights) reasons.push(['吃喝了 {n} 家店。', { n: eat }]);
  else reasons.push(['看了 {n} 個景點。', { n: sights }]);
  const focus = bars >= 3 ? '酒吧偵探' : cafes >= 3 ? '咖啡獵人' : eat > sights ? '專業吃貨' : '景點收藏家';
  return { rhythm, focus, reasons };
}
