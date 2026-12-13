import { Point, resolved, SAMPLES } from "./model";

export interface Look {
  theme?: "bold" | "plain"; pages?: string[]; action?: string; extras?: string[];
  media?: "shoot" | "empty"; timeline?: string;
}
export interface Option { label: string; answer: string; look: Look }
export interface Fork { category: string; ask: string; options: [Option, Option]; requireAnswer?: boolean }

export type Kind = "website" | "app";

export type SceneId =
  | "florist"
  | "bakery"
  | "gym"
  | "hinglish"
  | "food"
  | "health"
  | "salon"
  | "shop"
  | "portfolio"
  | "realestate"
  | "edu"
  | "startup"
  | "generic";

export interface Scene {
  id: SceneId;
  badge: string;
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
  paletteIndex: number;
  domainFork: Fork;
}

const SCENES: Record<Exclude<SceneId, "generic">, Omit<Scene, "id">> = {
  florist: {
    badge: "✿ Florist",
    brand: "Bloom & Stem Florist",
    headline: "Fresh seasonal bouquets & same-day flower delivery",
    subline: "Hand-tied stems, occasion gifts & custom bouquet notes",
    plainHeadline: "Flower Shop — Bouquets & Hours",
    defaultAction: "Order a bouquet",
    mediaLabel: "Roses · Seasonal Blooms",
    emptyMediaLabel: "Flower photos coming later",
    cards: ["Hand-Tied Bouquets", "Wedding & Events", "Same-Day Delivery"],
    pages: ["Home", "Bouquets", "Occasions", "Delivery", "Contact"],
    defaultLay: 1,
    paletteIndex: 5,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "How are bouquets ordered and delivered?",
      options: [
        {
          label: "Same-day delivery + notes",
          answer: "Flower shop website with same-day local delivery slots, occasion filters and gift notes",
          look: { action: "Build a bouquet", extras: ["Delivery slots", "Gift note"] },
        },
        {
          label: "Catalog + pickup / WhatsApp",
          answer: "Flower catalog with store pickup or WhatsApp custom bouquet enquiry",
          look: { action: "Enquire on WhatsApp", extras: ["Store pickup", "Seasonal stems"] },
        },
      ],
    },
  },
  bakery: {
    badge: "🥐 Bakery",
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
    paletteIndex: 1,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Do customers order cakes online or just browse the menu?",
      options: [
        {
          label: "Custom cake orders",
          answer: "Bakery website with custom cake flavour requests, pickup date & advance booking",
          look: { action: "Order custom cake", extras: ["Flavour picker", "Pickup date"] },
        },
        {
          label: "Menu & store hours",
          answer: "Bakery menu showcase with daily timings and location only",
          look: { action: "Visit bakery", extras: ["Daily menu", "Map & hours"] },
        },
      ],
    },
  },
  gym: {
    badge: "⚡ Fitness",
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
    paletteIndex: 2,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Do members book classes online or enquire for a trial?",
      options: [
        {
          label: "Class schedule + trial signup",
          answer: "Gym website with live class schedule, membership plans and online trial booking",
          look: { action: "Book a class", extras: ["Class timetable", "Trial pass"] },
        },
        {
          label: "Facility & trainer showcase",
          answer: "Gym programs, transformation gallery and contact enquiry form only",
          look: { action: "Request callback", extras: ["Trainer bios", "Enquiry form"] },
        },
      ],
    },
  },
  hinglish: {
    badge: "✦ Local",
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
    paletteIndex: 4,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "ग्राहक आपसे कैसे जुड़ेंगे? (How will customers order or enquire?)",
      options: [
        {
          label: "Direct WhatsApp catalogue",
          answer: "Bilingual business website with WhatsApp catalogue and instant call/order links",
          look: { action: "WhatsApp पर ऑर्डर करें", extras: ["WhatsApp catalogue", "Instant call"] },
        },
        {
          label: "Info, photos & address",
          answer: "Simple bilingual business profile with photo gallery and store address only",
          look: { action: "Contact & Map", extras: ["Store timing", "Google Map"] },
        },
      ],
    },
  },
  food: {
    badge: "🍽 Dining",
    brand: "Saffron Table Kitchen",
    headline: "Signature dishes, table reservations & seasonal menus",
    subline: "Chef specials, dine-in bookings & takeaway menu",
    plainHeadline: "Restaurant — Menu & Location",
    defaultAction: "Reserve a table",
    mediaLabel: "Signature Dishes · Dining",
    emptyMediaLabel: "Food photos coming later",
    cards: ["Chef’s Menu", "Table Reservations", "Private Catering"],
    pages: ["Home", "Menu", "Reserve", "Gallery", "Contact"],
    defaultLay: 2,
    paletteIndex: 1,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Do diners reserve tables or order food online?",
      options: [
        {
          label: "Table booking + takeaway",
          answer: "Restaurant website with online table reservations and direct takeaway ordering",
          look: { action: "Book table / Order", extras: ["Table booking", "Takeaway"] },
        },
        {
          label: "Digital menu + phone booking",
          answer: "Restaurant menu display with timings and phone reservation only",
          look: { action: "Call to reserve", extras: ["PDF menu", "Directions"] },
        },
      ],
    },
  },
  health: {
    badge: "✚ Clinic",
    brand: "CareFirst Clinic",
    headline: "Trusted care, specialists & easy appointment booking",
    subline: "Verified doctors, patient guides & clear clinic hours",
    plainHeadline: "Clinic — Doctors & Timings",
    defaultAction: "Book appointment",
    mediaLabel: "Specialists · Care Team",
    emptyMediaLabel: "Clinic photos coming later",
    cards: ["Consultations", "Specialist Team", "Patient Guide"],
    pages: ["Home", "Treatments", "Doctors", "Appointments", "Contact"],
    defaultLay: 0,
    paletteIndex: 0,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "How should patients book clinic appointments?",
      options: [
        {
          label: "Doctor + time-slot booking",
          answer: "Clinic website with per-doctor time-slot booking and automated confirmations",
          look: { action: "Choose slot", extras: ["Doctor slots", "Reminders"] },
        },
        {
          label: "Callback request form",
          answer: "Clinic information site with a simple callback request form",
          look: { action: "Request callback", extras: ["Clinic hours", "Reception phone"] },
        },
      ],
    },
  },
  salon: {
    badge: "✧ Studio",
    brand: "Velvet Glow Studio",
    headline: "Hair, skin & bridal styling tailored to your look",
    subline: "Signature treatments, stylist lookbook & appointment slots",
    plainHeadline: "Salon — Services & Pricing",
    defaultAction: "Book a session",
    mediaLabel: "Lookbook · Treatments",
    emptyMediaLabel: "Studio photos coming later",
    cards: ["Hair & Styling", "Skin & Spa Rituals", "Bridal Packages"],
    pages: ["Home", "Services", "Lookbook", "Pricing", "Book"],
    defaultLay: 1,
    paletteIndex: 5,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Should clients book a specific stylist online?",
      options: [
        {
          label: "Stylist + service slot booking",
          answer: "Salon website with service selection, stylist calendar and bridal enquiry",
          look: { action: "Book stylist", extras: ["Stylist calendar", "Bridal form"] },
        },
        {
          label: "Rate card + WhatsApp booking",
          answer: "Salon service & price card with WhatsApp appointment requests",
          look: { action: "WhatsApp to book", extras: ["Rate card", "Lookbook"] },
        },
      ],
    },
  },
  shop: {
    badge: "🛍 Store",
    brand: "Loom & Craft Store",
    headline: "Curated collections with fast checkout & tracked shipping",
    subline: "Filterable catalogue, product zoom & secure payments",
    plainHeadline: "Store — Catalogue & Enquiry",
    defaultAction: "Shop collection",
    mediaLabel: "Featured Products",
    emptyMediaLabel: "Product photos coming later",
    cards: ["New Arrivals", "Bestsellers", "Shipping & Returns"],
    pages: ["Home", "Shop", "Collections", "Cart", "Contact"],
    defaultLay: 0,
    paletteIndex: 3,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "How big is the product catalogue and how do shoppers pay?",
      options: [
        {
          label: "Full cart + online checkout",
          answer: "E-commerce store with filterable catalogue, cart, online payment & shipping rules",
          look: { action: "Add to cart", extras: ["Online checkout", "Order tracking"] },
        },
        {
          label: "Mini showcase + enquiry",
          answer: "Small product showcase with direct WhatsApp / payment-link ordering",
          look: { action: "Enquire to buy", extras: ["Featured SKUs", "Direct enquiry"] },
        },
      ],
    },
  },
  portfolio: {
    badge: "◈ Portfolio",
    brand: "Studio Meridian",
    headline: "Selected work, case studies & visual storytelling",
    subline: "Full-bleed project gallery, client stories & availability",
    plainHeadline: "Portfolio — Work & Bio",
    defaultAction: "View case studies",
    mediaLabel: "Featured Case Study",
    emptyMediaLabel: "Project shots coming later",
    cards: ["Selected Projects", "Process & Bio", "Client Stories"],
    pages: ["Work", "About", "Journal", "Contact"],
    defaultLay: 2,
    paletteIndex: 2,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "How detailed should each portfolio project be?",
      options: [
        {
          label: "Full case-study pages",
          answer: "Portfolio site with dedicated case-study pages, high-res galleries and inquiry flow",
          look: { action: "Explore projects", extras: ["Case studies", "Filter tags"] },
        },
        {
          label: "Single grid + bio & contact",
          answer: "Clean project grid with short bio and contact form",
          look: { action: "Get in touch", extras: ["Work grid", "Short bio"] },
        },
      ],
    },
  },
  realestate: {
    badge: "⌂ Spaces",
    brand: "Crestline Spaces",
    headline: "Curated properties, floor plans & private viewings",
    subline: "Location highlights, virtual walkthroughs & advisor contact",
    plainHeadline: "Listings — Details & Inquiry",
    defaultAction: "Schedule a viewing",
    mediaLabel: "Property Showcase",
    emptyMediaLabel: "Property photos coming later",
    cards: ["Featured Spaces", "Floor Plans & Specs", "Book a Visit"],
    pages: ["Home", "Listings", "Neighborhood", "About", "Contact"],
    defaultLay: 2,
    paletteIndex: 1,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Do visitors search multiple listings or view one flagship project?",
      options: [
        {
          label: "Searchable listings + map",
          answer: "Property site with filterable listings, map pins and viewing scheduler",
          look: { action: "Filter listings", extras: ["Map search", "Visit booking"] },
        },
        {
          label: "Single project showcase",
          answer: "Single-property brochure website with floor plan download and enquiry form",
          look: { action: "Download brochure", extras: ["Floor plans", "Callback form"] },
        },
      ],
    },
  },
  edu: {
    badge: "✦ Academy",
    brand: "BrightPath Academy",
    headline: "Structured courses, mentors & batch admissions",
    subline: "Curriculum breakdown, faculty profiles & demo class signup",
    plainHeadline: "Academy — Courses & Admissions",
    defaultAction: "Book demo class",
    mediaLabel: "Classroom · Mentors",
    emptyMediaLabel: "Campus photos coming later",
    cards: ["Course Tracks", "Faculty & Results", "Batch Admissions"],
    pages: ["Home", "Courses", "Faculty", "Results", "Apply"],
    defaultLay: 0,
    paletteIndex: 3,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Is this an informational institute site or an online course portal?",
      options: [
        {
          label: "Admissions + student portal",
          answer: "Education site with course enrollment, online fee checkout and student login",
          look: { action: "Enroll now", extras: ["Student login", "Online fees"] },
        },
        {
          label: "Course info + demo signup",
          answer: "Course catalogue and faculty showcase with demo-class enquiry form",
          look: { action: "Request demo", extras: ["Syllabus PDF", "Batch dates"] },
        },
      ],
    },
  },
  startup: {
    badge: "▣ SaaS / App",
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
    paletteIndex: 3,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: "Who uses this app, and what permissions or live updates matter on day one?",
      options: [
        {
          label: "Multi-role SaaS + audit log",
          answer: "Web app with role-based login, live data stream, CSV export and admin audit log",
          look: { action: "Manage roles", extras: ["Role permissions", "Audit log"] },
        },
        {
          label: "Internal ops view (single role)",
          answer: "Internal dashboard with single-team login, manual refresh and core metrics only",
          look: { action: "Export report", extras: ["Single team", "Manual sync"] },
        },
      ],
    },
  },
};

