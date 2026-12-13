/** Auto-scrolls the page through the landing story, then lands on the request box. Any user input cancels it. */
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);
let raf = 0;

export function cancelTour() { cancelAnimationFrame(raf); document.documentElement.style.scrollBehavior = ""; }

export function runTour(crew: HTMLElement | null, opts: { crewMs?: number; stationMs?: number; onEnd?: (cancelled: boolean) => void } = {}) {
  cancelTour();
  const y = (el: Element | null) => (el ? el.getBoundingClientRect().top + scrollY : 0);
  const crewTop = y(crew), crewSpan = (crew?.offsetHeight ?? 0) - innerHeight;
  const station = document.querySelector<HTMLElement>(".station");
  const stTop = station ? y(station) : crewTop + crewSpan + innerHeight, stSpan = station ? station.offsetHeight - innerHeight : 0;
  const tryEl = document.getElementById("try"), end = tryEl ? y(tryEl) - 70 : stTop + stSpan;
  // [fromY, toY, ms, eased]
  const segs: [number, number, number, boolean][] = [
    [crewTop, crewTop + crewSpan, opts.crewMs ?? 26000, false],
    [crewTop + crewSpan, stTop, 1200, false],
    [stTop, stTop + stSpan, opts.stationMs ?? 20000, false],
    [stTop + stSpan, end, 2600, true],
  ];
  const root = document.documentElement; root.style.scrollBehavior = "auto";
  let done = false;
  const finish = (cancelled: boolean) => { if (done) return; done = true; cancelTour(); ["wheel", "touchstart", "keydown", "mousedown"].forEach((e) => removeEventListener(e, onUser)); opts.onEnd?.(cancelled); };
  const onUser = () => finish(true);
  ["wheel", "touchstart", "keydown", "mousedown"].forEach((e) => addEventListener(e, onUser, { passive: true }));
  const t0 = performance.now(), total = segs.reduce((a, s) => a + s[2], 0);
  scrollTo({ top: segs[0][0], behavior: "instant" as ScrollBehavior });
  const step = (now: number) => {
    let t = now - t0, yy = end;
    for (const [a, b, ms, e] of segs) { if (t <= ms) { yy = a + (b - a) * (e ? ease(clamp(t / ms)) : clamp(t / ms)); break; } t -= ms; }
    scrollTo({ top: yy, behavior: "instant" as ScrollBehavior });
    if (now - t0 < total) raf = requestAnimationFrame(step);
    else { finish(false); document.querySelector<HTMLTextAreaElement | HTMLInputElement>("#try textarea, #try input")?.focus({ preventScroll: true }); }
  };
  raf = requestAnimationFrame(step);
}
