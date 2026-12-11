import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { readinessOf, SAMPLES, savedFor } from "./model";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const back = (x: number) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Camera path: [progress, position, target]. */
const PATH: [number, number[], number[]][] = [
  [0.0, [-2.6, 2.4, 14], [-2.6, 1.8, 0]],
  [0.12, [-1.6, 2.5, 12], [-1.6, 2.0, 0]],
  [0.30, [-0.8, 3.0, 8.0], [-0.8, 2.6, 0.3]],
  [0.46, [-1.4, 3.4, 6.4], [-1.4, 3.3, 0.3]],
  [0.62, [0.0, 3.1, 6.5], [-0.2, 3.0, 0.3]],
  [0.78, [1.5, 2.7, 6.8], [0.8, 2.5, 0.3]],
  [1.0, [-0.8, 4.0, 11.8], [-0.8, 3.5, 0.3]],
];
const CAPTIONS = [
  { at: 0, who: "CREW ONLINE · 3 ROBOTS READY", title: "", text: "" },
  { at: 0.14, who: "A MESSAGE ARRIVES", title: "A messy client message", text: "Friendly, short, and full of unknowns. This is where quotes go wrong." },
  { at: 0.32, who: "SCOUT · READING", title: "Scout reads every word", text: "It proposes the facts. It never decides what is true." },
  { at: 0.52, who: "VERIFIER · CHECKING QUOTES", title: "Verifier checks every quote", text: "A claim only counts if it is found, character for character, in the client's own words." },
  { at: 0.70, who: "RADAR · SWEEPING", title: "Radar finds what was never said", text: "Checked against what this type of project always needs: photos, domain, payments." },
  { at: 0.87, who: "VERDICT READY", title: "A verdict before you quote", text: "Clear, evidence-backed, with nothing invented." },
];

function sprite(draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, w: number, h: number, scale: number) {
  const cv = document.createElement("canvas"); cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext("2d")!; c.scale(2, 2); draw(c, w, h);
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(scale, scale * h / w, 1); s.renderOrder = 10; return s;
}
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
  const white = mat(0xf1f2f8), dark = mat(0x0b0d16, { roughness: 0.15, metalness: 0.4 }), steel = mat(0x9aa0b4, { metalness: 0.7, roughness: 0.3 });
  const glow = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 1.6 });
  const body = new THREE.Mesh(new RoundedBoxGeometry(0.95, 0.9, 0.7, 5, 0.26), white); body.position.y = 0.95; g.add(body);
  const panel = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.22, 0.05, 3, 0.04), dark); panel.position.set(0, 0.95, 0.36); g.add(panel);
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.02), glow); led.position.set(0, 0.95, 0.4); g.add(led);
  const head = new THREE.Group(); head.position.y = 1.95; g.add(head);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(1.08, 0.8, 0.86, 5, 0.3), white));
  const visor = new THREE.Mesh(new RoundedBoxGeometry(0.88, 0.5, 0.1, 4, 0.2), dark); visor.position.set(0, 0, 0.43); head.add(visor);
  const eyes: THREE.Mesh[] = [];
  for (const x of [-0.2, 0.2]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.1, 4, 8), glow); e.position.set(x, 0.01, 0.49); head.add(e); eyes.push(e); }
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.3, 8), steel); stem.position.y = 0.55; head.add(stem);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 16), glow); ball.position.y = 0.74; head.add(ball);
  const arms: THREE.Group[] = [];
  for (const s of [-1, 1]) {
    const a = new THREE.Group(); a.position.set(s * 0.62, 1.25, 0); g.add(a);
    const limb = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.45, 6, 12), white); limb.position.y = -0.3; a.add(limb);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), steel); hand.position.y = -0.68; a.add(hand); arms.push(a);
  }
  for (const s of [-1, 1]) { const f = new THREE.Mesh(new RoundedBoxGeometry(0.38, 0.22, 0.55, 3, 0.09), mat(0x2a2e40)); f.position.set(s * 0.25, 0.12, 0.05); g.add(f); const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 10), steel); l.position.set(s * 0.25, 0.32, 0); g.add(l); }
  return { g, head, eyes, arms, glow };
}

