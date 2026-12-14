import { useEffect, useLayoutEffect, useRef } from "react";
import type { Screen } from "./robot/context";

/** What one browser history entry shows: a screen, and which brief (by its source text) was on it. */
export interface Place { screen: Screen; key: string }
interface Entry extends Place { br: true; idx: number }

/**
 * Makes the browser's Back and Forward arrows step through the app's screens.
 * Every new screen adds a history entry; going back hands that entry to `restore`,
 * which puts the screen back and returns what it was actually able to show.
 */
export function useBackButton(screen: Screen, key: string, restore: (place: Place) => Place) {
  const positions = useRef(new Map<number, number>()); // scroll position of each entry
  const here = useRef(0);
  const mounted = useRef(false);
  const latest = useRef({ screen, key, restore });
  latest.current = { screen, key, restore };

  useLayoutEffect(() => {
    const entry = history.state as Entry | null;
    const write = (idx: number): Entry => ({ br: true, screen, key, idx });
    if (!mounted.current || !entry?.br) {
      mounted.current = true;
      here.current = entry?.idx ?? 0;
      history.replaceState(write(here.current), "");
    } else if (entry.screen !== screen) {
      here.current = entry.idx + 1;
      positions.current.set(here.current, 0);
      history.pushState(write(here.current), "", location.pathname);
      // Each new screen starts at the top. The landing page is left alone so #try can scroll to the form.
      if (screen !== "landing") scrollTo({ top: 0, behavior: "instant" });
    } else if (entry.key !== key) {
      history.replaceState(write(entry.idx), "");
    }
  }, [screen, key]);

  useEffect(() => {
    history.scrollRestoration = "manual";
    const remember = () => { positions.current.set(here.current, scrollY); };
    const onPop = (e: PopStateEvent) => {
      const entry = e.state as Entry | null;
      if (!entry?.br) {
        // A link to an anchor such as #try added its own entry. Label it as the screen on show.
        here.current += 1;
        history.replaceState({ br: true, screen: latest.current.screen, key: latest.current.key, idx: here.current }, "");
        return;
      }
      here.current = entry.idx;
      const top = positions.current.get(entry.idx) ?? 0;
      const shown = latest.current.restore(entry);
      history.replaceState({ br: true, ...shown, idx: entry.idx }, "");
      // Return to where the user was on that screen. The landing page is tall and draws in stages,
      // so keep trying until the page is long enough, unless the user starts scrolling first.
      stopSettling();
      let tries = 0;
      const settle = () => {
        scrollTo({ top, behavior: "instant" });
        if (++tries < 20 && (Math.abs(scrollY - top) > 2 || tries < 6)) timer = window.setTimeout(settle, 100);
      };
      timer = window.setTimeout(settle, 30);
    };
    let timer = 0;
    const stopSettling = () => clearTimeout(timer);
    addEventListener("wheel", stopSettling, { passive: true });
    addEventListener("touchstart", stopSettling, { passive: true });
    addEventListener("scroll", remember, { passive: true });
    addEventListener("popstate", onPop);
    return () => {
      stopSettling();
      removeEventListener("scroll", remember); removeEventListener("popstate", onPop);
      removeEventListener("wheel", stopSettling); removeEventListener("touchstart", stopSettling);
    };
  }, []);
}
