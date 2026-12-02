import React from 'react';
import { BookOpen, Utensils, MapPin, BedDouble, ChevronRight, Footprints } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Trip, Activity, Accommodation, Idea, RecapVisit } from '../types';
import { cn } from '../utils';
import { t, useLang, getLang } from '../i18n';
import { CATEGORY_META } from './IdeaStash';
import { compareDay, isFood, dayKm } from '../services/recap';

/**
 * The post-trip overview: one card per day saying where everyone went and
 * what they ate. Built from the imported Timeline where a day has it, and
 * from the plan where it does not — a trip nobody imported still gets a
 * journal, marked as the plan rather than what happened.
 */

type Kind = 'food' | 'cafe' | 'bar' | 'sight';
interface Entry {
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
}

const MEAL_PREFIX = /^\s*(早餐|早午餐|午餐|下午茶|晚餐|宵夜|點心|breakfast|brunch|lunch|dinner|tea)\s*[:：@\-–]\s*/i;
const FOOD_WORD = /早餐|早午餐|午餐|晚餐|宵夜|餐廳|咖啡|甜點|酒吧|cafe|café|coffee|restaurant|breakfast|brunch|lunch|dinner|bar\b|taquer|tacos|cantina|bistro|bakery|panader/i;

const MEAL_EN: Record<string, string> = { 早餐: 'Breakfast', 早午餐: 'Brunch', 午餐: 'Lunch', 下午茶: 'Afternoon', 晚餐: 'Dinner', 宵夜: 'Late night', 咖啡: 'Coffee', 小酌: 'Drinks' };

function mealOf(kind: Kind, time: string): string {
  if (kind === 'bar') return '小酌';
  const m = Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5) || 0);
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

function entriesFor(date: string, activities: Activity[], visits: RecapVisit[], ideas: Idea[]): { entries: Entry[]; actual: boolean } {
  const day = compareDay(date, activities, visits);
  const out: Entry[] = [];
  if (day.hasData) {
    for (const i of day.items) {
      if (i.kind === 'skipped') continue;
      const v = i.visit;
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
      });
    }
    return { entries: out, actual: true };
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
      meal: kind !== 'sight' ? explicit || mealOf(kind, a.start_time || '12:00') : undefined,
    });
  }
  return { entries: out, actual: false };
}

const weekday = (d: Date) => (getLang() === 'en' ? format(d, 'EEE') : '週' + '日一二三四五六'[d.getDay()]);
const mealLabel = (m: string) => (getLang() === 'en' ? MEAL_EN[m] || m : m);

function Name({ e, className }: { e: Entry; className?: string }) {
  return e.url ? (
    <a href={e.url} target="_blank" rel="noopener noreferrer" className={cn('hover:underline', className)}>{e.name}</a>
  ) : (
    <span className={className}>{e.name}</span>
  );
}

const ICON: Record<Kind, typeof Utensils> = {
  food: CATEGORY_META.restaurant.icon,
  cafe: CATEGORY_META.cafe.icon,
  bar: CATEGORY_META.bar.icon,
  sight: MapPin,
};

