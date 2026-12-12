/** Auto-scrolls the page through the landing story, then lands on the request box. Any user input cancels it.
 *  The whole route is one continuous glide: per-section speeds are blended into a smooth speed curve, so the page
 *  eases in, never jolts between sections, and eases out into the request box. */
let raf = 0;

export function cancelTour() { cancelAnimationFrame(raf); document.documentElement.style.scrollBehavior = ""; }

export function runTour(crew: HTMLElement | null, opts: { crewMs?: number; stationMs?: number } = {}) {
  cancelTour();
  const y = (el: Element | null) => (el ? el.getBoundingClientRect().top + scrollY : 0);
  const crewTop = y(crew), crewSpan = (crew?.offsetHeight ?? 0) - innerHeight;
  const station = document.querySelector<HTMLElement>(".station");
  const stTop = station ? y(station) : crewTop + crewSpan + innerHeight, stSpan = station ? station.offsetHeight - innerHeight : 0;
  const tryEl = document.getElementById("try"), end = tryEl ? y(tryEl) - 70 : stTop + stSpan;
  // [fromY, toY, ms]: the pace of each part of the story (the station gets time to dwell on each of its five steps)
  const segs: [number, number, number][] = [
    [crewTop, crewTop + crewSpan, opts.crewMs ?? 26000],
    [crewTop + crewSpan, stTop, 2200],
    [stTop, stTop + stSpan, opts.stationMs ?? 20000],
    [stTop + stSpan, end, 3200],
  ];
  const DT = 16, PAD_IN = 700, PAD_OUT = 1000, WIN = Math.round(1500 / DT);
  const bins: number[] = [];
  for (let i = 0; i < PAD_IN / DT; i++) bins.push(0);
  for (const [a, b, ms] of segs) for (let i = 0; i < ms / DT; i++) bins.push((b - a) / ms);
  for (let i = 0; i < PAD_OUT / DT; i++) bins.push(0);
  // Two box blurs of the speed curve = a smooth (C1) acceleration profile with no jumps in speed.
  const blur = (a: number[]) => { const out = new Array(a.length).fill(0); let acc = 0; const h = Math.floor(WIN / 2);
    for (let i = -h; i < a.length + h; i++) { if (i + h < a.length) acc += a[i + h] ?? 0; if (i - h - 1 >= 0) acc -= a[i - h - 1]; if (i >= 0 && i < a.length) out[i] = acc / (2 * h + 1); } return out; };
  const speed = blur(blur(bins));
  const pos: number[] = [crewTop]; for (const v of speed) pos.push(pos[pos.length - 1] + v * DT);
  const scale = (end - crewTop) / Math.max(1e-6, pos[pos.length - 1] - crewTop);
  const total = (pos.length - 1) * DT;
  const at = (t: number) => { const f = Math.min(pos.length - 1, Math.max(0, t / DT)), i = Math.floor(f), j = Math.min(pos.length - 1, i + 1); return crewTop + (pos[i] + (pos[j] - pos[i]) * (f - i) - crewTop) * scale; };

  const root = document.documentElement; root.style.scrollBehavior = "auto";
  const stop = () => { cancelTour(); ["wheel", "touchstart", "keydown", "mousedown"].forEach((e) => removeEventListener(e, stop)); };
  ["wheel", "touchstart", "keydown", "mousedown"].forEach((e) => addEventListener(e, stop, { passive: true }));
  const t0 = performance.now();
  scrollTo({ top: crewTop, behavior: "instant" as ScrollBehavior });
  const step = (now: number) => {
    const t = now - t0;
    scrollTo({ top: t >= total ? end : at(t), behavior: "instant" as ScrollBehavior });
    if (t < total) raf = requestAnimationFrame(step);
    else { stop(); document.querySelector<HTMLTextAreaElement | HTMLInputElement>("#try textarea, #try input")?.focus({ preventScroll: true }); }
  };
  raf = requestAnimationFrame(step);
}
