import { Activity, Idea, RecapVisit } from '../types';
import { getLang } from '../i18n';
import { compareDay, isFood } from './recap';

/** What each day of a finished trip held, shared by the day-by-day journal and the Wrapped cards. */
export type Kind = 'food' | 'cafe' | 'bar' | 'sight';
export interface Entry {
  key: string;
  time: string;
  name: string;
  kind: Kind;
  url?: string;
  /** Set on food: 早餐／午餐／… */
  meal?: string;
  /** What it replaced, for a stop that took a planned slot. */
  replaced?: string;
  extra?: boolean;
  /** Set on a stop that followed the plan. */
  done?: boolean;
  /** Real stops only: when they left, and how long they stayed. */
  end?: string;
  minutes?: number;
  photo?: string;
}

const MEAL_PREFIX = /^\s*(早餐|早午餐|午餐|下午茶|晚餐|宵夜|點心|breakfast|brunch|lunch|dinner|tea)\s*[:：@\-–]\s*/i;
const FOOD_WORD = /早餐|早午餐|午餐|晚餐|宵夜|餐廳|咖啡|甜點|酒吧|cafe|café|coffee|restaurant|breakfast|brunch|lunch|dinner|bar\b|taquer|tacos|cantina|bistro|bakery|panader/i;

const MEAL_EN: Record<string, string> = { 早餐: 'Breakfast', 早午餐: 'Brunch', 午餐: 'Lunch', 下午茶: 'Afternoon', 晚餐: 'Dinner', 宵夜: 'Late night', 咖啡: 'Coffee', 小酌: 'Drinks' };

const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5) || 0);

function mealOf(kind: Kind, time: string): string {
  if (kind === 'bar') return '小酌';
  const m = mins(time);
  if (kind === 'cafe') return m < 11 * 60 ? '早餐' : '咖啡';
  if (m < 11 * 60) return '早餐';
  if (m < 15 * 60 + 30) return '午餐';
  if (m < 17 * 60 + 30) return '下午茶';
  if (m < 22 * 60) return '晚餐';
  return '宵夜';
}

const kindOfVisit = (v: RecapVisit): Kind =>
  v.category === 'restaurant' ? 'food' : v.category === 'cafe' ? 'cafe' : v.category === 'bar' ? 'bar' : 'sight';

function kindOfActivity(a: Activity, ideas: Idea[]): Kind {
  const c = a.idea_id ? ideas.find(i => i.id === a.idea_id)?.category : undefined;
  if (c === 'restaurant') return 'food';
  if (c === 'cafe') return 'cafe';
  if (c === 'bar') return 'bar';
  if (c) return 'sight';
  return FOOD_WORD.test(a.activity) ? (/咖啡|cafe|café|coffee/i.test(a.activity) ? 'cafe' : 'food') : 'sight';
}

/**
 * A night's sleep. Timeline files an Airbnb under whatever shop is nearest, so
 * only the hours give it away.
 */
const isOvernight = (v: RecapVisit) => {
  const start = mins(v.start);
  if (start < 5 * 60 && mins(v.end) - start >= 4 * 60) return true;
  return v.end === '23:59' && start >= 20 * 60 && !isFood(v.category);
};

function entriesFor(date: string, activities: Activity[], visits: RecapVisit[], ideas: Idea[]): { entries: Entry[]; skipped: number; actual: boolean } {
  const day = compareDay(date, activities, visits);
  const out: Entry[] = [];
  if (day.hasData) {
    for (const i of day.items) {
      if (i.kind === 'skipped') continue;
      const v = i.visit;
      if (i.kind !== 'done' && isOvernight(v)) continue;
      const kind = kindOfVisit(v);
      const explicit = i.kind !== 'extra' ? i.activity.activity.match(MEAL_PREFIX)?.[1] : undefined;
      out.push({
        key: v.id,
        time: v.start,
        name: v.name,
        kind,
        url: v.maps_url,
        meal: kind !== 'sight' ? explicit || mealOf(kind, v.start) : undefined,
        replaced: i.kind === 'swapped' ? i.activity.activity : undefined,
        extra: i.kind === 'extra',
        done: i.kind === 'done',
        end: v.end,
        minutes: Math.max(0, mins(v.end) - mins(v.start)),
        photo: (i.kind === 'done' && i.activity.photo_url) || undefined,
      });
    }
    return { entries: out, skipped: day.items.filter(i => i.kind === 'skipped').length, actual: true };
  }
  for (const a of activities.filter(x => x.date === date && !x.is_flight && !x.transfer_of).sort((x, y) => x.start_time.localeCompare(y.start_time))) {
    const kind = kindOfActivity(a, ideas);
    const explicit = a.activity.match(MEAL_PREFIX)?.[1];
    out.push({
      key: a.id,
      time: a.start_time,
      name: a.activity.replace(MEAL_PREFIX, '') || a.activity,
      kind,
      url: a.map_url || undefined,
      photo: a.photo_url || undefined,
      meal: kind !== 'sight' ? explicit || mealOf(kind, a.start_time || '12:00') : undefined,
    });
  }
  return { entries: out, skipped: 0, actual: false };
}

export type JournalDay = { date: string; entries: Entry[]; skipped: number; actual: boolean };

export const journalDays = (dates: string[], activities: Activity[], visits: RecapVisit[], ideas: Idea[]): JournalDay[] =>
  dates.map(date => ({ date, ...entriesFor(date, activities, visits, ideas) }));

export const mealLabel = (m: string) => (getLang() === 'en' ? MEAL_EN[m] || m : m);
