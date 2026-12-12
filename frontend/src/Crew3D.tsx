import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { readinessOf, SAMPLES, savedFor } from "./model";
import { runTour } from "./tour";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const back = (x: number) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Frame-rate independent easing toward a goal (same feel at 60, 90 or 144 Hz). */
const damp = (cur: number, goal: number, rate: number, dt: number) => cur + (goal - cur) * (1 - Math.exp(-rate * dt));

/** Camera path: [progress, position, target]. */
const PATH: [number, number[], number[]][] = [
  [0.0, [-3.0, 3.4, 14], [-3.0, 1.2, 0]],
  [0.12, [-1.8, 3.5, 12], [-1.8, 1.2, 0]],
  [0.30, [-0.6, 3.6, 9.6], [-0.6, 1.1, 0]],
  [0.46, [-0.9, 3.9, 8.2], [-0.9, 1.4, 0]],
  [0.60, [0.0, 3.9, 8.2], [-0.2, 1.5, 0]],
  [0.68, [-0.8, 3.4, 11.5], [-0.8, 1.8, 0]],
  [0.80, [0.6, 3.3, 12.0], [0.6, 2.0, 0]],
  [0.90, [2.0, 3.8, 12.4], [2.4, 2.9, 0]],
  [1.0, [1.2, 4.4, 15.5], [1.2, 3.6, 0]],
];
/** Smooth camera: cubic Hermite through the keyframes, so speed never drops to zero between them (no stop-start). */
function pathAt(p: number, which: 1 | 2, out: THREE.Vector3) {
  const n = PATH.length; let i = 0; while (i < n - 2 && p > PATH[i + 1][0]) i++;
  const ta = PATH[i][0], tb = PATH[i + 1][0], h = tb - ta, u = clamp((p - ta) / h);
  const u2 = u * u, u3 = u2 * u, h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
  const tan = (j: number, c: number) => (j <= 0 || j >= n - 1 ? 0 : (PATH[j + 1][which][c] - PATH[j - 1][which][c]) / (PATH[j + 1][0] - PATH[j - 1][0]));
  const v = [0, 1, 2].map((c) => h00 * PATH[i][which][c] + h10 * h * tan(i, c) + h01 * PATH[i + 1][which][c] + h11 * h * tan(i + 1, c));
  return out.set(v[0], v[1], v[2]);
}
const CAPTIONS = [
  { at: 0, who: "THE LENS · READY", title: "", text: "" },
  { at: 0.14, who: "A MESSAGE ARRIVES", title: "A messy client message", text: "Friendly, short, and full of unknowns. This is where quotes go wrong." },
  { at: 0.30, who: "THE LENS · READING", title: "It reads every word", text: "It proposes the facts. It never decides what is true." },
  { at: 0.50, who: "THE LENS · VERIFYING", title: "Every quote is checked", text: "A claim only counts if it is found, character for character, in the client's own words." },
  { at: 0.64, who: "SORTING CLAIMS", title: "Every claim is sorted", text: "Confirmed, unclear, or never mentioned. Nothing is guessed." },
  { at: 0.78, who: "BRIEF ASSEMBLING", title: "The brief builds itself", text: "Solid blocks are backed by evidence. Hollow blocks are what the client never said." },
  { at: 0.90, who: "VERDICT READY", title: "A verdict before you quote", text: "Clear, evidence-backed, with nothing invented." },
];

function sprite(draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number, scale: number) {
  const cv = document.createElement("canvas"); cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext("2d")!; c.scale(2, 2); draw(c, w, h);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(scale, scale * h / w, 1); s.renderOrder = 10; return s;
}
function repaint(sp: THREE.Sprite, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number) {
  const cv = document.createElement("canvas"); cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext("2d")!; c.scale(2, 2); draw(c, w, h);
  const m = sp.material as THREE.SpriteMaterial; m.map?.dispose(); const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; m.map = tex; m.needsUpdate = true;
}
const pillDraw = (text: string, color: string, mark: string) => (c: CanvasRenderingContext2D) => {
  const W = 420, H = 64;
  c.fillStyle = "rgba(14,16,26,.94)"; c.strokeStyle = color; c.lineWidth = 3;
  c.beginPath(); c.roundRect(3, 3, W - 6, H - 6, 28); c.fill(); c.stroke();
  c.fillStyle = color; c.font = "700 30px Inter, system-ui, sans-serif"; c.textBaseline = "middle"; c.fillText(mark, 22, H / 2 + 1);
  c.fillStyle = "#f2f3f8"; c.font = "600 25px Inter, system-ui, sans-serif"; c.fillText(text.length > 26 ? text.slice(0, 25) + "…" : text, 58, H / 2 + 1);
};
function pill(text: string, color: string, mark: string) {
  const W = 420, H = 64;
  return sprite((c) => {
    c.fillStyle = "rgba(14,16,26,.94)"; c.strokeStyle = color; c.lineWidth = 3;
    c.beginPath(); c.roundRect(3, 3, W - 6, H - 6, 28); c.fill(); c.stroke();
    c.fillStyle = color; c.font = "700 30px Inter, system-ui, sans-serif"; c.textBaseline = "middle"; c.fillText(mark, 22, H / 2 + 1);
    c.fillStyle = "#f2f3f8"; c.font = "600 25px Inter, system-ui, sans-serif"; c.fillText(text.length > 26 ? text.slice(0, 25) + "…" : text, 58, H / 2 + 1);
  }, W, H, 1.9);
}

const mat = (color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.32, metalness: 0.12, ...o });