function extractTopic(source: string): string | null {
  const m =
    source.match(/\bfor\s+(?:our|my|a|an|the)\s+([a-z0-9][a-z0-9 &'/-]{1,28}?)(?=\s+(?:with|website|site|app|store|shop|that|which|and|in|on|by|before)|[.,!?\n]|$)/i) ??
    source.match(/\b(?:need|want|build|create)\s+(?:a|an)\s+([a-z0-9][a-z0-9 &'/-]{1,24}?)\s+(?:web ?site|landing page|online store|portfolio|web ?page|app|dashboard)\b/i);
  if (!m) return null;
  const raw = m[1].replace(/\b(modern|simple|clean|nice|new|small|good)\b/gi, "").trim();
  if (raw.length < 3 || raw.length > 28) return null;
  return raw.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function sceneFor(source: string, kind: Kind): Scene {
  if (/flower|florist|bouquet|floral|rose|petal|bloom|nursery|plant shop/i.test(source)) return { id: "florist", ...SCENES.florist };
  if (/bakery|bread|pastry|cake|patisserie/i.test(source)) return { id: "bakery", ...SCENES.bakery };
  if (/\bgym\b|fitness|workout|trainer|crossfit|pilates|yoga/i.test(source)) return { id: "gym", ...SCENES.gym };
  if (/bhai|jaldi|baad mein|[\u0900-\u097F]/i.test(source)) return { id: "hinglish", ...SCENES.hinglish };
  if (/restaurant|caf[eé]|coffee|bistro|kitchen|catering|food|pizza|burger|dining/i.test(source)) return { id: "food", ...SCENES.food };
  if (/clinic|dental|dentist|doctor|medical|health|hospital|physio|therapy|pharmacy|vet|pet care/i.test(source)) return { id: "health", ...SCENES.health };
  if (/salon|spa|beauty|skincare|makeup|hair|barber|nail|bridal|parlou?r/i.test(source)) return { id: "salon", ...SCENES.salon };
  if (/online store|e-?commerce|webshop|boutique|jewelry|jewellery|clothing|fashion|apparel|merch|shop for/i.test(source)) return { id: "shop", ...SCENES.shop };
  if (/portfolio|photograph|wedding|architect|freelance|resume|cv|showcase|agency/i.test(source)) return { id: "portfolio", ...SCENES.portfolio };
  if (/real estate|property|apartment|villa|interior|construction|resort|hotel|travel|tour/i.test(source)) return { id: "realestate", ...SCENES.realestate };
  if (/school|coaching|course|academy|tutor|institute|learning|training|edtech/i.test(source)) return { id: "edu", ...SCENES.edu };
  if (kind === "app" || /dashboard|admin panel|custom login/i.test(source)) return { id: "startup", ...SCENES.startup };

  const topic = extractTopic(source);
  const label = topic ?? "Your Business";
  return {
    id: "generic",
    badge: topic ? `◆ ${topic}` : "◆ Website",
    brand: topic ? `${topic}` : "Client’s business",
    headline: topic ? `${topic} — built for your customers` : "Welcome to your new website",
    subline: topic ? `Key ${topic.toLowerCase()} offerings, trust & fast enquiry` : "Clear structure, key actions & stated pages",
    plainHeadline: topic ? `${topic} — Standard Info` : "Standard website layout",
    defaultAction: topic ? `Explore ${topic}` : "Main action",
    mediaLabel: topic ? `${topic} Showcase` : "",
    emptyMediaLabel: topic ? `${topic} photos coming later` : "Photos coming later",
    cards: topic ? [`${topic} Highlights`, "Pricing & Packages", "Contact & Hours"] : ["Featured offering", "Core details", "Contact & hours"],
    pages: ["Home", "Services", "Gallery", "About", "Contact"],
    defaultLay: 0,
    paletteIndex: Array.from(source).reduce((h, c) => (h * 31 + c.codePointAt(0)!) >>> 0, 7) % PALETTES.length,
    domainFork: {
      category: "deliverables",
      requireAnswer: true,
      ask: `What is the main goal of the ${label.toLowerCase()} site?`,
      options: [
        {
          label: "Bookings or direct orders",
          answer: `${label} website with online booking, order flow and customer confirmations`,
          look: { action: "Book / Order online", extras: ["Online flow", "Confirmations"] },
        },
        {
          label: "Showcase + contact enquiry",
          answer: `${label} informational showcase with service overview and contact enquiry form`,
          look: { action: "Contact us", extras: ["Overview", "Enquiry form"] },
        },
      ],
    },
  };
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
  const base = kind === "app" ? APP : WEBSITE;
  // A complete sample has already answered its domain question (the bakery asks for an online order form).
  const settled = SAMPLES.some((s) => s.settled && s.text === source);
  const list = [...base.slice(0, 3), ...(settled ? [] : [scene.domainFork]), ...base.slice(3)];
  const a: Look = {}, b: Look = {};
  // With nothing left to decide there is one shared picture; show it in full colour, not the plain placeholder.
  if (settled) { a.theme = "bold"; b.theme = "bold"; }
  const forks = list.flatMap((fork) => {
    const items = points.filter((p) => p.category === fork.category);
    const open = items.find((p) => !resolved(p));
    const answered = items.find((p) => p.answer?.trim());
    const point = fork.requireAnswer ? items[0] : (open ?? answered);
    if (!point) return [];
    const chosen = fork.options.find((o) => o.answer === point.answer);
    const done = fork.requireAnswer ? !!point.answer?.trim() : !open;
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
  { name: "Botanical Rose", g1: "#0b281c", g2: "#17543b", g3: "#328f68", ac: "#ff8fb8", ink: "#2d0716", fg: "#f4fff9" },
];
export const LAYOUTS = ["Classic", "Centred", "Editorial"];
export function paletteFor(source: string): number {
  return sceneFor(source, /dashboard|\bapp\b|application|portal/i.test(source) ? "app" : "website").paletteIndex;
}
