/**
 * The shareable picture at the end of the Wrapped cards, drawn by hand on a
 * canvas: html2canvas cannot read the oklch colours Tailwind v4 puts on the page.
 */

export const DISPLAY = '"Archivo Black", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

const FONT_CSS = 'https://fonts.googleapis.com/css2?family=Archivo+Black&family=Noto+Sans+TC:wght@900&display=swap';

/** Fetched when the cards are first opened; nothing else in the app uses these faces. */
let fontCss: Promise<void> | undefined;
export function loadDisplayFont(): Promise<void> {
  return (fontCss ??= new Promise(resolve => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = FONT_CSS;
    link.onload = link.onerror = () => resolve();
    document.head.appendChild(link);
  }));
}

/** Null when the host will not share the picture with a canvas; the poster goes on without it. */
const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), 8000);
    img.onload = () => (clearTimeout(timer), resolve(img));
    img.onerror = () => (clearTimeout(timer), resolve(null));
    // A copy the page already cached came without CORS headers; ask again.
    img.src = src + (src.includes('?') ? '&' : '?') + 'poster=1';
  });

function wrap(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  // Latin breaks between words, Chinese between any two characters.
  for (const w of text.match(/[⺀-鿿豈-﫿＀-￯]|[^\s⺀-鿿豈-﫿＀-￯]+\s*|\s+/g) ?? []) {
    if (line && ctx.measureText((line + w).trimEnd()).width > width) {
      lines.push(line.trimEnd());
      line = w.trimStart();
    } else line += w;
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

export async function drawPoster(p: {
  title: string;
  dates: string;
  photos: string[];
  tagline: string;
  stats: [value: string, label: string][];
}): Promise<Blob> {
  const W = 1080;
  const H = 1920;
  const M = 84;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  await loadDisplayFont();
  const text = [p.title, p.dates, p.tagline, ...p.stats.flat()].join('');
  const [images] = await Promise.all([
    Promise.all(p.photos.map(loadImage)).then(l => l.filter(i => i !== null)),
    document.fonts.load('400 80px "Archivo Black"', text).catch(() => {}),
    document.fonts.load('900 80px "Noto Sans TC"', text).catch(() => {}),
  ]);
  const font = (px: number) => (ctx.font = `900 ${px}px ${DISPLAY}`);

  ctx.fillStyle = '#A8325A';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#FBEAF0';

  // One line if it fits at a size still worth reading, so a title never drops a lone last character.
  let size = 132;
  let lines: string[];
  font(92);
  const oneLine = ctx.measureText(p.title).width <= W - M * 2;
  do {
    font(size);
    lines = wrap(ctx, p.title, W - M * 2);
    size -= 8;
  } while ((lines.length > (oneLine ? 1 : 3) || lines.some(l => ctx.measureText(l).width > W - M * 2)) && size > 48);
  const lh = (size + 8) * 1.08;
  lines.slice(0, 3).forEach((l, i) => ctx.fillText(l, M, 110 + i * lh));
  let y = 110 + Math.min(lines.length, 3) * lh + 18;
  font(40);
  ctx.fillText(p.dates, M, y);
  y += 100;

  const statsY = H - 320;
  ctx.fillStyle = '#FAC775';
  size = 92;
  do {
    font(size);
    lines = wrap(ctx, p.tagline, W - M * 2);
    size -= 6;
  } while (lines.length > 2 && size > 48);
  const tagLh = (size + 6) * 1.15;
  const tagY = statsY - 50 - lines.length * tagLh;
  lines.forEach((l, i) => ctx.fillText(l, M, tagY + i * tagLh));

  const gap = 20;
  const w = W - M * 2;
  const h = tagY - 60 - y;
  const half = (w - gap) / 2;
  const row = (h - gap) / 2;
  const slots: [number, number, number, number][] =
    images.length >= 4
      ? [[0, 0, half, row], [half + gap, 0, half, row], [0, row + gap, half, row], [half + gap, row + gap, half, row]]
      : images.length === 3
        ? [[0, 0, w, row], [0, row + gap, half, row], [half + gap, row + gap, half, row]]
        : images.length === 2
          ? [[0, 0, w, row], [0, row + gap, w, row]]
          : images.length === 1
            ? [[0, 0, w, h]]
            : [];
  slots.forEach(([sx, sy, sw, sh], i) => {
    const img = images[i];
    const k = Math.max(sw / img.naturalWidth, sh / img.naturalHeight);
    const cw = sw / k;
    const ch = sh / k;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(M + sx, y + sy, sw, sh, 36);
    ctx.clip();
    ctx.drawImage(img, (img.naturalWidth - cw) / 2, (img.naturalHeight - ch) / 2, cw, ch, M + sx, y + sy, sw, sh);
    ctx.restore();
  });

  ctx.fillStyle = '#FBEAF0';
  p.stats.forEach(([value, label], i) => {
    const x = M + (i * w) / p.stats.length;
    font(120);
    ctx.fillText(value, x, statsY);
    font(38);
    ctx.fillText(label, x, statsY + 136);
  });

  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('poster'))), 'image/png'));
}