function makeRobot(accent: number) {
  const g = new THREE.Group();
  const hull = mat(0x23455a, { metalness: 0.55, roughness: 0.38 }), hull2 = mat(0x172f40, { metalness: 0.5, roughness: 0.45 });
  const dark = mat(0x07090f, { roughness: 0.2, metalness: 0.5 }), steel = mat(0x9aa4b8, { metalness: 0.85, roughness: 0.28 }), rubber = mat(0x101218, { roughness: 0.9, metalness: 0.1 });
  const glow = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.85 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xffc24b, emissive: 0xffc24b, emissiveIntensity: 1.4 });
  const add = <T extends THREE.Object3D>(o: T, parent: THREE.Object3D = g): T => { parent.add(o); return o; };
  const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };

  // Tracked base: two tread units on short struts
  for (const s of [-1, 1]) {
    const unit = add(new THREE.Group()); unit.position.set(s * 0.88, 0.34, 0);
    add(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.62, 1.7, 3, 0.2), rubber), unit);
    for (let i = 0; i < 7; i++) add(at(new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.07, 0.12), hull2), 0, 0.33, -0.72 + i * 0.24), unit);
    for (const z of [-0.62, 0, 0.62]) { const w = add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20), hull), s * 0.0, 0, z), unit) as THREE.Mesh; w.rotation.z = Math.PI / 2; const ring = add(at(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 20), glow), s * 0.26, 0, z), unit); ring.rotation.y = Math.PI / 2; }
    const strut = add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 12), steel)); strut.rotation.z = Math.PI / 2; strut.position.set(s * 0.58, 0.72, 0);
  }

  // Octagonal armoured body
  const body = add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.95, 1.0, 8, 1), hull), 0, 1.3, 0)) as THREE.Mesh; body.rotation.y = Math.PI / 8;
  add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.08, 8), dark), 0, 1.02, 0)).rotation.y = Math.PI / 8;
  add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.8, 0.24, 8), hull2), 0, 1.92, 0)).rotation.y = Math.PI / 8;
  // Chest plate with name tag
  add(at(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.38, 0.06, 3, 0.05), dark), 0, 1.38, 0.9));
  const tc = document.createElement("canvas"); tc.width = 256; tc.height = 96; { const c = tc.getContext("2d")!; c.fillStyle = "#06090f"; c.fillRect(0, 0, 256, 96); c.fillStyle = "#43e6a0"; c.font = "800 52px Inter, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SCOUT", 138, 50); c.fillStyle = "#ffc24b"; for (let i = 0; i < 3; i++) c.fillRect(22 + i * 11, 28, 6, 40); }
  const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
  add(at(new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.3), new THREE.MeshBasicMaterial({ map: tt })), 0, 1.38, 0.94));
  for (const [x, y] of [[-0.55, 1.0], [0.55, 1.0], [-0.62, 1.62], [0.62, 1.62]]) add(at(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.3, 0.04), glow), x, y, 0.82)).rotation.y = x < 0 ? 0.4 : -0.4;
  add(at(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), amber), 0.5, 1.5, 0.94));

  // Neck + binocular head
  add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.3, 14), steel), 0, 2.12, 0));
  const head = add(new THREE.Group()); head.position.y = 2.55;
  add(new THREE.Mesh(new RoundedBoxGeometry(1.55, 0.72, 0.9, 5, 0.3), hull), head);
  add(at(new THREE.Mesh(new RoundedBoxGeometry(1.2, 0.06, 0.7, 2, 0.03), hull2), 0, 0.37, 0.05), head);
  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const barrel = add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.4, 24), dark), s * 0.38, 0, 0.52), head) as THREE.Mesh; barrel.rotation.x = Math.PI / 2;
    const ring = add(at(new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.04, 10, 28), steel), s * 0.38, 0, 0.72), head); ring.rotation.y = 0;
    const lensBg = add(at(new THREE.Mesh(new THREE.CircleGeometry(0.27, 24), new THREE.MeshBasicMaterial({ color: 0x04060a })), s * 0.38, 0, 0.725), head); void lensBg;
    const eye = add(at(new THREE.Mesh(new THREE.CircleGeometry(0.19, 24), new THREE.MeshBasicMaterial({ color: accent })), s * 0.38, 0, 0.735), head) as THREE.Mesh; eyes.push(eye);
    add(at(new THREE.Mesh(new THREE.CircleGeometry(0.07, 14), new THREE.MeshBasicMaterial({ color: 0xd8fff0 })), s * 0.38 - 0.05, 0.06, 0.745), head);
  }
  add(at(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.03), amber), 0, -0.2, 0.46), head);
  // Antenna
  add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 8), steel), 0.55, 0.62, -0.1), head);
  const tip = add(at(new THREE.Mesh(new THREE.SphereGeometry(0.075, 12, 12), glow), 0.55, 1.0, -0.1), head);

  // Arms with claws: group rotates at the shoulder (rotation.z), claws open and close
  const arms: THREE.Group[] = [], claws: THREE.Group[][] = [];
  for (const s of [-1, 1]) {
    const a = add(new THREE.Group()); a.position.set(s * 1.0, 1.55, 0.05);
    add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 16), steel), a);
    add(at(new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.62, 0.26, 3, 0.07), hull), 0, -0.4, 0), a);
    add(at(new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 14), steel), 0, -0.74, 0), a);
    add(at(new THREE.Mesh(new RoundedBoxGeometry(0.22, 0.5, 0.22, 3, 0.06), hull2), 0, -1.02, 0), a);
    const pr: THREE.Group[] = [];
    for (const k of [-1, 1]) { const f = add(at(new THREE.Group(), 0, -1.28, 0), a) as THREE.Group; add(at(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.1), steel), k * 0.07, -0.15, 0), f).rotation.z = k * -0.12; pr.push(f); }
    arms.push(a); claws.push(pr);
  }
  return { g, head, eyes, arms, glow, claws, tip };
}

