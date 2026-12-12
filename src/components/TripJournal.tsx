import React from 'react';
import { BookOpen, Utensils, MapPin, BedDouble, ChevronRight, Footprints } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Trip, Activity, Accommodation, Idea } from '../types';
import { cn } from '../utils';
import { t, useLang, getLang } from '../i18n';
import { CATEGORY_META } from './IdeaStash';
import { dayKm } from '../services/recap';
import { Entry, Kind, journalDays, mealLabel } from '../services/journal';

/**
 * The post-trip overview: one card per day saying where everyone went and
 * what they ate. Built from the imported Timeline where a day has it, and
 * from the plan where it does not — a trip nobody imported still gets a
 * journal, marked as the plan rather than what happened.
 */

const weekday = (d: Date) => (getLang() === 'en' ? format(d, 'EEE') : '週' + '日一二三四五六'[d.getDay()]);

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
  const days = journalDays(dates, activities, visits, ideas);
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
