import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { readinessOf, SAMPLES, savedFor } from "./model";
import { runTour } from "./tour";

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x: number) => { x = clamp(x); return x * x * (3 - 2 * x); };
const back = (x: number) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Camera path: [progress, position, target]. */
const PATH: [number, number[], number[]][] = [
  [0.0, [-3.0, 3.4, 14], [-3.0, 1.2, 0]],
  [0.12, [-1.8, 3.5, 12], [-1.8, 1.2, 0]],
  [0.30, [-0.6, 3.6, 9.6], [-0.6, 1.1, 0]],
  [0.46, [-0.9, 3.9, 8.2], [-0.9, 1.4, 0]],
  [0.62, [0.0, 3.9, 8.2], [-0.2, 1.5, 0]],
  [0.78, [0.4, 3.6, 8.4], [0.2, 0.9, 0]],
  [1.0, [-0.6, 4.4, 12.4], [-0.6, 2.1, 0]],
];
const CAPTIONS = [
  { at: 0, who: "THE LENS · READY", title: "", text: "" },
  { at: 0.14, who: "A MESSAGE ARRIVES", title: "A messy client message", text: "Friendly, short, and full of unknowns. This is where quotes go wrong." },
  { at: 0.32, who: "THE LENS · READING", title: "It reads every word", text: "It proposes the facts. It never decides what is true." },
  { at: 0.52, who: "THE LENS · VERIFYING", title: "Every quote is checked", text: "A claim only counts if it is found, character for character, in the client's own words." },
  { at: 0.70, who: "RADAR · SWEEPING", title: "It finds what was never said", text: "Checked against what this type of project always needs: photos, domain, payments." },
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
  const prog = useRef(0);
  const [cap, setCap] = useState(0);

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
    const stamp = sprite((c, w, h) => { c.fillStyle = "rgba(40,10,20,.95)"; c.strokeStyle = "#ff6b8a"; c.lineWidth = 6; c.beginPath(); c.roundRect(4, 4, w - 8, h - 8, 36); c.fill(); c.stroke(); c.fillStyle = "#ff6b8a"; c.textAlign = "center"; c.font = "800 70px Inter, system-ui, sans-serif"; c.fillText(verdictText, w / 2, 100); c.fillStyle = "#f2f3f8"; c.font = "600 42px Inter, system-ui, sans-serif"; c.fillText(`${ready}% ready to quote`, w / 2, 168); }, 900, 210, 4.6);
    stamp.position.set(0, 5.0, 0.2); stamp.scale.setScalar(0.0001); scene.add(stamp);

    // Mini robot: watches the lens
    const bot = makeRobot(0x43e6a0); bot.g.scale.setScalar(0.42); bot.g.position.set(3.7, -0.25, 2.4); bot.g.rotation.y = -0.55; scene.add(bot.g);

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
    let capNow = -1, raf = 0, smooth = prog.current; const clock = new THREE.Clock();
    const frame = () => {
      raf = requestAnimationFrame(frame); if (!visible || document.hidden) return;
      const t = clock.getElapsedTime(); smooth += (prog.current - smooth) * 0.085; const p = smooth;
      let i = 0; while (i < PATH.length - 2 && p > PATH[i + 1][0]) i++;
      const [p0, a0, t0] = PATH[i], [p1, a1, t1] = PATH[i + 1], k = ease((p - p0) / (p1 - p0));
      camPos.set(a0[0], a0[1], a0[2]).lerp(ptmp.set(a1[0], a1[1], a1[2]), k); camTgt.set(t0[0], t0[1], t0[2]).lerp(ptmp.set(t1[0], t1[1], t1[2]), k);
      camPos.z += Math.max(0, 1.75 / camera.aspect - 1) * 4;
      camera.position.copy(camPos).add(look.set(Math.sin(t * 0.3) * 0.08, Math.cos(t * 0.25) * 0.05, 0)); camera.lookAt(camTgt);
      const wd = ease((p - 0.02) / 0.13);
      if (word.current) { word.current.style.opacity = String(1 - wd); word.current.style.transform = `translate(-50%,-50%) scale(${1 + wd * 0.9})`; word.current.style.filter = `blur(${wd * 14}px)`; }
      if (hero.current) { hero.current.style.opacity = String(1 - clamp(p / 0.08)); hero.current.style.pointerEvents = p > 0.08 ? "none" : "auto"; }
      if (bar.current) bar.current.style.width = `${p * 100}%`;

      const enter = ease((p - 0.1) / 0.2); doc.position.y = 0.9 + (1 - enter) * -0.9 + Math.sin(t * 1.1) * 0.03; (paper.material as THREE.MeshBasicMaterial).opacity = enter; paper.visible = enter > 0.01;
      // lens goal per stage
      const scan = clamp((p - 0.32) / 0.2), verify = clamp((p - 0.52) / 0.17), rad = clamp((p - 0.7) / 0.17);
      const cur = Math.min(tokens.length - 1, Math.floor(scan * tokens.length));
      const scanning = scan > 0 && scan < 1;
      if (p < 0.32) lensGoal.set(3.7, 0.6, 1.6);
      else if (p < 0.52) lensGoal.copy(tokPos(tokens[cur])).setZ(HOVER);
      else if (p < 0.7) { const vt = verifyToks[Math.min(verifyToks.length - 1, Math.floor(verify * verifyToks.length))].tk; lensGoal.copy(tokPos(vt)).setZ(HOVER); }
      else if (p < 0.87) lensGoal.set(Math.sin(t * 0.8) * 1.2, -0.95 + Math.sin(rad * 6) * 0.3, HOVER + 0.15);
      else lensGoal.set(3.7, 2.2, 2.3);
      lensCur.lerp(lensGoal, 0.12); lens.position.copy(lensCur).add(ptmp.set(0, Math.sin(t * 2) * 0.03, Math.sin(t * 1.7) * 0.04));
      lens.rotation.z = Math.sin(t * 0.9) * 0.05; const onPaper = p >= 0.32 && p < 0.87; beamMat.opacity += ((onPaper ? 0.16 : 0.02) - beamMat.opacity) * 0.15; hit.visible = onPaper;
      beam.scale.set(1, Math.max(0.2, 1), 1); beam.position.z = -lens.position.z / 2; beam.scale.y = lens.position.z / HOVER; hit.position.z = -lens.position.z + 0.01;
      edgeMat.color.set(p > 0.52 && p < 0.7 ? 0x43e6a0 : p >= 0.7 && p < 0.87 ? 0xffc24b : 0x9b8cff); edgeMat.emissive.copy(edgeMat.color);
      const nMiss = Math.ceil(clamp((rad - 0.05) / 0.8) * miss.length);
      drawDoc(p >= 0.52 ? tokens.length : cur, scanning, nMiss);
      // chips + leader lines
      chips.forEach((c, n) => { const s = p > 0.5 ? back((verify - c.at + 0.12) / 0.22) : 0; c.s.scale.set(s * 1.9, s * 1.9 * 64 / 420, 1); c.s.position.y = chipPos[n][1] + Math.sin(t * 1.4 + n) * 0.05; (c.line.material as THREE.LineBasicMaterial).opacity = clamp(s) * 0.7; });
      // radar sweep ring on the page
      const ph = (t * 0.8) % 1; const rOn = p > 0.7 && p < 0.88; sweep.visible = rOn; sweep.position.set(lens.position.x, lens.position.y, 0.02); sweep.scale.setScalar(0.3 + ph * 4.5); sweepMat.opacity = rOn ? (1 - ph) * 0.7 : 0;
      // stamp
      const vd = back((p - 0.88) / 0.1); stamp.scale.set(vd * 4.6, vd * 4.6 * 210 / 900, 1); stamp.position.y = 5.0 + Math.sin(t * 1.5) * 0.04;
      // robot watches
      lens.getWorldPosition(wp); const dx = wp.x - bot.g.position.x;
      bot.g.position.x = camTgt.x + 1.55 * camera.aspect; bot.g.position.y = -0.25 + Math.sin(t * 1.8) * 0.02; bot.head.rotation.y = clamp(-dx * 0.08, -0.6, 0.6) * 0 + Math.atan2(dx, 6) * -1.1 + 0.2; bot.head.rotation.x = -0.1;
      bot.arms[0].rotation.z = 0.15 + Math.sin(t * 1.5) * 0.06; bot.arms[1].rotation.z = onPaper ? -0.8 + Math.sin(t * 5) * 0.2 : -0.15;
      bot.glow.color.set(edgeMat.color); bot.glow.emissive.copy(edgeMat.color);
      dust.rotation.y = t * 0.01;
      const ci = CAPTIONS.reduce((a, c, n) => (p >= c.at ? n : a), 0); if (ci !== capNow) { capNow = ci; setCap(ci); }
      renderer.render(scene, camera);
    };
    frame(); onReady?.();
    return () => {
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
        <div className="crew-hint">{cap === 0 ? "Scroll to look closer ↓" : ""}</div>
        <i ref={bar} className="crew-bar" />
      </div>
    </section>
  );
}