export function TripJournal({
  trip,
  dates,
  activities,
  accommodations,
  ideas,
  onManage,
  onJumpToDay,
}: {
  trip: Trip;
  dates: string[];
  activities: Activity[];
  accommodations: Accommodation[];
  ideas: Idea[];
  onManage: () => void;
  onJumpToDay: (date: string) => void;
}) {
  useLang();
  const visits = trip.recap?.visits ?? [];
  const days = dates.map(date => ({ date, ...entriesFor(date, activities, visits, ideas) }));
  const all = days.flatMap(d => d.entries);
  const placeCount = all.filter(e => e.kind === 'sight').length;
  const foodCount = all.filter(e => e.kind !== 'sight').length;
  const anyActual = days.some(d => d.actual);
  const km = anyActual ? dates.reduce((s, d) => s + dayKm(visits.filter(v => v.date === d && !v.hidden)), 0) : 0;

  return (
    <div className="space-y-2.5">
      <div className="flex items-end justify-between gap-2 px-1">
        <div>
          <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-1.5">
            <BookOpen size={11} />{t('旅行回顧')}
          </p>
          <p className="text-sm font-bold text-zinc-800 mt-0.5">
            {t('{days} 天，去了 {places} 個地方、吃了 {food} 家', { days: dates.length, places: placeCount, food: foodCount })}
            {km >= 1 && <span className="text-zinc-400 font-normal">{t('，約 {km} 公里', { km: Math.round(km) })}</span>}
          </p>
        </div>
        <button
          onClick={onManage}
          className={cn(
            'text-[11px] font-bold px-3 py-1.5 rounded-full flex items-center gap-1 flex-shrink-0',
            anyActual ? 'text-zinc-500 hover:text-zinc-900' : 'bg-zinc-900 text-white',
          )}
        >
          <Footprints size={11} />{anyActual ? t('管理足跡') : t('匯入實際足跡')}
        </button>
      </div>
      {!anyActual && (
        <p className="text-[11px] text-zinc-400 px-1 -mt-1">{t('目前依原訂行程整理；匯入 Google 地圖時間軸後會換成實際去過的地方。')}</p>
      )}

      {days.map((d, i) => {
        const date = parseISO(d.date);
        const food = d.entries.filter(e => e.kind !== 'sight');
        const sights = d.entries.filter(e => e.kind === 'sight');
        const stay = accommodations.find(a => a.check_in <= d.date && d.date < a.check_out);
        return (
          <div key={d.date} className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
            <button onClick={() => onJumpToDay(d.date)} className="w-full flex items-center gap-3 px-3.5 pt-3 pb-2 text-left group">
              <div className="w-10 flex-shrink-0 text-center">
                <p className="text-[9px] font-bold text-zinc-400 uppercase tracking-widest leading-none">Day</p>
                <p className="text-xl font-black text-zinc-900 leading-tight tabular-nums">{i + 1}</p>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-bold text-zinc-800">
                  {format(date, 'M/d')} <span className="text-zinc-400 font-normal">{weekday(date)}</span>
                </p>
                <p className="text-[11px] text-zinc-500 truncate">
                  {sights.length ? sights.slice(0, 3).map(s => s.name).join(' → ') + (sights.length > 3 ? ' …' : '') : t('自由活動')}
                </p>
              </div>
              <ChevronRight size={14} className="text-zinc-300 group-hover:text-zinc-500 flex-shrink-0" />
            </button>

            {food.length > 0 && (
              <div className="px-3.5 pb-2.5 flex flex-wrap gap-1.5">
                {food.map(e => {
                  const I = ICON[e.kind];
                  return (
                    <span key={e.key} className="inline-flex items-center gap-1 text-[11px] bg-orange-50 text-orange-900 rounded-lg pl-1.5 pr-2 py-1 max-w-full">
                      <I size={10} className="text-orange-400 flex-shrink-0" />
                      <span className="text-[10px] font-bold text-orange-500 flex-shrink-0">{mealLabel(e.meal!)}</span>
                      <Name e={e} className="truncate" />
                    </span>
                  );
                })}
              </div>
            )}

            {sights.length > 0 && (
              <div className="px-3.5 pb-3 pt-0.5">
                <div className="border-l border-zinc-200 ml-[3px] space-y-1.5">
                  {sights.map(e => (
                    <div key={e.key} className="relative pl-3.5 flex items-baseline gap-2 text-xs">
                      <span className={cn('absolute -left-[3.5px] top-[5px] w-[6px] h-[6px] rounded-full', e.extra ? 'bg-sky-400' : e.replaced ? 'bg-amber-400' : 'bg-zinc-400')} />
                      <span className="text-[10px] text-zinc-400 tabular-nums w-9 flex-shrink-0">{e.time}</span>
                      <span className="min-w-0">
                        <Name e={e} className="text-zinc-800 font-medium" />
                        {e.extra && <span className="ml-1.5 text-[9px] font-bold text-sky-600">{t('臨時加入')}</span>}
                        {e.replaced && <span className="ml-1.5 text-[10px] text-zinc-400">{t('（原訂 {name}）', { name: e.replaced })}</span>}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 px-3.5 py-1.5 bg-zinc-50/70 border-t border-zinc-100 text-[10px] text-zinc-400">
              {stay && <span className="flex items-center gap-1 truncate"><BedDouble size={10} />{stay.name}</span>}
              <span className="ml-auto flex-shrink-0">{d.actual ? t('實際足跡') : t('原訂行程')}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
