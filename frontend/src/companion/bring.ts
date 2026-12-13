/** Scrolls a real element to the middle of the screen: short hops are animated, long jumps are instant so they always land. */
export function bring(el: Element | null) {
  if (!el) return;
  const far = Math.abs(el.getBoundingClientRect().top - innerHeight / 2) > innerHeight * 1.5;
  el.scrollIntoView({ block: "center", behavior: (far ? "instant" : "smooth") as ScrollBehavior });
}
