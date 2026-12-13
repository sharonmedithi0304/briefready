import { useEffect, useRef, useState } from "react";
import type { Spot } from "./guide";

/** Where the robot is (viewport pixels) and where its speech card sits, relative to the robot. */
export interface Place { x: number; y: number; w: number; h: number; cx: number; cy: number }
type Box = { left: number; top: number; right: number; bottom: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const NAV = 62;
const overlap = (a: Box, b: Box) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
const rects = (sel: string) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.bottom > NAV && r.top < innerHeight);

/** The things the speech card must not cover: whatever is being explained, and its neighbours. */
function keepClear(spot: Spot | null): { must: string; nice: string } {
  if (!spot) return { must: ".step, .xray, .crew-cap", nice: ".composer .panel, .st-rail" };
  if (spot.sel.startsWith(".step")) return { must: ".step", nice: ".composer .panel" };
  if (spot.sel.startsWith(".xray")) return { must: ".xray, .xray-note", nice: "" };
  if (spot.sel.startsWith(".st-rail")) return { must: ".st-rail, .st-blurb", nice: ".st-mid, .st-left" };
  if (spot.sel === ".crew-cap") return { must: ".crew-cap", nice: ".crew-pill" };
  return { must: spot.within ?? spot.sel, nice: "" };
}

export function placeFor(spot: Spot | null, cardW: number, cardH: number, last: { side: number }, corner = false, docked = false): Place {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const phone = vw < 760;
  // Docked (tour finished or minimised): a small round badge parked in the corner.
  const w = docked ? (phone ? 60 : 76) : phone ? 78 : 128, h = docked ? w : phone ? 94 : 150;
  let x = vw - w - (docked ? 16 : 12), y = vh - h - (docked ? 16 : 10); // parked in the corner

  const el = !phone && !docked && spot ? document.querySelector<HTMLElement>(spot.sel) : null;
  const r = el?.getBoundingClientRect();
  // Off screen, or so large that it has no "beside": stay in the corner.
  if (spot && !docked && r && r.width && r.bottom > NAV + 8 && r.top < vh - 10 && !(r.width > vw * 0.75 && r.height > vh * 0.6)) {
    const box = (spot.within && document.querySelector(spot.within)?.getBoundingClientRect()) || r;
    if (spot.side === "between") { x = r.right - w / 2; y = r.top + r.height / 2 - h * 0.62; } // the gap after a rail step
    else if (spot.side === "above" && r.top - h - 4 >= NAV) { x = r.left + r.width / 2 - w / 2; y = r.top - h - 4; }
    else if (spot.side === "above" && r.bottom + h + 4 <= vh) { x = r.left + r.width / 2 - w / 2; y = r.bottom + 4; }
    else if (box.right + w + 6 <= vw) { x = box.right + 6; y = r.top + r.height / 2 - h / 2; }
    else if (box.left - w - 6 >= 0) { x = box.left - w - 6; y = r.top + r.height / 2 - h / 2; }
    else if (r.top - h - 4 >= NAV) { x = r.right - w; y = r.top - h - 4; }
    else if (r.bottom + h + 4 <= vh) { x = r.right - w; y = r.bottom + 4; }
    x = clamp(x, 6, vw - w - 6);
    y = clamp(y, NAV + 2, vh - h - 6);
  }

  // The opening screen has its own robot, so only the subtitles show, in the bottom-right corner.
  if (corner) return { x, y, w, h, cx: Math.round(vw - 16 - Math.min(cardW, vw - 16) - x), cy: Math.round(vh - 16 - cardH - y) };

  // Try the card on every side of the robot and in the corners; take the spot that covers the least.
  const cw = Math.min(cardW, vw - 16), ch = cardH;
  const spots: [number, number][] = [
    [x + w / 2 - cw / 2, y - ch - 6], [x + w - cw, y - ch - 6], [x, y - ch - 6],
    [x - cw - 6, y + h / 2 - ch / 2], [x + w + 6, y + h / 2 - ch / 2],
    [x + w / 2 - cw / 2, y + h + 6], [x + w - cw, y + h + 6], [x, y + h + 6],
    [vw / 2 - cw / 2, vh - ch - 10], [8, vh - ch - 10], [vw - cw - 8, vh - ch - 10], [8, NAV + 6], [vw - cw - 8, NAV + 6],
  ];
  const { must, nice } = keepClear(spot);
  const hard = rects(must), soft = nice ? rects(nice) : [];
  const robot: Box = { left: x, top: y, right: x + w, bottom: y + h };
  const scored = spots.map(([l, t], i) => {
    const left = clamp(l, 8, vw - cw - 8), top = clamp(t, NAV + 2, Math.max(NAV + 2, vh - ch - 8));
    const card: Box = { left, top, right: left + cw, bottom: top + ch };
    // The subtitle box belongs next to the robot: the first eight spots touch it, the rest are a last resort.
    const far = i >= 8 ? 400000 : 0;
    const cost = far + hard.reduce((s, b) => s + overlap(card, b) * 40, 0) + soft.reduce((s, b) => s + overlap(card, b), 0)
      + overlap(card, robot) * 30 + Math.hypot(left + cw / 2 - x - w / 2, top + ch / 2 - y - h / 2) * 20;
    return { left, top, cost };
  });
  let best = scored.reduce((a, c, i) => (c.cost < scored[a].cost ? i : a), 0);
  // Stay on the same side while it is about as good, so the card does not hop as the text changes.
  if (scored[last.side] && scored[last.side].cost <= scored[best].cost + 3000) best = last.side;
  last.side = best;
  return { x: Math.round(x), y: Math.round(y), w, h, cx: Math.round(scored[best].left - x), cy: Math.round(scored[best].top - y) };
}

/** Follows the spot while the page scrolls or the text changes. CSS does the smooth flight between positions. */
export function useFloat(spot: Spot | null, card: React.RefObject<HTMLElement>, fallbackW: number, corner: boolean, docked = false): Place {
  const last = useRef({ side: 0 });
  const [place, setPlace] = useState(() => placeFor(null, fallbackW, 140, last.current));
  const key = spot ? `${spot.sel}|${spot.side}|${spot.within}` : "";
  useEffect(() => {
    const measure = () => setPlace((old) => {
      const next = placeFor(spot, card.current?.offsetWidth || fallbackW, card.current?.offsetHeight || 140, last.current, corner, docked);
      return JSON.stringify(old) === JSON.stringify(next) ? old : next;
    });
    measure();
    const timer = window.setInterval(measure, 150);
    addEventListener("resize", measure);
    addEventListener("scroll", measure, { passive: true });
    return () => { clearInterval(timer); removeEventListener("resize", measure); removeEventListener("scroll", measure); };
  }, [key, fallbackW, corner, docked]);
  return place;
}
