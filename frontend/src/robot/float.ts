import { useEffect, useState } from "react";
import type { Spot } from "./guide";

/** Where the robot is, and on which side of it the speech card opens. All in viewport pixels. */
export interface Place { x: number; y: number; w: number; h: number; flip: "left" | "right"; drop: "up" | "down" }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function placeFor(spot: Spot | null, cardW: number, cardH: number): Place {
  const vw = document.documentElement.clientWidth, vh = innerHeight;
  const phone = vw < 760;
  const w = phone ? 78 : 128, h = phone ? 94 : 150;
  const parked: Place = { x: vw - w - 12, y: vh - h - 10, w, h, flip: "right", drop: "up" };
  if (phone || !spot) return parked;
  const el = document.querySelector<HTMLElement>(spot.sel);
  const r = el?.getBoundingClientRect();
  // Off screen, or so large that it has no "beside": stay in the corner.
  if (!r || !r.width || r.bottom < 70 || r.top > vh - 10 || (r.width > vw * 0.75 && r.height > vh * 0.6)) return parked;
  const box = (spot.within && document.querySelector(spot.within)?.getBoundingClientRect()) || r;
  let x: number, y: number, side: "left" | "right" | "over" = "over";
  const above = () => (r.top - h + 16 >= 64 ? r.top - h + 16 : r.bottom - 8);
  if (spot.side === "between") { x = r.right - w / 2; y = r.top + r.height / 2 - h * 0.62; } // the gap after a rail step
  else if (spot.side === "above") { x = r.left + r.width / 2 - w / 2; y = above(); }
  else if (box.right + w + 6 <= vw) { x = box.right + 6; y = r.top + r.height / 2 - h / 2; side = "right"; }
  else if (box.left - w - 6 >= 0) { x = box.left - w - 6; y = r.top + r.height / 2 - h / 2; side = "left"; }
  else { x = r.right - 24; y = above(); }
  x = clamp(x, 6, vw - w - 6);
  y = clamp(y, 64, vh - h - 6);
  // Open the card away from what is being explained when there is room.
  const flip = side === "right" && x + cardW <= vw ? "left" : side === "left" && x + w - cardW >= 0 ? "right" : x + w / 2 > vw / 2 ? "right" : "left";
  return { x: Math.round(x), y: Math.round(y), w, h, flip, drop: y - cardH >= 62 ? "up" : "down" };
}

/** Follows the spot while the page scrolls or settles. CSS does the smooth flight between positions. */
export function useFloat(spot: Spot | null, cardW: number, cardH: number): Place {
  const [place, setPlace] = useState(() => placeFor(null, cardW, cardH));
  const key = spot ? `${spot.sel}|${spot.side}|${spot.within}` : "";
  useEffect(() => {
    const measure = () => setPlace((old) => {
      const next = placeFor(spot, cardW, cardH);
      return JSON.stringify(old) === JSON.stringify(next) ? old : next;
    });
    measure();
    const timer = spot ? window.setInterval(measure, 150) : 0;
    addEventListener("resize", measure);
    addEventListener("scroll", measure, { passive: true });
    return () => { clearInterval(timer); removeEventListener("resize", measure); removeEventListener("scroll", measure); };
  }, [key, cardW, cardH]);
  return place;
}
