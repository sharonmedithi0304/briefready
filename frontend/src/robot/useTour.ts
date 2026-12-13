import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Screen, Workflow } from "./context";
import { stopsFor, type Stop } from "./guide";

export interface TourApp { go: (screen: Screen) => void; demo: () => void }
export interface Box { x: number; y: number; w: number; h: number }
type Narration = { lines: string[]; at: number } | null;

const phone = () => innerWidth < 760;
const TAKEN_OVER = ["You've got the wheel.", "Press the tour button whenever you want me back."];

/** Runs the tour: moves the app between screens, scrolls to each target and tracks where it is. */
export function useTour(w: Workflow, app: TourApp, narration: Narration, say: (lines: string[]) => void, stop: () => void) {
  const [tour, setTour] = useState<{ stops: Stop[]; at: number } | null>(null);
  const [auto, setAuto] = useState(true);
  const [box, setBox] = useState<Box | null>(null);
  const [waiting, setWaiting] = useState(false); // the sample is being analysed
  const spoken = useRef<string[]>([]);
  const at = tour ? tour.stops[tour.at] : undefined;

  function visit(stops: Stop[], index: number, wf: Workflow = w) {
    const s = stops[index];
    if (wf.screen !== s.screen) app.go(s.screen);
    spoken.current = s.lines(wf);
    setBox(null);
    setTour({ stops, at: index });
    say(spoken.current);
  }
  const start = () => { setAuto(true); visit(stopsFor(!!w.points.length), 0); };
  const end = (farewell?: string[]) => { setTour(null); setBox(null); setWaiting(false); if (farewell) say(farewell); else stop(); };
  const back = () => { if (tour && tour.at > 0) { setAuto(false); visit(tour.stops, tour.at - 1); } };
  const next = () => {
    if (!tour || !at || waiting) return;
    if (at.demo && !w.points.length) { setWaiting(true); app.demo(); return; }
    if (tour.at + 1 < tour.stops.length) visit(tour.stops, tour.at + 1);
    else end();
  };
  const replay = () => { if (at) visit(tour!.stops, tour!.at); };

  // The sample has arrived: rebuild the remaining stops around the new brief and carry on.
  useEffect(() => {
    if (!waiting || w.busy) return;
    if (w.error) { end(["That did not work.", "Have a look at the message on screen."]); return; }
    if (!w.points.length) return;
    setWaiting(false);
    visit(stopsFor(true), 0);
  }, [waiting, w.busy, w.points.length, w.error]);

  // Clicking to another screen means the user has taken over.
  const screenWas = useRef(w.screen);
  useEffect(() => {
    const moved = screenWas.current !== w.screen;
    screenWas.current = w.screen;
    if (moved && at && !waiting && w.screen !== at.screen) end(TAKEN_OVER);
  }, [w.screen]);

  // Autoplay moves on once the lines are finished. It never presses the sample button for you.
  const finished = !!narration && narration.lines === spoken.current && narration.at >= narration.lines.length;
  useEffect(() => {
    if (!tour || !auto || !finished || (at?.demo && !w.points.length)) return;
    const timer = setTimeout(next, 900);
    return () => clearTimeout(timer);
  }, [finished, auto, tour?.at]);

  // Bring the target into view, then follow it. No animation loop: scroll, resize and a few settle checks.
  useLayoutEffect(() => {
    if (!at) return;
    const find = () => at.target.map((s) => document.querySelector<HTMLElement>(s)).find(Boolean);
    const measure = () => {
      const r = find()?.getBoundingClientRect();
      if (!r || !r.width) return setBox(null);
      const top = Math.max(r.top - 6, 62), bottom = Math.min(r.bottom + 6, innerHeight - 6);
      setBox(bottom - top > 30 ? { x: Math.max(4, r.left - 6), y: top, w: Math.min(innerWidth - 8, r.width + 12), h: bottom - top } : null);
    };
    const reveal = () => {
      const el = find();
      if (!el) return;
      if (at.id === "start") return scrollTo({ top: 0, behavior: "instant" }); // the opening screen is the top of the page
      const r = el.getBoundingClientRect();
      const space = phone() ? innerHeight * 0.5 : innerHeight;
      const top = r.height > space - 100 ? 74 : Math.max(74, (space - r.height) / 2);
      scrollTo({ top: scrollY + r.top - top, behavior: "instant" });
    };
    const show = () => { reveal(); measure(); };
    const frame = requestAnimationFrame(() => { if (at.enter) dispatchEvent(new Event(at.enter)); show(); });
    // A result that appears on arrival needs a second scroll; later checks only follow layout shifts.
    const checks = [setTimeout(at.enter ? show : measure, 150), ...[450, 1000].map((ms) => setTimeout(measure, ms))];
    addEventListener("scroll", measure, { passive: true });
    addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame); checks.forEach(clearTimeout);
      removeEventListener("scroll", measure); removeEventListener("resize", measure);
    };
  }, [at?.id]);

  // Arrow keys step through the tour and Escape leaves it, unless the user is typing.
  const keys = useRef({ next, back, end });
  keys.current = { next, back, end };
  const running = !!tour;
  useEffect(() => {
    if (!running) return;
    const on = (e: KeyboardEvent) => {
      if ((e.target as Element).matches?.("input, textarea, select")) return;
      if (e.key === "ArrowRight") keys.current.next();
      else if (e.key === "ArrowLeft") keys.current.back();
      else if (e.key === "Escape") keys.current.end();
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, [running]);

  return { stopAt: at, index: tour?.at ?? 0, total: tour?.stops.length ?? 0, box, auto, setAuto, waiting, start, end, back, next, replay };
}