export default function Crew3D({ onReady }: { onReady?: () => void }) {
  const sample = useMemo(() => (SAMPLES.find((s) => s.name.startsWith("Gym")) ?? SAMPLES[0]).text, []);
  const result = savedFor(sample)?.analysis;
  const box = useRef<HTMLElement>(null), cv = useRef<HTMLCanvasElement>(null), word = useRef<HTMLDivElement>(null), hero = useRef<HTMLDivElement>(null), bar = useRef<HTMLElement>(null);
  const prog = useRef(0), playing = useRef(0);
  const [cap, setCap] = useState(0);

  useEffect(() => {
    const canvas = cv.current, section = box.current; if (!canvas || !section || !result) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setClearColor(0x000000, 0); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0x07080c, 16, 34);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
    const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(4, 8, 6); scene.add(key);
    const rim = new THREE.PointLight(0x9b8cff, 16, 18); rim.position.set(-5, 3, -3); scene.add(rim);

    // Platform
    const plat = new THREE.Group(); scene.add(plat);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.2, 0.3, 64), mat(0x10121e, { metalness: 0.2, roughness: 0.6, envMapIntensity: 0.25 })); top.position.y = -0.15; plat.add(top);
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x9b8cff, emissive: 0x9b8cff, emissiveIntensity: 1.8 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.45, 0.03, 8, 128), ringMat); ring.rotation.x = Math.PI / 2; ring.position.y = 0.01; plat.add(ring);
    const under = new THREE.Mesh(new THREE.ConeGeometry(4.2, 2.6, 64, 1, true), mat(0x0b0d16, { side: THREE.DoubleSide, metalness: 0, roughness: 0.9, envMapIntensity: 0.12 })); under.rotation.x = Math.PI; under.position.y = -1.6; plat.add(under);

    // Robots
    const cols = [0x43e6a0, 0xffc24b, 0x9b8cff];
    const robots = [-2.3, 0, 2.3].map((x, i) => { const r = makeRobot(cols[i]); r.g.position.set(x, 0, 0); r.g.rotation.y = -x * 0.06; scene.add(r.g); return r; });
    const [scout, verifier, radarBot] = robots;

    // Message card (canvas texture, redrawn as the scan advances)
    const W = 1280, H = 520, cc = document.createElement("canvas"); cc.width = W; cc.height = H; const cx = cc.getContext("2d")!;
    const cardTex = new THREE.CanvasTexture(cc); cardTex.colorSpace = THREE.SRGBColorSpace; cardTex.anisotropy = 4;
    const spans = result.points.flatMap((pt) => pt.spans.map(([s, e]) => ({ s, e, status: pt.status }))).sort((a, b) => a.s - b.s);
    cx.font = "600 46px Inter, system-ui, sans-serif";
    const tokens: { t: string; x: number; y: number; w: number; s: number; status?: string }[] = [];
    { let x = 60, y = 150, at = 0; for (const word of sample.split(/(\s+)/)) { const w = cx.measureText(word).width; if (/^\s+$/.test(word)) { x += w; at += word.length; continue; } if (x + w > W - 60) { x = 60; y += 72; } const sp = spans.find((q) => at >= q.s && at < q.e); tokens.push({ t: word, x, y, w, s: at, status: sp?.status }); x += w; at += word.length; } }
    let lastKey = "";
    const drawCard = (scan: number, verify: number) => {
      const cur = Math.floor(scan * tokens.length), k = `${cur}-${Math.floor(verify * 10)}`; if (k === lastKey) return; lastKey = k;
      cx.clearRect(0, 0, W, H); cx.fillStyle = "rgba(14,16,26,.96)"; cx.strokeStyle = "rgba(155,140,255,.7)"; cx.lineWidth = 4; cx.beginPath(); cx.roundRect(4, 4, W - 8, H - 8, 40); cx.fill(); cx.stroke();
      cx.font = "700 26px Inter, system-ui, sans-serif"; cx.fillStyle = "#9096a8"; cx.fillText("CLIENT MESSAGE", 60, 70);
      cx.font = "600 46px Inter, system-ui, sans-serif"; cx.textBaseline = "alphabetic";
      tokens.forEach((tk, i) => {
        const done = i < cur;
        if (done && tk.status) { cx.fillStyle = tk.status === "confirmed" ? "rgba(67,230,160,.22)" : "rgba(255,107,138,.26)"; cx.beginPath(); cx.roundRect(tk.x - 6, tk.y - 44, tk.w + 12, 62, 12); cx.fill(); cx.fillStyle = tk.status === "confirmed" ? "#43e6a0" : "#ff6b8a"; cx.fillRect(tk.x, tk.y + 12, tk.w, 4); }
        if (i === cur && scan < 1) { cx.fillStyle = "rgba(155,140,255,.35)"; cx.beginPath(); cx.roundRect(tk.x - 8, tk.y - 48, tk.w + 16, 70, 14); cx.fill(); cx.fillStyle = "#9b8cff"; cx.fillRect(tk.x + tk.w + 6, tk.y - 56, 5, 86); }
        cx.fillStyle = done || scan === 0 ? "#f2f3f8" : "#c9cbdc"; cx.fillText(tk.t, tk.x, tk.y);
      });
      cardTex.needsUpdate = true;
    };
    const card = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.87), new THREE.MeshBasicMaterial({ map: cardTex, transparent: true, toneMapped: false }));
    card.position.set(0, 3.55, 0.4); scene.add(card); drawCard(0, 0);

    // Chips
    const ok = result.points.filter((p) => p.status === "confirmed" && p.quotes.length);
    const gaps = result.points.filter((p) => p.status === "unclear" && p.quotes.length);
    const posA = [[-2.3, 4.95], [0.2, 5.1], [2.6, 4.95], [3.3, 4.15]];
    const chipsB: { s: THREE.Sprite; i: number }[] = [];
    ok.slice(0, 3).forEach((p, i) => chipsB.push({ s: pill(`${p.title}: ${p.quotes[0]}`, "#43e6a0", "✓"), i }));
    gaps.slice(0, 1).forEach((p, i) => chipsB.push({ s: pill(`${p.title}: ${p.quotes[0]}`, "#ff6b8a", "!"), i: ok.slice(0, 3).length + i }));
    chipsB.forEach((c, i) => { c.s.position.set(posA[i][0], posA[i][1], 0.6); c.s.scale.setScalar(0.0001); scene.add(c.s); });
    const miss = (result.radar?.items ?? []).filter((x) => !x.present).sort((a, b) => ({ High: 0, Medium: 1, Low: 2 }[a.severity] - { High: 0, Medium: 1, Low: 2 }[b.severity]));
    const missPos = [[2.6, 1.2], [3.1, 2.3], [2.4, 3.1], [-3.4, 2.5]];
    const missChips = miss.slice(0, 4).map((m, i) => { const s = pill(`${m.label}`, m.severity === "High" ? "#ff6b8a" : m.severity === "Medium" ? "#ffc24b" : "#6ea8ff", m.severity === "High" ? "▲" : "●"); s.position.set(missPos[i][0], missPos[i][1], 1.0); s.scale.setScalar(0.0001); scene.add(s); return s; });
    const ready = readinessOf(result.points, result.risk_profile), verdictText = (result.risk_profile?.quote_confidence ?? "Do not quote blind").toUpperCase();
    const stamp = sprite((c, w, h) => { c.fillStyle = "rgba(40,10,20,.95)"; c.strokeStyle = "#ff6b8a"; c.lineWidth = 6; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 36); c.fill(); c.stroke(); c.fillStyle = "#ff6b8a"; c.textAlign = "center"; c.font = "800 70px Inter, system-ui, sans-serif"; c.fillText(verdictText, w / 2, 100); c.fillStyle = "#f2f3f8"; c.font = "600 42px Inter, system-ui, sans-serif"; c.fillText(`${ready}% ready to quote`, w / 2, 168); }, 900, 210, 4.6);
    stamp.position.set(0, 6.1, 0.8); stamp.scale.setScalar(0.0001); scene.add(stamp);

    // Magnifier + radar sweep
    const lens = new THREE.Group(); scene.add(lens);
    lens.add(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 12, 40), new THREE.MeshStandardMaterial({ color: 0xffc24b, emissive: 0xffc24b, emissiveIntensity: 0.9 })));
    lens.add(new THREE.Mesh(new THREE.CircleGeometry(0.4, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.1, depthWrite: false })));
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 10), mat(0x9aa0b4, { metalness: 0.7 })); handle.position.set(0.32, -0.55, 0); handle.rotation.z = 0.5; lens.add(handle);
    const tether = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), new THREE.LineBasicMaterial({ color: 0xffc24b, transparent: true, opacity: 0.55 })); scene.add(tether);
    const sweepMat = new THREE.MeshBasicMaterial({ color: 0x9b8cff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
    const sweep = new THREE.Mesh(new THREE.TorusGeometry(1, 0.025, 8, 80), sweepMat); sweep.rotation.x = Math.PI / 2; sweep.position.set(2.3, 2.2, 0); scene.add(sweep);

    // Dust
    const N = 90, dp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { dp[i * 3] = (Math.random() - 0.5) * 18; dp[i * 3 + 1] = Math.random() * 8; dp[i * 3 + 2] = (Math.random() - 0.5) * 12; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
    const dust = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.05, transparent: true, opacity: 0.5, depthWrite: false })); scene.add(dust);

    const fit = () => { const w = innerWidth, h = innerHeight - 60; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    fit(); addEventListener("resize", fit);
    const onScroll = () => { const r = section.getBoundingClientRect(); prog.current = clamp(-r.top / Math.max(1, r.height - innerHeight)); };
    onScroll(); addEventListener("scroll", onScroll, { passive: true });

    let visible = true; const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; }, { rootMargin: "100px" }); io.observe(section);
    const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3(), look = new THREE.Vector3(), ptmp = new THREE.Vector3();
    let capNow = -1, raf = 0, smooth = prog.current; const clock = new THREE.Clock();
    const frame = () => {
      raf = requestAnimationFrame(frame); if (!visible || document.hidden) return;
      const t = clock.getElapsedTime(); smooth += (prog.current - smooth) * 0.085; const p = smooth;
      // camera
      let i = 0; while (i < PATH.length - 2 && p > PATH[i + 1][0]) i++;
      const [p0, a0, t0] = PATH[i], [p1, a1, t1] = PATH[i + 1], k = ease((p - p0) / (p1 - p0));
      camPos.set(a0[0], a0[1], a0[2]).lerp(ptmp.set(a1[0], a1[1], a1[2]), k); camTgt.set(t0[0], t0[1], t0[2]).lerp(ptmp.set(t1[0], t1[1], t1[2]), k);
      camera.position.copy(camPos).add(look.set(Math.sin(t * 0.3) * 0.08, Math.cos(t * 0.25) * 0.05, 0)); camera.lookAt(camTgt);
      // DOM: wordmark flies past, hero copy fades
      const wd = ease((p - 0.02) / 0.13);
      if (word.current) { word.current.style.opacity = String(1 - wd); word.current.style.transform = `translate(-50%,-50%) scale(${1 + wd * 0.9})`; word.current.style.filter = `blur(${wd * 14}px)`; }
      if (hero.current) { hero.current.style.opacity = String(1 - clamp(p / 0.08)); hero.current.style.pointerEvents = p > 0.08 ? "none" : "auto"; }
      if (bar.current) bar.current.style.width = `${p * 100}%`;
      // entrance + idle
      const enter = ease((p - 0.1) / 0.2); card.position.y = 3.55 + Math.sin(t * 1.2) * 0.05 + (1 - enter) * 1.2; (card.material as THREE.MeshBasicMaterial).opacity = enter; card.visible = enter > 0.01;
      robots.forEach((r, n) => { r.g.position.y = Math.sin(t * 1.8 + n) * 0.04; r.head.rotation.y = Math.sin(t * 0.7 + n) * 0.12; r.head.rotation.x = -0.06; r.eyes.forEach((e) => { e.scale.y = Math.sin(t * 1.3 + n * 2) > 0.985 ? 0.1 : 1; }); r.arms[0].rotation.z = 0.12 + Math.sin(t * 1.5 + n) * 0.05; r.arms[1].rotation.z = -0.12 - Math.sin(t * 1.5 + n) * 0.05; });
      // Scout: reading
      const scan = clamp((p - 0.32) / 0.2), verify = clamp((p - 0.52) / 0.17);
      drawCard(scan, verify);
      scout.head.rotation.y = scan > 0 && scan < 1 ? 0.2 + Math.sin(scan * 40) * 0.1 : scout.head.rotation.y; scout.arms[1].rotation.z = scan > 0 && scan < 1 ? -0.9 + Math.sin(t * 6) * 0.15 : scout.arms[1].rotation.z;
      // Verifier: magnifier sweeps across the confirmed words
      const vOn = verify > 0 && verify < 1.01 ? 1 : 0, lx = -1.9 + verify * 3.8;
      lens.visible = tether.visible = p > 0.5 && p < 0.72; lens.position.set(lx, 3.45 + Math.sin(t * 3) * 0.05, 1.0); lens.scale.setScalar(0.9 + vOn * 0.1);
      const hand = ptmp.set(0.62, 0.55, 0.0).add(verifier.g.position); const tp = tether.geometry.attributes.position as THREE.BufferAttribute; tp.setXYZ(0, hand.x, hand.y + 0.4, hand.z); tp.setXYZ(1, lx + 0.3, 2.95, 1.0); tp.needsUpdate = true;
      verifier.arms[1].rotation.z = vOn ? -1.3 + Math.sin(t * 4) * 0.1 : verifier.arms[1].rotation.z; verifier.head.rotation.y = vOn ? -0.1 + verify * 0.2 : verifier.head.rotation.y;
      chipsB.forEach((c, n) => { const s = back((verify - 0.12 - n * 0.2) / 0.25); c.s.scale.set(s * 1.9, s * 1.9 * 64 / 420, 1); c.s.position.y = posA[n][1] + Math.sin(t * 1.4 + n) * 0.05; });
      // Radar: sweeping ring + missing chips
      const rad = clamp((p - 0.7) / 0.17), rOn = rad > 0 && p < 0.9;
      radarBot.head.rotation.y = rOn ? Math.sin(t * 2.5) * 0.7 : radarBot.head.rotation.y; radarBot.arms[0].rotation.z = rOn ? 0.9 + Math.sin(t * 5) * 0.1 : radarBot.arms[0].rotation.z;
      const ph = (t * 0.9) % 1; sweep.visible = rOn; sweep.scale.setScalar(0.4 + ph * 5); sweepMat.opacity = rOn ? (1 - ph) * 0.8 : 0;
      missChips.forEach((s, n) => { const q = back((rad - n * 0.2) / 0.3); s.scale.set(q * 1.9, q * 1.9 * 64 / 420, 1); s.position.y = missPos[n][1] + Math.sin(t * 1.2 + n * 1.7) * 0.06; });
      // Verdict
      const vd = back((p - 0.88) / 0.1); stamp.scale.set(vd * 4.6, vd * 4.6 * 210 / 900, 1); stamp.position.y = 6.1 + Math.sin(t * 1.5) * 0.04;
      ring.rotation.z = t * 0.05; dust.rotation.y = t * 0.01;
      // caption
      const ci = CAPTIONS.reduce((a, c, n) => (p >= c.at ? n : a), 0); if (ci !== capNow) { capNow = ci; setCap(ci); }
      renderer.render(scene, camera);
    };
    frame(); onReady?.();
    return () => {
      cancelAnimationFrame(raf); removeEventListener("resize", fit); removeEventListener("scroll", onScroll); io.disconnect();
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mt = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mt) ? mt : mt ? [mt] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose?.(); x.dispose(); }); });
      cardTex.dispose(); pm.dispose(); renderer.dispose();
    };
  }, [result, sample, onReady]);

  function tour() {
    const el = box.current; if (!el) return; cancelAnimationFrame(playing.current);
    const top = el.getBoundingClientRect().top + scrollY, span = el.offsetHeight - innerHeight, t0 = performance.now(), D = 26000, root = document.documentElement;
    root.style.scrollBehavior = "auto";
    const stop = () => { root.style.scrollBehavior = ""; cancelAnimationFrame(playing.current); removeEventListener("wheel", stop); removeEventListener("touchstart", stop); };
    addEventListener("wheel", stop, { passive: true }); addEventListener("touchstart", stop, { passive: true });
    const step = (now: number) => { const k = clamp((now - t0) / D); scrollTo({ top: top + span * k, behavior: "instant" as ScrollBehavior }); if (k < 1) playing.current = requestAnimationFrame(step); else stop(); };
    scrollTo({ top, behavior: "instant" as ScrollBehavior }); playing.current = requestAnimationFrame(step);
  }
  const c = CAPTIONS[cap];

  return (
    <section ref={box} className="crew" aria-label="BriefReady crew reads a client request">
      <div className="crew-stick">
        <div ref={word} className="crew-word" aria-hidden="true">BRIEFREADY</div>
        <canvas ref={cv} className="crew-canvas" aria-hidden="true" />
        <div ref={hero} className="crew-hero">
          <p className="eyebrow">Evidence-first project briefs</p>
          <h1>Every quote verified.<br /><span>Nothing invented.</span></h1>
          <p className="lead">Paste a messy client request. A crew of three finds what is clear, what is vague, and what was never said, before you quote.</p>
          <div className="row"><a className="cta" href="#try">Try it with your request ↓</a><button className="ghost" onClick={tour}>▶ Watch the crew work</button></div>
        </div>
        {cap > 1 && (
          <div className="crew-cap" role="status" key={cap}><small>{c.who}</small><b>{c.title}</b><span>{c.text}</span></div>
        )}
        <div className="crew-pill" aria-hidden="true"><i className="dot" style={{ background: cap > 3 ? "#9b8cff" : cap > 2 ? "#ffc24b" : "#43e6a0" }} />{c.who}</div>
        <div className="crew-hint">{cap === 0 ? "Scroll to meet them ↓" : ""}</div>
        <i ref={bar} className="crew-bar" />
      </div>
    </section>
  );
}
