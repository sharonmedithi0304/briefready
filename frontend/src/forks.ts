import { Point, resolved } from "./model";

export interface Look {
  theme?: "bold" | "plain"; pages?: string[]; action?: string; extras?: string[];
  media?: "shoot" | "empty"; timeline?: string;
}
export interface Option { label: string; answer: string; look: Look }
export interface Fork { category: string; ask: string; options: [Option, Option] }

/** Hand-written possibilities, not predictions: each pair fits the same unsettled wording. First = what a client may picture. */
const WEBSITE: Fork[] = [
  { category: "visual_style", ask: "What does it look like?", options: [
    { label: "Rich and expressive", answer: "Rich, expressive design with large imagery and a custom look", look: { theme: "bold" } },
    { label: "Plain and minimal", answer: "Plain, minimal design with mostly text and standard layout", look: { theme: "plain" } }] },
  { category: "scope", ask: "How big is it?", options: [
    { label: "Several pages", answer: "Several pages: Home, Services, Gallery, About, Contact", look: { pages: ["Home", "Services", "Gallery", "About", "Contact"] } },
    { label: "One page", answer: "A single page", look: { pages: ["Home"] } }] },
  { category: "features", ask: "What can visitors do?", options: [
    { label: "Book or buy online", answer: "Visitors can book or order and pay online", look: { action: "Book or buy online", extras: ["Online booking", "Online payment"] } },
    { label: "Just get in touch", answer: "Visitors can only view information and contact the business", look: { action: "Contact us", extras: ["Phone and map"] } }] },
  { category: "content", ask: "Who makes the content?", options: [
    { label: "Builder creates it", answer: "The builder produces the photos and text", look: { media: "shoot" } },
    { label: "Client sends it later", answer: "The client supplies photos and text; layout waits for them", look: { media: "empty" } }] },
  { category: "deadline", ask: "When is it live?", options: [
    { label: "Within days", answer: "Needed live within one week", look: { timeline: "Live within a week" } },
    { label: "In a few weeks", answer: "Needed live in about six weeks", look: { timeline: "Live in about six weeks" } }] },
];

const APP: Fork[] = [
  { category: "visual_style", ask: "How should it look?", options: [
    { label: "Polished product", answer: "Polished custom interface with visual charts", look: { theme: "bold" } },
    { label: "Plain utility", answer: "Plain utility interface using standard components", look: { theme: "plain" } }] },
  { category: "scope", ask: "How many screens?", options: [
    { label: "A full suite", answer: "Several screens: Overview, Reports, Users, Settings", look: { pages: ["Overview", "Reports", "Users", "Settings"] } },
    { label: "One screen", answer: "A single overview screen", look: { pages: ["Overview"] } }] },
  { category: "features", ask: "What does it actually do?", options: [
    { label: "Live, with roles", answer: "Data updates live, with role-based accounts and admin controls", look: { action: "Manage users", extras: ["Live updates", "Roles and permissions"] } },
    { label: "Basic viewing", answer: "One shared login, data refreshed manually, view only", look: { action: "Refresh", extras: ["Single login"] } }] },
  { category: "content", ask: "Where does the data come from?", options: [
    { label: "Connected systems", answer: "The builder connects existing data sources", look: { media: "shoot" } },
    { label: "Entered later", answer: "The client supplies or types in the data later", look: { media: "empty" } }] },
  { category: "deadline", ask: "When is it live?", options: WEBSITE[4].options },
];

export type Kind = "website" | "app";
export function kindOf(points: Point[]): Kind | null {
  const quoted = points.filter((p) => p.category === "deliverables").flatMap((p) => p.quotes).join(" ");
  if (/web ?site|landing page|online store|portfolio|web ?page/i.test(quoted)) return "website";
  return /dashboard|\bapp\b|application|portal|system|platform|admin panel/i.test(quoted) ? "app" : null;
}

export function worlds(points: Point[], kind: Kind) {
  const a: Look = {}, b: Look = {};
  const forks = (kind === "app" ? APP : WEBSITE).flatMap((fork) => {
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
  const said = (category: string) => points.find((p) => p.category === category && p.status === "confirmed");
  const count = Math.min(8, Number(said("scope")?.quotes.join(" ").match(/\d+/)?.[0] ?? 0));
  const date = said("deadline")?.quotes[0];
  for (const look of [a, b]) {
    if (count) look.pages = Array.from({ length: count }, (_, i) => `${kind === "app" ? "Screen" : "Page"} ${i + 1}`);
    if (date) look.timeline = `Stated: ${date}`;
  }
  return { a, b, forks };
}
