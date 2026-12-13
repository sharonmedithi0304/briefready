import { Point, resolved } from "./model";

export interface Look {
  theme?: "bold" | "plain"; pages?: string[]; action?: string; extras?: string[];
  media?: "shoot" | "empty"; timeline?: string;
}
export interface Option { label: string; answer: string; look: Look }
export interface Fork { category: string; ask: string; options: [Option, Option] }

export type Kind = "website" | "app";

export interface Scene {
  id: "bakery" | "gym" | "hinglish" | "startup" | "generic";
  brand: string;
  headline: string;
  subline: string;
  plainHeadline: string;
  defaultAction: string;
  mediaLabel: string;
  emptyMediaLabel: string;
  cards: [string, string, string];
  pages: string[];
  defaultLay: number;
}

const SCENES: Record<Scene["id"], Omit<Scene, "id">> = {
  bakery: {
    brand: "Sweet Crumb Bakery",
    headline: "Warm loaves, pastries & custom cakes baked daily",
    subline: "Fresh morning bakes, celebration cakes & seasonal boxes",
    plainHeadline: "Bakery — Menu & Contact",
    defaultAction: "Order a cake",
    mediaLabel: "Pastries · Custom Cakes",
    emptyMediaLabel: "Bakery photos coming later",
    cards: ["Artisan Breads", "Celebration Cakes", "Morning Pastry Box"],
    pages: ["Home", "Menu", "Gallery", "About", "Contact"],
    defaultLay: 2,
  },
  gym: {
    brand: "IronPulse Gym",
    headline: "Strength, HIIT & coaching built for real results",
    subline: "Group sessions, certified trainers & transformation gallery",
    plainHeadline: "Gym — Classes & Contact",
    defaultAction: "Book free trial",
    mediaLabel: "Training Floor · Coaches",
    emptyMediaLabel: "Gym photos coming later",
    cards: ["HIIT & Strength", "1-on-1 Coaching", "Member Gallery"],
    pages: ["Home", "Classes", "Gallery", "Contact"],
    defaultLay: 0,
  },
  hinglish: {
    brand: "अपना बिज़नेस · Local Store",
    headline: "आपका बिज़नेस अब ऑनलाइन — तेज़ और आसान",
    subline: "Local storefront, direct WhatsApp enquiries & quick offers",
    plainHeadline: "Business Website — Info",
    defaultAction: "WhatsApp करें",
    mediaLabel: "Shop Photos · Deals",
    emptyMediaLabel: "Photos बाद में (coming later)",
    cards: ["हमारी सेवाएँ · Services", "ताज़ा ऑफ़र · Offers", "संपर्क · Location"],
    pages: ["Home", "Services", "Gallery", "Contact"],
    defaultLay: 1,
  },
  startup: {
    brand: "PulseOps Console",
    headline: "Live operations & admin control",
    subline: "Real-time stream, custom login & role permissions",
    plainHeadline: "Overview — Standard Console",
    defaultAction: "Manage users",
    mediaLabel: "Live stream active",
    emptyMediaLabel: "No live data connected yet",
    cards: ["Active Users · 1,420", "Live Events · 84/s", "Admin Queue · 12"],
    pages: ["Overview", "Live Feed", "Admin Panel", "Users", "Settings"],
    defaultLay: 0,
  },
  generic: {
    brand: "Client’s business",
    headline: "Welcome to your new website",
    subline: "Clear structure, key actions & stated pages",
    plainHeadline: "Standard website layout",
    defaultAction: "Main action",
    mediaLabel: "",
    emptyMediaLabel: "Photos coming later",
    cards: ["Featured offering", "Core details", "Contact & hours"],
    pages: ["Home", "Services", "Gallery", "About", "Contact"],
    defaultLay: 0,
  },
};

export function sceneFor(source: string, kind: Kind): Scene {
  if (/bakery|bread|pastry|cake/i.test(source)) return { id: "bakery", ...SCENES.bakery };
  if (/\bgym\b|fitness|workout|trainer/i.test(source)) return { id: "gym", ...SCENES.gym };
  if (/bhai|jaldi|baad mein|[\u0900-\u097F]/i.test(source)) return { id: "hinglish", ...SCENES.hinglish };
  if (kind === "app" || /dashboard|admin panel|custom login/i.test(source)) return { id: "startup", ...SCENES.startup };
  return { id: "generic", ...SCENES.generic };
}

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

export function kindOf(points: Point[]): Kind | null {
  const quoted = points.filter((p) => p.category === "deliverables").flatMap((p) => p.quotes).join(" ");
  if (/web ?site|landing page|online store|portfolio|web ?page/i.test(quoted)) return "website";
  return /dashboard|\bapp\b|application|portal|system|platform|admin panel/i.test(quoted) ? "app" : null;
}

export function worlds(points: Point[], kind: Kind, source = "") {
  const scene = sceneFor(source, kind);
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
    if (count) {
      look.pages = Array.from({ length: count }, (_, i) => scene.pages[i] ?? `${kind === "app" ? "Screen" : "Page"} ${i + 1}`);
    } else if (look.pages && look.pages.length > 1) {
      look.pages = scene.pages;
    }
    if (date) look.timeline = `Stated: ${date}`;
  }
  return { a, b, forks, scene };
}

export interface Palette { name: string; g1: string; g2: string; g3: string; ac: string; ink: string; fg: string }
/** Fixed demo palettes. The button cycles them; the starting one depends on the request. */
export const PALETTES: Palette[] = [
  { name: "Mint & Rose", g1: "#062f33", g2: "#0f7f86", g3: "#2fd3c3", ac: "#ff7eb6", ink: "#3a0b24", fg: "#effffd" },
  { name: "Espresso & Amber", g1: "#2b1409", g2: "#6d2c12", g3: "#b4561d", ac: "#ffb454", ink: "#2b1409", fg: "#fff5e8" },
  { name: "Iron & Volt", g1: "#0b0d12", g2: "#1c2230", g3: "#3a475f", ac: "#c6ff3d", ink: "#121800", fg: "#f2f5ff" },
  { name: "Indigo & Lilac", g1: "#14124a", g2: "#3a2fa8", g3: "#7a5cf0", ac: "#f9a8ff", ink: "#2a0a40", fg: "#f4f1ff" },
  { name: "Saffron & Teal", g1: "#4a1a00", g2: "#c2540a", g3: "#ff9f1c", ac: "#0f766e", ink: "#ffffff", fg: "#fff8ee" },
];
export const LAYOUTS = ["Classic", "Centred", "Editorial"];
export function paletteFor(source: string): number {
  if (/bakery/i.test(source)) return 1;
  if (/\bgym\b/i.test(source)) return 2;
  if (/dashboard/i.test(source)) return 3;
  if (/bhai|jaldi|[\u0900-\u097F]/i.test(source)) return 4;
  return Array.from(source).reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % PALETTES.length;
}
