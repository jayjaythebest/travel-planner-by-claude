import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { animate, motion, useReducedMotion, Variants } from 'motion/react';
import { Download, Loader2, Play, RotateCcw, Share2, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { Trip, Activity, Idea } from '../types';
import { cn } from '../utils';
import { t, useLang, getLang } from '../i18n';
import { buildCards, Card } from '../services/wrapped';
import { mealLabel } from '../services/journal';
import { drawPoster, loadDisplayFont, DISPLAY } from '../services/wrappedPoster';

/** Ink on paper for each card; every pair reads at small sizes. */
const COLORS: Record<Exclude<Card['kind'], 'day'>, [bg: string, ink: string]> = {
  cover: ['#A8325A', '#FBEAF0'],
  count: ['#FAC775', '#412402'],
  food: ['#F0997B', '#3A140A'],
  longest: ['#3C3489', '#EEEDFE'],
  plan: ['#D5F0E5', '#04342C'],
  type: ['#F4C0D1', '#4B1528'],
  poster: ['#1C1917', '#FAECE7'],
};
const DAY_COLORS: [string, string][] = [
  ['#085041', '#E1F5EE'],
  ['#AFA9EC', '#26215C'],
  ['#9C3A16', '#FAECE7'],
  ['#C0DD97', '#173404'],
];

const dateLabel = (d: string) =>
  format(parseISO(d), 'M/d') + ' ' + (getLang() === 'en' ? format(parseISO(d), 'EEE') : '週' + '日一二三四五六'[parseISO(d).getDay()]);

/** The button on a finished trip's overview, and the story it opens. */
export function TripWrapped({ trip, dates, activities, ideas }: { trip: Trip; dates: string[]; activities: Activity[]; ideas: Idea[] }) {
  useLang();
  const [open, setOpen] = useState(false);
  const cards = useMemo(() => buildCards(trip, dates, activities, trip.recap?.visits ?? [], ideas), [trip, dates, activities, ideas]);
  if (!cards.length) return null;
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="w-full flex items-center gap-3.5 rounded-2xl p-4 text-left active:scale-[0.99] transition-transform"
        style={{ background: COLORS.cover[0], color: COLORS.cover[1] }}
      >
        <span className="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0" style={{ background: '#FAC775', color: '#412402' }}>
          <Play size={18} fill="currentColor" />
        </span>
        <span className="min-w-0">
          <span className="block text-base font-black leading-tight">{t('播放旅行回顧')}</span>
          <span className="block text-xs mt-0.5">{t('{n} 張卡片，可以分享', { n: cards.length })}</span>
        </span>
      </button>
      {open && createPortal(<Story trip={trip} cards={cards} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

function Story({ trip, cards, onClose }: { trip: Trip; cards: Card[]; onClose: () => void }) {
  const [i, setI] = useState(0);
  const go = (n: number) => setI(Math.max(0, Math.min(cards.length - 1, n)));
  const card = cards[i];
  const [bg, ink] = card.kind === 'day' ? DAY_COLORS[(card.n - 1) % DAY_COLORS.length] : COLORS[card.kind];

  useEffect(() => {
    loadDisplayFont();
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') setI(n => Math.min(cards.length - 1, n + 1));
      else if (e.key === 'ArrowLeft') setI(n => Math.max(0, n - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cards.length, onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={t('旅行回顧')} className="fixed inset-0 z-[100] bg-zinc-950 flex items-center justify-center">
      <div
        onClick={e => {
          const r = e.currentTarget.getBoundingClientRect();
          go(i + (e.clientX - r.left < r.width * 0.3 ? -1 : 1));
        }}
        className="relative w-full h-full sm:w-auto sm:h-[min(92dvh,820px)] sm:aspect-[9/16] sm:rounded-[28px] overflow-hidden cursor-pointer select-none transition-colors duration-300"
        style={{ background: bg, color: ink, fontFamily: DISPLAY }}
      >
        <div className="absolute inset-x-4 z-10 flex gap-1" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }}>
          {cards.map((_, k) => (
            <span key={k} className="flex-1 h-[3px] rounded-full bg-current" style={{ opacity: k <= i ? 1 : 0.28 }} />
          ))}
        </div>
        <button
          autoFocus
          onClick={e => {
            e.stopPropagation();
            onClose();
          }}
          aria-label={t('關閉')}
          className="absolute right-2 z-20 w-11 h-11 flex items-center justify-center"
          style={{ top: 'calc(env(safe-area-inset-top, 0px) + 20px)' }}
        >
          <X size={22} />
        </button>
        <motion.div
          key={i}
          initial="off"
          animate="on"
          transition={{ staggerChildren: 0.07 }}
          className="absolute inset-0 px-6 flex flex-col"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 68px)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 28px)' }}
        >
          <CardBody card={card} trip={trip} cards={cards} onReplay={() => go(0)} />
        </motion.div>
      </div>
    </div>
  );
}

const RISE: Variants = { off: { opacity: 0, y: 22 }, on: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 26 } } };
const STILL: Variants = { off: { opacity: 1 }, on: { opacity: 1 } };

function Rise({ className, style, children }: { className?: string; style?: React.CSSProperties; children?: React.ReactNode; key?: React.Key }) {
  return (
    <motion.div variants={useReducedMotion() ? STILL : RISE} className={className} style={style}>
      {children}
    </motion.div>
  );
}

/** A photo that takes its frame away with it when it will not load. */
function Photo({ src, className, tilt = 0 }: { src: string; className?: string; tilt?: number; key?: React.Key }) {
  const [gone, setGone] = useState(false);
  const still = useReducedMotion();
  if (gone) return null;
  return (
    <motion.img
      src={src}
      alt=""
      draggable={false}
      onError={() => setGone(true)}
      variants={{ off: { opacity: still ? 1 : 0, scale: still ? 1 : 1.15, rotate: still ? tilt : tilt * 3 }, on: { opacity: 1, scale: 1, rotate: tilt, transition: { type: 'spring', stiffness: 220, damping: 20 } } }}
      className={cn('object-cover rounded-2xl', className)}
    />
  );
}

function CountUp({ to }: { to: number }) {
  const still = useReducedMotion();
  const [n, setN] = useState(still ? to : 0);
  useEffect(() => {
    if (still) return setN(to);
    const a = animate(0, to, { duration: 0.9, ease: 'easeOut', onUpdate: v => setN(Math.round(v)) });
    return () => a.stop();
  }, [to, still]);
  return <>{n}</>;
}

/** Long trip and place names step down in size instead of overflowing. */
const sizeFor = (s: string, steps: [number, number][], min: number) => {
  const width = [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
  return (steps.find(([max]) => width <= max)?.[1] ?? min) + 'px';
};

const BODY = 'font-sans font-medium text-[15px] leading-relaxed';
const H = 'text-[28px] leading-tight text-balance';

function CardBody({ card, trip, cards, onReplay }: { card: Card; trip: Trip; cards: Card[]; onReplay: () => void }) {
  switch (card.kind) {
    case 'cover':
      return (
        <>
          <Rise className={BODY}>{format(parseISO(trip.start_date), 'yyyy.M.d')} – {format(parseISO(trip.end_date), 'M.d')}</Rise>
          <Rise className="mt-2 leading-[1.02] tracking-tight break-words" style={{ fontSize: sizeFor(trip.name, [[12, 58], [24, 46], [40, 36]], 28) }}>
            {trip.name}
          </Rise>
          <div className="flex-1 min-h-0 relative my-6">
            {card.photos[0] && <Photo src={card.photos[0]} tilt={-4} className={cn('absolute left-0 top-0', card.photos[1] ? 'w-[68%] h-[68%]' : 'w-full h-full')} />}
            {card.photos[1] && <Photo src={card.photos[1]} tilt={5} className="absolute right-0 bottom-0 w-[58%] h-[56%]" />}
          </div>
          <Rise className={BODY}>{card.actual ? t('點一下，看看這趟實際做了什麼') : t('點一下開始，內容依原訂行程整理')}</Rise>
        </>
      );
    case 'count':
      return (
        <>
          <Rise className={H}>{t('{n} 天裡，去了', { n: card.days })}</Rise>
          <Rise className="tabular-nums leading-none tracking-tighter mt-6" style={{ fontSize: card.places > 99 ? 150 : card.places > 9 ? 210 : 290 }}><CountUp to={card.places} /></Rise>
          <Rise className={H}>{t('個地方')}</Rise>
          <div className="flex-1" />
          <Rise className={cn(BODY, 'space-y-1')}>
            {card.food > 0 && <p>{t('其中 {n} 家是去吃喝的', { n: card.food })}</p>}
            {card.km >= 1 && <p>{t('移動了大約 {km} 公里', { km: card.km })}</p>}
          </Rise>
        </>
      );
    case 'day': {
      const shown = card.entries.slice(0, card.photo ? 5 : 8);
      return (
        <>
          <Rise className="flex items-end justify-between gap-3 pr-1">
            <span className="text-[58px] leading-none tracking-tight">Day {card.n}</span>
            <span className={cn(BODY, 'leading-none pb-1.5 whitespace-nowrap')}>{dateLabel(card.date)}</span>
          </Rise>
          {card.photo && <Photo src={card.photo} className="w-full flex-1 min-h-0 mt-5" />}
          <div className={cn(card.photo ? 'mt-5 space-y-3' : 'mt-auto space-y-5')}>
            {shown.map(e => (
              <Rise key={e.key} className="flex gap-3 items-baseline">
                <span className="font-sans font-semibold text-[13px] tabular-nums w-10 flex-shrink-0">{e.time}</span>
                <span className={cn('min-w-0 leading-snug line-clamp-2', card.photo || shown.length > 5 ? 'text-[17px]' : 'text-[25px]')}>
                  {e.name}
                  {e.meal && <span className="font-sans font-medium text-[13px] ml-2 whitespace-nowrap">{mealLabel(e.meal)}</span>}
                </span>
              </Rise>
            ))}
            {card.entries.length > shown.length && <Rise className={cn(BODY, 'pl-[52px]')}>{t('還有 {n} 個', { n: card.entries.length - shown.length })}</Rise>}
          </div>
        </>
      );
    }
    case 'food': {
      const shown = card.entries.slice(0, 7);
      return (
        <>
          <Rise className={cn(H, 'pr-10')}>{t('這趟吃喝了')}</Rise>
          <div className={cn('mt-auto', shown.length > 4 ? 'space-y-3.5' : 'space-y-6')}>
            {shown.map(e => (
              <Rise key={e.key} className="flex items-center gap-3.5">
                {e.photo && <Photo src={e.photo} className="w-12 h-12 !rounded-xl flex-shrink-0" />}
                <span className="min-w-0">
                  <span className={cn('block leading-snug line-clamp-2', shown.length > 4 ? 'text-[18px]' : 'text-[24px]')}>{e.name}</span>
                  <span className="block font-sans font-medium text-[13px]">{dateLabel(e.date)} {mealLabel(e.meal!)}</span>
                </span>
              </Rise>
            ))}
            {card.entries.length > shown.length && <Rise className={BODY}>{t('還有 {n} 家', { n: card.entries.length - shown.length })}</Rise>}
          </div>
        </>
      );
    }
    case 'longest': {
      const { entry } = card;
      const h = Math.floor(entry.minutes! / 60);
      return (
        <>
          <Rise className={cn(H, 'pr-10')}>{t('待最久的地方')}</Rise>
          {entry.photo ? <Photo src={entry.photo} className="w-full flex-1 min-h-0 my-6" /> : <div className="flex-1" />}
          <Rise className="text-[46px] leading-none tracking-tight whitespace-nowrap">{t('{h} 小時 {m} 分', { h, m: entry.minutes! - h * 60 })}</Rise>
          <Rise className="mt-3 text-[22px] leading-tight text-balance">{entry.name}</Rise>
          <Rise className={cn(BODY, 'mt-3')}>{t('{date} {a} 到，{b} 才離開', { date: dateLabel(card.date), a: entry.time, b: entry.end! })}</Rise>
        </>
      );
    }
    case 'plan': {
      const parts = [
        { n: card.done, label: t('照計畫'), color: '#0F6E56' },
        { n: card.swapped, label: t('改去別處'), color: '#EF9F27' },
        { n: card.skipped, label: t('沒去'), color: '#D85A30' },
      ];
      return (
        <>
          <Rise className={cn(H, 'pr-10')}>{t('有照計畫走嗎？')}</Rise>
          <div className="flex-1" />
          <Rise className="tabular-nums leading-none tracking-tighter" style={{ fontSize: card.pct === 100 ? 104 : 128 }}><CountUp to={card.pct} />%</Rise>
          <Rise className={cn(H, '!text-[22px] mt-1')}>{t('的計畫有做到')}</Rise>
          <Rise className="flex h-6 rounded-full overflow-hidden mt-8">
            {parts.map(p => <span key={p.label} style={{ flexGrow: p.n, background: p.color }} />)}
          </Rise>
          <Rise className={cn(BODY, 'flex flex-wrap gap-x-5 gap-y-1 mt-4')}>
            {parts.map(p => (
              <span key={p.label} className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full" style={{ background: p.color }} />{p.label} {p.n}</span>
            ))}
          </Rise>
          <div className="flex-1" />
          {card.extra > 0 && <Rise className="text-[20px] leading-tight">{t('臨時加入')} {card.extra}</Rise>}
        </>
      );
    }
    case 'type':
      return (
        <>
          <Rise className={cn(BODY, 'pr-10')}>{t('你們這趟是')}</Rise>
          <Rise className="text-[46px] leading-[1.12] mt-2 text-balance">
            {card.rhythm && <span className="block">{t(card.rhythm)}</span>}
            <span className="block">{t(card.focus)}</span>
          </Rise>
          {card.photo ? <Photo src={card.photo} tilt={-2} className="w-full flex-1 min-h-0 my-7" /> : <div className="flex-1" />}
          <Rise className={BODY}>{card.reasons.map(([s, v]) => t(s, v)).join(getLang() === 'en' ? ' ' : '')}</Rise>
        </>
      );
    case 'poster':
      return <Poster trip={trip} cards={cards} onReplay={onReplay} />;
  }
}

/** The last card is the picture itself, so what is shared is what was seen. */
function Poster({ trip, cards, onReplay }: { trip: Trip; cards: Card[]; onReplay: () => void }) {
  const lang = useLang();
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let url = '';
    let live = true;
    const card = cards.find((c): c is Extract<Card, { kind: 'poster' }> => c.kind === 'poster')!;
    const type = cards.find((c): c is Extract<Card, { kind: 'type' }> => c.kind === 'type')!;
    drawPoster({
      title: trip.name,
      dates: `${format(parseISO(trip.start_date), 'yyyy.M.d')} – ${format(parseISO(trip.end_date), 'M.d')}`,
      photos: card.photos,
      tagline: [type.rhythm, type.focus].filter((s): s is string => !!s).map(s => t(s)).join(lang === 'en' ? ' ' : ''),
      stats: [[String(card.days), t('天')], [String(card.places), t('個地方')], [String(card.food), t('家餐廳')]],
    })
      .then(blob => {
        if (!live) return;
        url = URL.createObjectURL(blob);
        setFile({ file: new File([blob], 'trip-recap.png', { type: 'image/png' }), url });
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [trip, cards, lang]);

  const canShare = !!file && !!navigator.canShare?.({ files: [file.file] });
  const pill = 'h-12 rounded-full flex items-center justify-center gap-2 text-[15px]';
  return (
    <>
      <div className="flex-1 min-h-0 flex items-center justify-center mt-2">
        {file ? (
          <img src={file.url} alt={trip.name} className="max-w-full max-h-full rounded-2xl" />
        ) : (
          <span className={cn(BODY, 'flex items-center gap-2')}>
            {failed ? t('圖片做不出來，請再試一次') : <><Loader2 size={16} className="animate-spin" />{t('正在做分享圖…')}</>}
          </span>
        )}
      </div>
      <div className="flex gap-2.5 mt-5 cursor-default" onClick={e => e.stopPropagation()}>
        <button onClick={onReplay} aria-label={t('重播')} className={cn(pill, 'w-12 flex-shrink-0')} style={{ background: '#44403C' }}>
          <RotateCcw size={17} />
        </button>
        {file && (canShare ? (
          // Rejects when the share sheet is dismissed, which is not an error.
          <button onClick={() => navigator.share({ files: [file.file] }).catch(() => {})} className={cn(pill, 'flex-1')} style={{ background: '#FAC775', color: '#412402' }}>
            <Share2 size={17} />{t('分享圖片')}
          </button>
        ) : (
          <a href={file.url} download="trip-recap.png" className={cn(pill, 'flex-1')} style={{ background: '#FAC775', color: '#412402' }}>
            <Download size={17} />{t('下載圖片')}
          </a>
        ))}
      </div>
    </>
  );
}