export default function Crew3D({ onReady }: { onReady?: () => void }) {
  const sample = useMemo(() => (SAMPLES.find((s) => s.name.startsWith("Gym")) ?? SAMPLES[0]).text, []);
  const result = savedFor(sample)?.analysis;
  const box = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), word = useRef<HTMLDivElement>(null), hero = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null);
  const prog = useRef(0);
  const [cap, setCap] = useState(0);
  const api = useRef<{ answer: (i: number, t: string) => void } | null>(null);
  const [sel, setSel] = useState<{ i: number; title: string; question: string; status: string } | null>(null);
  const [txt, setTxt] = useState("");
  const tipEl = useRef<HTMLDivElement | null>(null), tipXY = useRef("");
  useEffect(() => { if (tipEl.current) tipEl.current.style.transform = tipXY.current; }, []);
  const [tip, setTip] = useState<{ x: number; y: number; text: string } | null>(null);
  const seeBrief = () => { const b = [...document.querySelectorAll<HTMLButtonElement>("nav button")].find((x) => x.textContent?.trim().startsWith("Dashboard")); b?.click(); };
  const submit = (e: React.FormEvent) => { e.preventDefault(); if (sel && txt.trim()) { api.current?.answer(sel.i, txt.trim()); setSel(null); setTxt(""); } };

  useEffect(() => {
    const canvas = cv.current, section = box.current; if (!canvas || !section || !result) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x07080c, 18, 38);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 90);
    const key = new THREE.DirectionalLight(0xffffff, 1.2); key.position.set(4, 8, 6); scene.add(key);
    const glowLight = new THREE.PointLight(0x9b8cff, 30, 14); glowLight.position.set(0, 3, 2); scene.add(glowLight);

    // Desk
    const gridC = document.createElement("canvas"); gridC.width = gridC.height = 512; { const g = gridC.getContext("2d")!; g.fillStyle = "#0b0d16"; g.fillRect(0, 0, 512, 512); g.strokeStyle = "rgba(155,140,255,.22)"; g.lineWidth = 2; for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); } }
    const gridTex = new THREE.CanvasTexture(gridC); gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping; gridTex.repeat.set(8, 8); gridTex.colorSpace = THREE.SRGBColorSpace;
    const desk = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.85, metalness: 0.1, envMapIntensity: 0.15 })); desk.rotation.x = -Math.PI / 2; desk.position.y = -0.25; scene.add(desk);

    // Document (canvas texture, redrawn as the lens advances)
    const W = 1280, H = 800, PW = 6.6, PH = PW * H / W;
    const cc = document.createElement("canvas"); cc.width = W; cc.height = H; const cx = cc.getContext("2d")!;
    const cardTex = new THREE.CanvasTexture(cc); cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.anisotropy = 8;
    const doc = new THREE.Group(); doc.position.set(0, 0.9, 0); doc.rotation.x = -1.0; scene.add(doc);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(PW, PH), new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, toneMapped: false })); doc.add(paper);
    const spans = result.points.flatMap((pt) => pt.spans.map(([s, e]) => ({ s, e, status: pt.status, title: pt.title, quote: pt.quotes[0] }))).sort((a, b) => a.s - b.s);
    cx.font = "600 56px Inter, system-ui, sans-serif";
    type Tok = { t: string; x: number; y: number; w: number; s: number; status?: string; span?: number };
    const tokens: Tok[] = [];
    { let x = 70, y = 230, at = 0; for (const word of sample.split(/(\s+)/)) { const w = cx.measureText(word).width; if (/^\s+$/.test(word)) { x += w; at += word.length; continue; } if (x + w > W - 70) { x = 70; y += 92; } const si = spans.findIndex((q) => at >= q.s && at < q.e); tokens.push({ t: word, x, y, w, s: at, status: si >= 0 ? spans[si].status : undefined, span: si >= 0 ? si : undefined }); x += w; at += word.length; } }
    const miss = (result.radar?.items ?? []).filter((x) => !x.present).sort((a, b) => ({ High: 0, Medium: 1, Low: 2 }[a.severity] - { High: 0, Medium: 1, Low: 2 }[b.severity])).slice(0, 4);
    const sevCol = (s: string) => (s === "High" ? "#ff6b8a" : s === "Medium" ? "#ffc24b" : "#6ea8ff");
    let lastKey = "";
    const drawDoc = (cur: number, scanning: boolean, radN: number) => {
      const k = `${cur}-${scanning}-${radN}`; if (k === lastKey) return; lastKey = k;
      cx.clearRect(0, 0, W, H); cx.fillStyle = "rgba(13,15,27,.97)"; cx.strokeStyle = "rgba(155,140,255,.75)"; cx.lineWidth = 5; cx.beginPath(); cx.roundRect(5, 5, W - 10, H - 10, 36); cx.fill(); cx.stroke();
      cx.font = "700 28px Inter, system-ui, sans-serif"; cx.fillStyle = "#8f95ab"; cx.textBaseline = "alphabetic"; cx.fillText("CLIENT MESSAGE", 70, 100); cx.textAlign = "right"; cx.fillText("gym_request.txt", W - 70, 100); cx.textAlign = "left";
      cx.font = "600 56px Inter, system-ui, sans-serif";
      tokens.forEach((tk, i) => {
        const done = cur > 0 && i < cur;
        if (done && tk.status) { const c = tk.status === "confirmed" ? "67,230,160" : "255,107,138"; cx.save(); cx.shadowColor = `rgba(${c},.9)`; cx.shadowBlur = 22; cx.fillStyle = `rgba(${c},.2)`; cx.beginPath(); cx.roundRect(tk.x - 8, tk.y - 54, tk.w + 16, 74, 14); cx.fill(); cx.fillStyle = `rgb(${c})`; cx.fillRect(tk.x, tk.y + 14, tk.w, 5); cx.restore(); }
        if (scanning && i === cur) { cx.fillStyle = "rgba(155,140,255,.35)"; cx.beginPath(); cx.roundRect(tk.x - 8, tk.y - 56, tk.w + 16, 80, 14); cx.fill(); }
        cx.fillStyle = done || cur === 0 ? "#f2f3f8" : "#b9bdd2"; cx.fillText(tk.t, tk.x, tk.y);
      });
      if (radN > 0) {
        cx.font = "700 26px Inter, system-ui, sans-serif"; cx.fillStyle = "#8f95ab"; cx.fillText("NEVER MENTIONED", 70, 470);
        miss.slice(0, radN).forEach((m, i) => { const y = 495 + i * 76, c = sevCol(m.severity); cx.save(); cx.setLineDash([14, 10]); cx.strokeStyle = c; cx.lineWidth = 3; cx.shadowColor = c; cx.shadowBlur = 16; cx.beginPath(); cx.roundRect(70, y, W - 140, 62, 16); cx.stroke(); cx.restore(); cx.fillStyle = c; cx.font = "700 32px Inter, system-ui, sans-serif"; cx.fillText("\u25B2 " + m.label, 96, y + 42); cx.textAlign = "right"; cx.font = "700 24px Inter, system-ui, sans-serif"; cx.fillText(m.severity.toUpperCase(), W - 96, y + 41); cx.textAlign = "left"; });
      }
      cardTex.needsUpdate = true;
    };
    drawDoc(0, false, 0);
    const tokPos = (tk: Tok) => new THREE.Vector3(((tk.x + tk.w / 2) / W - 0.5) * PW, (0.5 - (tk.y - 20) / H) * PH, 0);

    // Lens (child of the document so it keeps the same tilt)
    const lens = new THREE.Group(); doc.add(lens);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x1a1e33, metalness: 0.8, roughness: 0.25 });
    const edgeMat = new THREE.MeshStandardMaterial({ color: 0x9b8cff, emissive: 0x9b8cff, emissiveIntensity: 2.2 });
    lens.add(new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.11, 20, 72), rimMat));
    lens.add(new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.022, 10, 72), edgeMat));
    const outer = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.014, 8, 72), edgeMat); lens.add(outer);
    const ret = document.createElement("canvas"); ret.width = ret.height = 256; { const g = ret.getContext("2d")!; g.strokeStyle = "rgba(190,180,255,.55)"; g.lineWidth = 2; for (let r = 40; r <= 120; r += 40) { g.beginPath(); g.arc(128, 128, r, 0, 6.283); g.stroke(); } g.beginPath(); g.moveTo(8, 128); g.lineTo(248, 128); g.moveTo(128, 8); g.lineTo(128, 248); g.stroke(); }
    const retTex = new THREE.CanvasTexture(ret);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.84, 48), new THREE.MeshBasicMaterial({ map: retTex, transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending })); lens.add(glass);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(0.84, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.06, depthWrite: false })); fill.position.z = -0.01; lens.add(fill);
    const handle = new THREE.Group(); handle.position.set(0.95, -0.95, 0); handle.rotation.z = Math.PI / 4; lens.add(handle);
    const hbody = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 2.1, 20), rimMat); hbody.position.y = -1.0; handle.add(hbody);
    const hstrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.5, 0.03), edgeMat); hstrip.position.set(0, -1.05, 0.12); handle.add(hstrip);
    const beamMat = new THREE.MeshBasicMaterial({ color: 0x9b8cff, transparent: true, opacity: 0.13, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const HOVER = 1.15; const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.1, HOVER, 36, 1, true), beamMat); beam.rotation.x = Math.PI / 2; beam.position.z = -HOVER / 2; lens.add(beam);
    const hit = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.16, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false })); hit.position.z = -HOVER + 0.01; lens.add(hit);
    const sweepMat = new THREE.MeshBasicMaterial({ color: 0x9b8cff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const sweep = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96), sweepMat); sweep.position.z = 0.02; doc.add(sweep);

    // Evidence chips with leader lines to the exact words
    const verifyToks = spans.map((sp, i) => ({ sp, tk: tokens.find((t) => t.span === i) })).filter((x) => x.tk && (x.sp.status === "confirmed" || x.sp.status === "unclear")) as { sp: (typeof spans)[number]; tk: Tok }[];
    const picks = [...verifyToks.filter((v) => v.sp.status === "confirmed").slice(0, 3), ...verifyToks.filter((v) => v.sp.status === "unclear").slice(0, 1)];
    const chipPos = [[-2.6, 3.55, -0.4], [0.0, 3.8, -0.9], [2.6, 3.55, -0.4], [3.6, 2.5, 0.2]];
    scene.updateMatrixWorld(true);
    const chips = picks.map((v, n) => {
      const ok = v.sp.status === "confirmed"; const s = pill(`${v.sp.title}: ${v.sp.quote}`, ok ? "#43e6a0" : "#ff6b8a", ok ? "\u2713" : "!");
      s.position.set(chipPos[n][0], chipPos[n][1], chipPos[n][2]); s.scale.setScalar(0.0001); scene.add(s);
      const target = doc.localToWorld(tokPos(v.tk).setZ(0.02));
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([s.position.clone(), target]), new THREE.LineBasicMaterial({ color: ok ? 0x43e6a0 : 0xff6b8a, transparent: true, opacity: 0 })); scene.add(line);
      return { s, line, at: (verifyToks.indexOf(v) + 0.6) / verifyToks.length };
    });
    const ready = readinessOf(result.points, result.risk_profile), verdictText = (result.risk_profile?.quote_confidence ?? "Do not quote blind").toUpperCase();
    const stampDraw = (txt: string, pct: number, hex: string, bg: string) => (c: CanvasRenderingContext2D, w: number, h: number) => { c.fillStyle = bg; c.strokeStyle = hex; c.lineWidth = 6; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 36); c.fill(); c.stroke(); c.fillStyle = hex; c.textAlign = "center"; c.font = "800 66px Inter, system-ui, sans-serif"; c.fillText(txt, w / 2, 100); c.fillStyle = "#f2f3f8"; c.font = "600 42px Inter, system-ui, sans-serif"; c.fillText(`${pct}% ready to quote`, w / 2, 168); };
    const stamp = sprite(stampDraw(verdictText, ready, "#ff6b8a", "rgba(40,10,20,.95)"), 900, 210, 4.6);
    stamp.position.set(4.7, 7.3, 0.8); stamp.scale.setScalar(0.0001); scene.add(stamp);

    // Finale: claims sort into three gates and assemble into a tower, one block per brief category
    type St = "confirmed" | "unclear" | "missing";
    const STC: Record<St, { hex: string; col: number; mark: string; name: string }> = {
      confirmed: { hex: "#43e6a0", col: 0x43e6a0, mark: "\u2713", name: "CONFIRMED" },
      unclear: { hex: "#ff6b8a", col: 0xff6b8a, mark: "!", name: "UNCLEAR" },
      missing: { hex: "#ffc24b", col: 0xffc24b, mark: "\u25CB", name: "MISSING" },
    };
    const ORDER: St[] = ["confirmed", "unclear", "missing"], GX = 0.4, TX = 4.7, gateY: Record<St, number> = { confirmed: 3.1, unclear: 1.7, missing: 0.3 };
    const cats = ORDER.flatMap((st) => result.points.filter((pt) => pt.status === st).map((pt) => ({ pt, st })));
    const count = (st: St) => cats.filter((c) => c.st === st).length;
    const gateDraw = (st: St, n: number) => (c: CanvasRenderingContext2D, w: number, h: number) => { const k = STC[st]; c.fillStyle = "rgba(12,14,24,.95)"; c.strokeStyle = k.hex; c.lineWidth = 4; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 28); c.fill(); c.stroke(); c.fillStyle = k.hex; c.beginPath(); c.arc(62, h / 2, 34, 0, 6.283); c.fill(); c.fillStyle = "#0b0d14"; c.font = "800 40px Inter, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(k.mark, 62, h / 2 + 2); c.textAlign = "left"; c.fillStyle = "#f2f3f8"; c.font = "800 32px Inter, system-ui, sans-serif"; c.fillText(k.name, 118, h / 2 - 14); c.fillStyle = k.hex; c.font = "700 27px Inter, system-ui, sans-serif"; c.fillText(`${n} ${n === 1 ? "category" : "categories"}`, 118, h / 2 + 22); };
    const gates = ORDER.map((st) => {
      const sp = sprite(gateDraw(st, count(st)), 460, 130, 2.5);
      sp.position.set(GX, gateY[st], 0.5); sp.scale.setScalar(0.0001); scene.add(sp); return { sp, st };
    });
    const towerY = (j: number) => 0.3 + j * 0.62, midY = towerY((cats.length - 1) / 2);
    const lanes = ORDER.flatMap((st) => [
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(-2.4, 1.1, 0.2), new THREE.Vector3(-1.5, gateY[st], 0.4), new THREE.Vector3(GX - 1.3, gateY[st], 0.5)),
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(GX + 1.3, gateY[st], 0.5), new THREE.Vector3(2.6, gateY[st], 0.5), new THREE.Vector3(TX - 1.7, midY, 0.6)),
    ].map((cu) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(cu.getPoints(28)), new THREE.LineBasicMaterial({ color: STC[st].col, transparent: true, opacity: 0 })); scene.add(l); return l; }));
    const tower = new THREE.Group(); tower.visible = false; scene.add(tower);
    const baseDisc = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.14, 48), mat(0x10121e, { metalness: 0.3, roughness: 0.5, envMapIntensity: 0.3 })); baseDisc.position.set(TX, 0.05, 0); tower.add(baseDisc);
    const baseRing = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.025, 8, 64), edgeMat); baseRing.rotation.x = Math.PI / 2; baseRing.position.set(TX, 0.13, 0); tower.add(baseRing);
    const boxGeo = new RoundedBoxGeometry(3.1, 0.5, 1.9, 3, 0.08), edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(3.1, 0.5, 1.9));
    const blocks = cats.map(({ pt, st }, j) => {
      const g = new THREE.Group(); g.position.set(TX, towerY(j), 0); g.visible = false; scene.add(g);
      const k = STC[st]; let solid: THREE.MeshStandardMaterial | null = null;
      solid = new THREE.MeshStandardMaterial({ color: k.col, emissive: k.col, emissiveIntensity: st === "missing" ? 0.12 : 0.35, transparent: true, opacity: 0, roughness: 0.2, metalness: 0.1, depthWrite: false }); g.add(new THREE.Mesh(boxGeo, solid));
      const lm = st === "missing" ? new THREE.LineDashedMaterial({ color: k.col, dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0, linewidth: 2 }) : new THREE.LineBasicMaterial({ color: k.col, transparent: true, opacity: 0 });
      const ln = new THREE.LineSegments(edgeGeo, lm); if (st === "missing") ln.computeLineDistances(); g.add(ln);
      const hit = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.5, 1.9), new THREE.MeshBasicMaterial({ visible: false })); g.add(hit);
      const ft = tokens.find((t) => t.span !== undefined && spans[t.span].title === pt.title);
      const label = st === "missing" ? pt.title : `${pt.title}: ${pt.quotes[0] ?? ""}`;
      const s = pill(label, k.hex, k.mark); s.scale.setScalar(0.0001); scene.add(s);
      return { g, solid, lm, ln, hit, pt, s, st, flash: 0, y: towerY(j), startLocal: ft ? tokPos(ft) : new THREE.Vector3(0, -1.3, 0), gate: new THREE.Vector3(GX, gateY[st], 0.6), rest: new THREE.Vector3(TX, towerY(j), 1.0) };
    });

    // Interactive finale: click a hollow/unclear block, answer it, watch it solidify
    const openCount = () => blocks.filter((b) => b.st !== "confirmed").length;
    const base = ready, after = savedFor(sample)?.after?.risk_profile?.readiness_score ?? Math.round(base + (100 - base) * 0.6);
    const startOpen = openCount();
    const refresh = () => {
      const answeredN = startOpen - openCount(), pct = Math.min(100, Math.round(base + ((after - base) * answeredN) / Math.max(1, startOpen)));
      const [txt, hex, bg] = pct >= 80 ? ["SAFE TO QUOTE", "#43e6a0", "rgba(8,40,26,.95)"] : pct >= 40 ? ["CLARIFY BEFORE QUOTING", "#ffc24b", "rgba(40,30,8,.95)"] : [verdictText, "#ff6b8a", "rgba(40,10,20,.95)"];
      repaint(stamp, stampDraw(txt, pct, hex, bg), 900, 210);
      gates.forEach((gt) => repaint(gt.sp, gateDraw(gt.st, blocks.filter((b) => b.st === gt.st).length), 460, 130));
    };
    api.current = {
      answer: (i, text) => {
        const bl = blocks[i]; if (!bl || bl.st === "confirmed") return;
        bl.st = "confirmed"; const k = STC.confirmed; bl.solid.color.set(k.col); bl.solid.emissive.set(k.col); bl.solid.emissiveIntensity = 0.35;
        const lm2 = new THREE.LineBasicMaterial({ color: k.col, transparent: true, opacity: 1 }); bl.ln.material = lm2; bl.lm = lm2; bl.flash = 1;
        repaint(bl.s, pillDraw(`${bl.pt.title}: ${text}`, k.hex, k.mark), 420, 64); refresh();
      },
    };
    const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(); let hov = -1;
    const pick = (e: PointerEvent | MouseEvent) => {
      if (smooth < 0.9) return -1; const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(blocks.filter((b) => b.st !== "confirmed" && b.g.visible).map((b) => b.hit), false); return hits.length ? blocks.findIndex((b) => b.hit === hits[0].object) : -1;
    };
    let tipKey = "";
    const showTip = (e: PointerEvent, text: string | null) => { const k = text ?? ""; if (k !== tipKey) { tipKey = k; setTip(text ? { x: 0, y: 0, text } : null); } if (text) { const r = canvas.getBoundingClientRect(); tipXY.current = `translate(${Math.min(e.clientX - r.left + 14, r.width - 280)}px, ${e.clientY - r.top + 16}px)`; if (tipEl.current) tipEl.current.style.transform = tipXY.current; } };
    const onMove = (e: PointerEvent) => {
      hov = pick(e); canvas.style.cursor = hov >= 0 ? "pointer" : "";
      if (hov >= 0) { showTip(e, `Click to answer: ${blocks[hov].pt.title}`); return; }
      const r = canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera);
      if (ray.intersectObject(bot.g, true).length) { showTip(e, "Scout: I only point at what the client actually wrote."); return; }
      if (smooth >= 0.5) { const h = ray.intersectObject(paper, false)[0]; if (h?.uv) { const u = h.uv.x * W, v = (1 - h.uv.y) * H; const tk = tokens.find((t) => t.span !== undefined && u >= t.x - 8 && u <= t.x + t.w + 8 && v >= t.y - 56 && v <= t.y + 20); if (tk && tk.span !== undefined) { const sp = spans[tk.span]; showTip(e, sp.status === "confirmed" ? `Verified: "${sp.quote}" found in the client's words at characters ${sp.s}\u2013${sp.e}` : `Unclear: "${sp.quote}" is vague (${sp.title}). Needs a question.`); return; } } }
      showTip(e, null);
    };
    const onClick = (e: MouseEvent) => { const i = pick(e); if (i >= 0) { const b = blocks[i]; setSel({ i, title: b.pt.title, question: b.pt.question ?? `What is the ${b.pt.title.toLowerCase()}?`, status: b.st }); } };
    canvas.addEventListener("pointermove", onMove); canvas.addEventListener("click", onClick); const onLeave = () => showTip(new PointerEvent("pointerleave"), null); canvas.addEventListener("pointerleave", onLeave);

    // Mini robot: watches the lens
    const bot = makeRobot(0x43e6a0); bot.g.scale.setScalar(0.46); bot.g.position.set(3.7, -0.1, 1.2); bot.g.rotation.y = 0.3; scene.add(bot.g);

    // Dust
    const N = 90, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { dp[i * 3] = (Math.random() - 0.5) * 18; dp[i * 3 + 1] = Math.random() * 8; dp[i * 3 + 2] = (Math.random() - 0.5) * 12; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false })); scene.add(dust);

    const fit = () => { const w = innerWidth, h = innerHeight - 60; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    fit(); addEventListener("resize", fit);
    const onScroll = () => { const r = section.getBoundingClientRect(); prog.current = clamp(-r.top / Math.max(1, r.height - innerHeight)); };
    onScroll(); addEventListener("scroll", onScroll, { passive: true });

    let visible = true; const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "100px" }); io.observe(section);
    const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), look = new THREE.Vector3(), ptmp = new THREE.Vector3(), lensGoal = new THREE.Vector3(3.7, 0.6, 1.6), lensCur = lensGoal.clone();
    const wp = new THREE.Vector3();
    let capNow = -1, raf = 0, smooth = prog.current, lastT = 0, botInit = false; const clock = new THREE.Clock();
    const frame = () => {
      raf = requestAnimationFrame(frame); if (!visible || document.hidden) return;
      const t = clock.getElapsedTime(), dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t; smooth = damp(smooth, prog.current, 5.2, dt); const p = smooth;
      pathAt(p, 1, camPos); pathAt(p, 2, camTgt);
      camPos.z += Math.max(0, 1.75 / camera.aspect - 1) * 4;
      camera.position.copy(camPos).add(look.set(Math.sin(t * 0.3) * 0.08, Math.cos(t * 0.25) * 0.05, 0)); camera.lookAt(camTgt);
      const wd = ease((p - 0.02) / 0.13);
      if (word.current) { word.current.style.opacity = String(1 - wd); word.current.style.transform = `translate(-50%,-50%) scale(${1 + wd * 0.9})`; word.current.style.filter = `blur(${wd * 14}px)`; }
      if (hero.current) { hero.current.style.opacity = String(1 - clamp(p / 0.08)); hero.current.style.pointerEvents = p > 0.08 ? "none" : "auto"; }
      if (bar.current) bar.current.style.width = `${p * 100}%`;

      const enter = ease((p - 0.1) / 0.2); doc.position.y = 0.9 + (1 - enter) * -0.9 + Math.sin(t * 1.1) * 0.03; (paper.material as THREE.MeshBasicMaterial).opacity = enter; paper.visible = enter > 0.01;
      // stage progress
      const scan = clamp((p - 0.30) / 0.2), verify = clamp((p - 0.50) / 0.1);
      const cur = Math.min(tokens.length - 1, Math.floor(scan * tokens.length));
      const scanning = scan > 0 && scan < 1;
      if (p < 0.30) lensGoal.set(3.7, 0.6, 1.6);
      else if (p < 0.50) { const f = Math.min(tokens.length - 1, scan * tokens.length), a = Math.floor(f), b = Math.min(tokens.length - 1, a + 1); lensGoal.copy(tokPos(tokens[a])).lerp(tokPos(tokens[b]), f - a).setZ(HOVER); }
      else if (p < 0.60) { const f = Math.min(verifyToks.length - 1, verify * verifyToks.length), a = Math.floor(f), b = Math.min(verifyToks.length - 1, a + 1); lensGoal.copy(tokPos(verifyToks[a].tk)).lerp(tokPos(verifyToks[b].tk), ease(f - a)).setZ(HOVER); }
      else lensGoal.set(3.7, 2.2, 2.3);
      lensCur.lerp(lensGoal, 1 - Math.exp(-6 * dt)); lens.position.copy(lensCur).add(ptmp.set(0, Math.sin(t * 2) * 0.03, Math.sin(t * 1.7) * 0.04));
      const lensOut = ease((p - 0.6) / 0.06); lens.scale.setScalar(Math.max(0.0001, 1 - lensOut)); lens.visible = lensOut < 0.999;
      lens.rotation.z = Math.sin(t * 0.9) * 0.05; const onPaper = p >= 0.30 && p < 0.60; beamMat.opacity = damp(beamMat.opacity, onPaper ? 0.16 : 0.02, 9, dt); hit.visible = onPaper;
      beam.position.z = -lens.position.z / 2; beam.scale.set(1, lens.position.z / HOVER, 1); hit.position.z = -lens.position.z + 0.01;
      edgeMat.color.set(p > 0.5 && p < 0.6 ? 0x43e6a0 : 0x9b8cff); edgeMat.emissive.copy(edgeMat.color);
      drawDoc(p >= 0.5 ? tokens.length : cur, scanning, 0);
      sweep.visible = false;
      // chips + leader lines (fade out before the sort)
      const chipFade = 1 - ease((p - 0.6) / 0.05);
      chips.forEach((c, n) => { const s = (p > 0.48 ? back((verify - c.at + 0.12) / 0.22) : 0) * chipFade; c.s.scale.set(s * 1.9, s * 1.9 * 64 / 420, 1); c.s.position.y = chipPos[n][1] + Math.sin(t * 1.4 + n) * 0.05; (c.line.material as THREE.LineBasicMaterial).opacity = clamp(s) * 0.7; });
      // finale: the message moves left, claims sort into gates, then assemble into the tower
      const mv = ease((p - 0.6) / 0.08); doc.position.x = -4.4 * mv; doc.scale.setScalar(1 - 0.4 * mv); doc.updateMatrixWorld(true);
      const sortT = (p - 0.64) / 0.12, asmT = (p - 0.78) / 0.1;
      lanes.forEach((l) => { (l.material as THREE.LineBasicMaterial).opacity = clamp(sortT * 2) * 0.5; });
      gates.forEach((gt) => { const q = back(sortT * 1.6); gt.sp.scale.set(q * 2.5, q * 2.5 * 130 / 460, 1); });
      tower.visible = p > 0.7; (baseDisc.material as THREE.MeshStandardMaterial).opacity = 1;
      blocks.forEach((bl, i) => {
        const a = clamp(sortT * 1.5 - i * 0.07), b = clamp(asmT * 1.5 - i * 0.07), k1 = ease(a), k2 = ease(b);
        if (a <= 0) { bl.s.scale.setScalar(0.0001); bl.g.visible = false; return; }
        const start = doc.localToWorld(bl.startLocal.clone()); const pA = start.lerp(bl.gate, k1); pA.y += Math.sin(k1 * Math.PI) * 0.6;
        const pB = bl.gate.clone().lerp(bl.rest, k2); pB.y += Math.sin(k2 * Math.PI) * 0.5;
        bl.s.position.copy(b > 0 ? pB : pA); const q = back(a * 2) * (1.45 - 0.3 * k2); bl.s.scale.set(q * 1.9, q * 1.9 * 64 / 420, 1);
        bl.g.visible = b > 0.02; bl.g.position.y = bl.y + (1 - k2) * 2.4; if (bl.solid) bl.solid.opacity = k2 * (bl.st === "missing" ? 0.09 : 0.55); bl.lm.opacity = k2;
        if (bl.flash > 0) { bl.flash = Math.max(0, bl.flash - 0.03); bl.solid.emissiveIntensity = 0.35 + bl.flash * 1.6; }
        else if (bl.st !== "confirmed") bl.solid.emissiveIntensity = (bl.st === "missing" ? 0.12 : 0.35) + (hov === i ? 0.55 : Math.sin(t * 2.2 + i) * 0.04 + 0.04) * (p > 0.92 ? 1 : 0);
        if (bl.st !== "confirmed" && hov === i) bl.solid.opacity = k2 * 0.3;
      });
      // verdict stamp above the finished tower
      const vd = back((p - 0.9) / 0.08); stamp.scale.set(vd * 4.6, vd * 4.6 * 210 / 900, 1); stamp.position.y = 7.3 + Math.sin(t * 1.5) * 0.04;
      // robot watches
      lens.getWorldPosition(wp);
      // The robot glides to its watching spot over a long, eased window and follows with a soft spring, so it never snaps or lurches.
      const botGoal = camTgt.x + camera.aspect * (1.4 - 2.85 * ease((p - 0.26) / 0.12)), prevX = botInit ? bot.g.position.x : botGoal; botInit = true;
      bot.g.position.x = damp(prevX, botGoal, 4, dt); const vx = (bot.g.position.x - prevX) / dt, dx = wp.x - bot.g.position.x;
      bot.g.position.y = -0.1 + Math.sin(t * 1.8) * 0.02; bot.g.rotation.z = damp(bot.g.rotation.z, clamp(-vx * 0.03, -0.08, 0.08), 6, dt);
      bot.head.rotation.y = damp(bot.head.rotation.y, clamp(Math.atan2(dx, 9), -0.6, 0.6), 7, dt); bot.head.rotation.x = -0.1;
      const raise = onPaper ? 1 : p > 0.9 ? 0.6 : 0; bot.arms[0].rotation.z = -0.22 - Math.sin(t * 1.5) * 0.04; bot.arms[1].rotation.z = damp(bot.arms[1].rotation.z, 0.22 + raise * (1.9 + Math.sin(t * 4) * 0.12), 7, dt);
      const clawOpen = 0.18 + (onPaper ? 0.3 + Math.sin(t * 6) * 0.22 : Math.sin(t * 1.3) * 0.05); bot.claws.forEach((cl, n) => { cl[0].rotation.z = clawOpen * (n ? 1 : 1); cl[1].rotation.z = -clawOpen; });
      bot.tip.scale.setScalar(1 + 0.25 * Math.sin(t * 5)); bot.eyes.forEach((e) => { e.scale.setScalar(1 + (onPaper ? 0.1 * Math.sin(t * 8) : 0)); });
      dust.rotation.y = t * 0.01;
      const ci = CAPTIONS.reduce((a, c, n) => (p >= c.at ? n : a), 0); if (ci !== capNow) { capNow = ci; setCap(ci); }
      renderer.render(scene, camera);
    };
    frame(); onReady?.();
    return () => {
      canvas.removeEventListener("pointerleave", onLeave); canvas.removeEventListener("pointermove", onMove); canvas.removeEventListener("click", onClick); api.current = null;
      cancelAnimationFrame(raf); removeEventListener("resize", fit); removeEventListener("scroll", onScroll); io.disconnect();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose?.(); x.dispose(); }); });
      cardTex.dispose(); gridTex.dispose(); retTex.dispose(); pm.dispose(); renderer.dispose();
    };
  }, [result, sample, onReady]);

  const tour = () => runTour(box.current);
  const c = CAPTIONS[cap];

  return (
    <section ref={box} className="crew" aria-label="BriefReady lens reads a client request">
      <div className="crew-stick">
        <div ref={word} className="crew-word" aria-hidden="true">BRIEFREADY</div>
        <canvas ref={cv} className="crew-canvas" aria-hidden="true" />
        <div ref={hero} className="crew-hero">
          <p className="eyebrow">Evidence-first project briefs</p>
          <h1>Every quote verified.<br /><span>Nothing invented.</span></h1>
          <p className="lead">Paste a messy client request. One lens checks every claim against the client’s own words, and shows what was never said, before you quote.</p>
          <div className="row"><a className="cta" href="#try">Try it with your request ↓</a><button className="ghost" onClick={tour}>▶ Watch the lens work</button></div>
        </div>
        {cap > 1 && (
          <div className="crew-cap" role="status" key={cap}><small>{c.who}</small><b>{c.title}</b><span>{c.text}</span></div>
        )}
        <div className="crew-pill" aria-hidden="true"><i className="dot" style={{ background: cap > 3 ? "#9b8cff" : cap > 2 ? "#ffc24b" : "#43e6a0" }} />{c.who}</div>
        {cap >= 6 && <button className="crew-brief cta" onClick={seeBrief}>See the brief and client questions →</button>}
        {tip && <div ref={(el) => { tipEl.current = el; if (el) el.style.transform = tipXY.current; }} className="crew-tip" role="tooltip">{tip.text}</div>}
        <div className={`crew-hint ${cap >= 6 ? "end" : ""}`}>{cap === 0 ? "Scroll to look closer ↓" : cap >= 6 && !sel ? "Click a hollow block to answer it ↑" : ""}</div>
        {sel && (
          <form className="crew-ask" onSubmit={submit} onClick={(e) => e.stopPropagation()}>
            <small>{sel.status === "missing" ? "NEVER MENTIONED" : "UNCLEAR"} · {sel.title.toUpperCase()}</small>
            <b>{sel.question}</b>
            <input autoFocus value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Type the client's answer" maxLength={60} aria-label="Client's answer" />
            <div className="row"><button type="submit" className="cta" disabled={!txt.trim()}>Mark answered</button><button type="button" className="ghost" onClick={() => { setSel(null); setTxt(""); }}>Cancel</button></div>
            <em>Illustrative: the live app does this with the client's real reply.</em>
          </form>
        )}
        <i ref={bar} className="crew-bar" />
      </div>
    </section>
  );
}
