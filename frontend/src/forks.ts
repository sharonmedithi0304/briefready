import { Point, resolved } from "./model";

export interface Look {
  theme?: "bold" | "plain"; pages?: string[]; action?: string; extras?: string[];
  media?: "shoot" | "empty"; timeline?: string;
}
export interface Option { label: string; answer: string; look: Look }
export interface Fork { category: string; ask: string; options: [Option, Option] }

/** Hand-written possibilities, not predictions: each pair fits the same unsettled wording. First = what a client may picture. */
export const FORKS: Fork[] = [
  { category: "visual_style", ask: "What does it look like?", options: [
    { label: "Rich and expressive", answer: "Rich, expressive design with large imagery and a custom look", look: { theme: "bold" } },
    { label: "Plain and minimal", answer: "Plain, minimal design with mostly text and standard layout", look: { theme: "plain" } }] },
  { category: "scope", ask: "How big is it?", options: [
    { label: "Several pages", answer: "Several pages: Home, Menu, Gallery, About, Contact", look: { pages: ["Home", "Menu", "Gallery", "About", "Contact"] } },
    { label: "One page", answer: "A single page", look: { pages: ["Home"] } }] },
  { category: "features", ask: "What can visitors do?", options: [
    { label: "Order and pay online", answer: "Visitors can order and pay online", look: { action: "Order online", extras: ["Cart", "Online payment"] } },
    { label: "Just get in touch", answer: "Visitors can only view information and contact the business", look: { action: "Contact us", extras: ["Phone and map"] } }] },
  { category: "content", ask: "Who makes the content?", options: [
    { label: "Builder creates it", answer: "The builder produces the photos and text", look: { media: "shoot" } },
    { label: "Client sends it later", answer: "The client supplies photos and text; layout waits for them", look: { media: "empty" } }] },
  { category: "deadline", ask: "When is it live?", options: [
    { label: "Within days", answer: "Needed live within one week", look: { timeline: "Live within a week" } },
    { label: "In a few weeks", answer: "Needed live in about six weeks", look: { timeline: "Live in about six weeks" } }] },
];

export function worlds(points: Point[]) {
  const a: Look = {}, b: Look = {};
  const forks = FORKS.flatMap((fork) => {
    const items = points.filter((p) => p.category === fork.category);
    const open = items.find((p) => !resolved(p));
    const answered = items.find((p) => p.answer?.trim());
    const point = open ?? answered;
    if (!point) return [];
    const chosen = fork.options.find((o) => o.answer === point.answer);
    const done = !open;
    Object.assign(a, done ? chosen?.look : fork.options[0].look);
    Object.assign(b, done ? chosen?.look : fork.options[1].look);
    return [{ fork, point, done }];
  });
  return { a, b, forks };
}

export const isWebsite = (points: Point[]) =>
  points.some((p) => p.category === "deliverables" && p.quotes.some((q) => /web ?site|landing page|online store|portfolio|web page/i.test(q)));
