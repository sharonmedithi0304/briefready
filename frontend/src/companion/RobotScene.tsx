import { MutableRefObject, useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Anim } from "./scripts";

export interface Point2 { x: number; y: number }
interface Props { anim: Anim; speaking: boolean; minimised: boolean; celebrate: number; pointRef: MutableRefObject<Point2 | null> }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const damp = (cur: number, to: number, k: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-k * dt));
const back = (x: number) => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Face + pose parameters that are smoothly blended every frame, so states never snap. */
const init = () => ({
  eye: 1, happy: 0, browLr: 0, browLt: 0, browRr: 0, browRt: 0, mouth: 0.5, open: 0, gx: 0, gy: 0, tint: 0, scan: 0,
  hx: 0, hy: 0, hz: 0, tilt: 0, bobAmp: 1, spin: 0, paper: 0, chips: 0, glow: 0.7,
  lo: 0.12, lf: 0, le: 0, lw: 0, ro: 0.12, rf: 0, re: 0, rw: 0,
});
type S = ReturnType<typeof init>;

function drawFace(c: CanvasRenderingContext2D, s: S, blink: number, t: number) {
  const W = 256, H = 176;
  c.clearRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0a1526"); g.addColorStop(1, "#060d19");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const hue = s.tint > 0.5 ? "#ffc24b" : "#63e8ff";
  c.shadowColor = hue; c.shadowBlur = 10 + s.glow * 14; c.fillStyle = hue; c.strokeStyle = hue; c.lineCap = "round";
  const open = clamp(s.eye) * (1 - blink * 0.94);
  for (const side of [-1, 1] as const) {
    const cx = 128 + side * 58 + s.gx * 9, cy = 74 + s.gy * 8;
    const h = 66 * open, w = 44 + (1 - clamp(s.eye, 0.4, 1)) * 6;
    if (s.happy > 0.55) {
      c.lineWidth = 11; c.beginPath(); c.arc(cx, cy + 10, 22, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    } else {
      const hh = Math.max(4, h * (1 - s.happy * 0.5));
      c.beginPath(); c.roundRect(cx - w / 2, cy - hh / 2 + s.happy * 8, w, hh, Math.min(20, hh / 2)); c.fill();
      c.shadowBlur = 0; c.fillStyle = "rgba(255,255,255,.92)";
      c.beginPath(); c.arc(cx - 8 + s.gx * 3, cy - hh / 2 + 14, Math.min(7, hh / 4), 0, 7); c.fill();
      c.shadowBlur = 10 + s.glow * 14; c.fillStyle = hue;
    }
    // eyebrows (raise + tilt per eye; tilt > 0 raises the inner end for a worried look)
    const raise = side < 0 ? s.browLr : s.browRr, tilt = side < 0 ? s.browLt : s.browRt;
    if (Math.abs(raise) + Math.abs(tilt) > 0.05) {
      c.lineWidth = 6; const by = cy - 46 - raise * 16;
      c.beginPath(); c.moveTo(cx - 18, by + (side < 0 ? 1 : -1) * tilt * 9); c.lineTo(cx + 18, by + (side < 0 ? -1 : 1) * tilt * 9); c.stroke();
    }
  }
  if (s.happy > 0.3) { c.shadowBlur = 0; c.fillStyle = `rgba(255,140,190,${0.5 * s.happy})`; for (const x of [58, 198]) { c.beginPath(); c.ellipse(x, 112, 15, 8, 0, 0, 7); c.fill(); } c.shadowBlur = 14; c.fillStyle = hue; }
  // mouth
  c.lineWidth = 6; c.beginPath();
  const my = 138, mw = 17 + s.happy * 8;
  if (s.open > 0.12) { c.ellipse(128, my + 3, mw * 0.55, 3 + s.open * 9, 0, 0, 7); c.fill(); }
  else { c.moveTo(128 - mw, my); c.quadraticCurveTo(128, my + s.mouth * 20, 128 + mw, my); c.stroke(); }
  if (s.scan > 0.05) {
    c.shadowBlur = 0; const x = ((t * 140) % 340) - 40, sg = c.createLinearGradient(x - 24, 0, x + 24, 0);
    sg.addColorStop(0, "rgba(99,232,255,0)"); sg.addColorStop(0.5, `rgba(180,250,255,${0.55 * s.scan})`); sg.addColorStop(1, "rgba(99,232,255,0)");
    c.fillStyle = sg; c.fillRect(x - 24, 20, 48, 136);
  }
  c.shadowBlur = 0;
}

function paperTexture() {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 320; const c = cv.getContext("2d")!;
  c.fillStyle = "#fbfdff"; c.fillRect(0, 0, 256, 320);
  c.fillStyle = "#63b7ff"; c.fillRect(24, 28, 90, 12);
  c.fillStyle = "#c5cfe2"; for (let i = 0; i < 12; i++) c.fillRect(24, 64 + i * 20, i % 4 === 3 ? 120 : 208, 8);
  c.fillStyle = "#ffc24b"; c.fillRect(24, 64 + 5 * 20, 60, 8);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function chipTexture(color: string) {
  const cv = document.createElement("canvas"); cv.width = 160; cv.height = 96; const c = cv.getContext("2d")!;
  c.fillStyle = "rgba(255,255,255,.92)"; c.beginPath(); c.roundRect(2, 2, 156, 92, 18); c.fill();
  c.fillStyle = color; c.fillRect(18, 20, 52, 10); c.fillStyle = "#c5cfe2"; c.fillRect(18, 44, 120, 8); c.fillRect(18, 62, 86, 8);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default function RobotScene(props: Props) {
  const host = useRef<HTMLDivElement>(null);
  const live = useRef(props); live.current = props;
  const burst = useRef(0);
  useEffect(() => { burst.current = performance.now(); }, [props.celebrate]);

  useEffect(() => {
    const el = host.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block";
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer); const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; scene.environment = envTex;
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    const key = new THREE.DirectionalLight(0xffffff, 1.4); key.position.set(2, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x63e8ff, 1.6); rim.position.set(-3, 1.5, -2); scene.add(rim);
    scene.add(new THREE.AmbientLight(0xbfd8ff, 0.35));

    const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf6f8fc, roughness: 0.3, metalness: 0.04, clearcoat: 1, clearcoatRoughness: 0.22 });
    const shade = new THREE.MeshPhysicalMaterial({ color: 0xdfe6f2, roughness: 0.4, metalness: 0.1, clearcoat: 0.6 });
    const glass = new THREE.MeshPhysicalMaterial({ color: 0x0a1424, roughness: 0.12, metalness: 0.4, clearcoat: 1 });
    const cyan = new THREE.MeshStandardMaterial({ color: 0x63e8ff, emissive: 0x2fd4ff, emissiveIntensity: 0.9, roughness: 0.3 });

    const bot = new THREE.Group(); scene.add(bot);
    const body = new THREE.Group(); bot.add(body);
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 32), pearl); torso.scale.set(1, 1.08, 0.92); torso.position.y = -0.2; body.add(torso);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.022, 12, 56), cyan); belt.rotation.x = Math.PI / 2; belt.position.y = -0.12; belt.scale.set(1, 0.9, 1); body.add(belt);
    const core = new THREE.Mesh(new THREE.CircleGeometry(0.075, 24), cyan); core.position.set(0, -0.3, 0.46); body.add(core);
    const hover = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.12, 28), shade); hover.position.y = -0.74; body.add(hover);
    const jet = new THREE.Mesh(new THREE.CircleGeometry(0.26, 28), new THREE.MeshBasicMaterial({ color: 0x63e8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })); jet.rotation.x = -Math.PI / 2; jet.position.y = -0.82; body.add(jet);

    const head = new THREE.Group(); head.position.y = 0.62; body.add(head);
    head.add(new THREE.Mesh(new RoundedBoxGeometry(1.32, 1.02, 1.02, 8, 0.44), pearl));
    const plate = new THREE.Mesh(new RoundedBoxGeometry(1.06, 0.78, 0.1, 6, 0.3), glass); plate.position.set(0, -0.01, 0.46); head.add(plate);
    const faceCv = document.createElement("canvas"); faceCv.width = 256; faceCv.height = 176; const fc = faceCv.getContext("2d")!;
    const faceTex = new THREE.CanvasTexture(faceCv); faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.688), new THREE.MeshBasicMaterial({ map: faceTex, toneMapped: false })); face.position.set(0, -0.01, 0.515); head.add(face);
    const ears: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 28), shade); e.rotation.z = Math.PI / 2; e.position.set(s * 0.68, -0.02, 0); head.add(e);
      const d = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 24), cyan); d.rotation.z = Math.PI / 2; d.position.set(s * 0.765, -0.02, 0); head.add(d); ears.push(d);
    }
    const ant = new THREE.Group(); ant.position.set(0.05, 0.5, 0); head.add(ant);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.2, 10), shade); rod.position.y = 0.1; ant.add(rod);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.058, 16, 16), cyan); bulb.position.y = 0.23; ant.add(bulb);

    // Arms: shoulder pivot -> upper arm -> elbow pivot -> forearm -> hand
    type Arm = { sh: THREE.Group; el: THREE.Group; s: number };
    const arms: Arm[] = [-1, 1].map((s) => {
      const sh = new THREE.Group(); sh.position.set(s * 0.5, -0.1, 0.02); sh.rotation.order = "XYZ"; body.add(sh);
      sh.add(new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), shade));
      const up = new THREE.Mesh(new THREE.CapsuleGeometry(0.082, 0.24, 6, 14), pearl); up.position.y = -0.2; sh.add(up);
      const el = new THREE.Group(); el.position.y = -0.4; el.rotation.order = "XYZ"; sh.add(el);
      el.add(new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 12), shade));
      const lo = new THREE.Mesh(new THREE.CapsuleGeometry(0.074, 0.18, 6, 14), pearl); lo.position.y = -0.17; el.add(lo);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), pearl); hand.position.y = -0.37; hand.scale.set(1, 1.05, 0.9); el.add(hand);
      const thumb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), pearl); thumb.position.set(-s * 0.09, -0.35, 0.04); el.add(thumb);
      return { sh, el, s };
    });

    // Paper (held while reading) and floating data chips (while processing)
    const paperG = new THREE.Group(); body.add(paperG);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.7), new THREE.MeshBasicMaterial({ map: paperTexture(), side: THREE.DoubleSide, toneMapped: false })); paperG.add(paper);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.72), new THREE.MeshBasicMaterial({ color: 0x63b7ff, transparent: true, opacity: 0.28 })); edge.position.z = -0.004; paperG.add(edge);
    const chips = ["#63e8ff", "#ffc24b", "#9b8cff"].map((col, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ map: chipTexture(col), transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false })); scene.add(m); return { m, i }; });
    const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(36 * 3), 3)), new THREE.PointsMaterial({ size: 0.07, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(sparks); const sv = Array.from({ length: 36 }, () => ({ x: 0, y: 0, z: 0, vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 2.2, vz: (Math.random() - 0.2) * 1.2 }));

    const S = init(); let blink = 0, nextBlink = 2.2, enter = 0, cmp = minimisedK(props.minimised), last = performance.now(), t = 0, raf = 0, visible = true;
    const look = { x: 0, y: 0 };
    function minimisedK(m: boolean) { return m ? 1 : 0; }
    const onMove = (e: PointerEvent) => { look.x = (e.clientX / innerWidth) * 2 - 1; look.y = (e.clientY / innerHeight) * 2 - 1; };
    addEventListener("pointermove", onMove, { passive: true });
    const onVis = () => { visible = !document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);
    const resize = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    function pose(a: Anim, p: Props, dt: number) {
      const T: Partial<S> = {}; const set = (o: Partial<S>) => Object.assign(T, o);
      const pt = p.pointRef.current; const idleLook = { gx: look.x * 0.7, gy: look.y * 0.5 };
      const base: Partial<S> = { eye: 1, happy: 0, browLr: 0, browLt: 0, browRr: 0, browRt: 0, mouth: 0.5, tint: 0, scan: 0, paper: 0, chips: 0, glow: 0.7, hx: look.y * 0.1, hy: look.x * 0.28, hz: 0, tilt: 0, bobAmp: 1, spin: 0,
        lo: 0.14, lf: 0, le: -0.08, lw: 0, ro: 0.14, rf: 0, re: -0.08, rw: 0, ...idleLook };
      set(base);
      switch (a) {
        case "greeting": set({ happy: 0.75, mouth: 1, hz: 0.1, hy: 0.05, ro: 2.55, rf: 0, re: -0.25, rw: Math.sin(t * 9) * 0.55, gx: 0, gy: 0 }); break;
        case "listening": set({ eye: 1.12, hz: 0.2, hx: -0.04, mouth: 0.4, browLr: 0.5, browRr: 0.5, glow: 0.9, gx: 0, gy: -0.1 }); break;
        case "reading": {
          const ph = (t * 0.5) % 1, line = Math.floor(t * 0.5) % 3, up = (t % 6.5) > 5.7;
          set({ paper: 1, hx: up ? 0.05 : 0.34, hy: 0, eye: 0.78, mouth: 0.35, browLr: -0.15, browRr: -0.15, browLt: -0.35, browRt: -0.35,
            gx: up ? 0.2 : -1 + 2 * clamp(ph * 1.15), gy: up ? -0.55 : 0.55 + line * 0.18,
            lo: -0.5, lf: -1.15, le: -1.25, ro: -0.5, rf: -1.15, re: -1.25, glow: 0.8 }); break; }
        case "thinking": set({ hz: -0.16, hy: 0.14, hx: -0.05, eye: 0.9, mouth: 0.1, gx: 0.6 + Math.sin(t * 0.8) * 0.15, gy: -0.55, browRr: 0.8, browLt: -0.3, glow: 0.9,
          ro: -0.55, rf: -1.75, re: -1.7, rw: 0, bobAmp: 0.6 }); break;
        case "processing": set({ scan: 1, eye: 0.78, mouth: 0.3, chips: 1, hy: Math.sin(t * 1.4) * 0.28, hx: 0.08, glow: 1.2, gx: Math.sin(t * 2.2) * 0.9, gy: 0,
          lo: 0.5, lf: -0.7, le: -1.0 + Math.sin(t * 8) * 0.1, ro: 0.5, rf: -0.7, re: -1.0 + Math.cos(t * 8) * 0.1 }); break;
        case "explaining": {
          const dx = pt?.x ?? -1, dy = pt?.y ?? 0.1; const left = dx < 0;
          const out = Math.atan2(Math.abs(dx), -clamp(dy, -0.7, 0.5)); const o = clamp(out, 0.4, 2.7);
          set({ happy: 0.25, mouth: 0.85, hy: clamp(dx) * 0.38, hz: clamp(dx) * -0.06, gx: clamp(dx) * 0.9, gy: clamp(-dy) * 0.6,
            ...(left ? { lo: o, lf: -0.2, le: -0.2, ro: 0.5, rf: -0.5 + Math.sin(t * 2.2) * 0.12, re: -0.6 } : { ro: o, rf: -0.2, re: -0.2, lo: 0.5, lf: -0.5 + Math.sin(t * 2.2) * 0.12, le: -0.6 }) }); break; }
        case "confused": set({ hz: 0.24, hx: 0.04, eye: 0.95, mouth: -0.2, browLr: 0.9, browLt: 0.3, browRr: -0.1, browRt: -0.4, gx: Math.sin(t * 1.5) * 0.7, gy: -0.2, ro: 2.0, rf: -0.4, re: -0.4, rw: Math.sin(t * 5) * 0.12 }); break;
        case "happy": set({ happy: 1, mouth: 1, hz: Math.sin(t * 2.5) * 0.06, lo: 0.7, ro: 0.7, lf: -0.1, rf: -0.1, bobAmp: 1.6, glow: 1 }); break;
        case "celebrating": set({ happy: 1, mouth: 1, open: 0, hz: Math.sin(t * 6) * 0.12, lo: 2.7 + Math.sin(t * 9) * 0.15, ro: 2.7 - Math.sin(t * 9) * 0.15, lw: Math.sin(t * 9) * 0.3, rw: Math.sin(t * 9) * 0.3, bobAmp: 3, spin: Math.sin(t * 3) * 0.35, glow: 1.2 }); break;
        case "error": set({ tint: 1, eye: 0.9, mouth: -0.6, hx: 0.08, hz: -0.1, browLr: 0.5, browRr: 0.5, browLt: 1, browRt: 1, gx: 0, gy: 0.2, lo: 0.9, ro: 0.9, lf: -0.5, rf: -0.5, le: -0.7, re: -0.7, bobAmp: 0.4, glow: 0.8 }); break;
        default: break;
      }
      const k = reduce ? 40 : a === "celebrating" ? 9 : 5.2;
      for (const key of Object.keys(T) as (keyof S)[]) (S[key] as number) = damp(S[key], T[key] as number, key === "gx" || key === "gy" ? 9 : k, dt);
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      if (!visible) return;
      const real = (now - last) / 1000, dt = Math.min(0.2, real); last = now; t += dt;
      const p = live.current; enter = Math.min(1, enter + real / 0.95); // entrance runs on wall-clock time, even on slow GPUs
      pose(p.anim, p, dt);
      S.open = damp(S.open, p.speaking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 4.7)) : 0, 18, dt);
      blink = Math.max(0, blink - dt / 0.13); nextBlink -= dt;
      if (nextBlink <= 0) { blink = 1; nextBlink = 2.4 + Math.random() * 3.2; }
      cmp = damp(cmp, minimisedK(p.minimised), 5, dt);

      const amp = reduce ? 0 : S.bobAmp;
      const bob = Math.sin(t * 1.7) * 0.05 * amp + (p.anim === "celebrating" ? Math.abs(Math.sin(t * 9)) * 0.14 : 0);
      const e = back(enter);
      bot.position.y = bob + (1 - e) * 1.1; bot.scale.setScalar(Math.max(0.001, e)); bot.rotation.y = S.spin; bot.rotation.z = S.tilt;
      body.scale.set(1 + Math.sin(t * 2.1) * 0.012 * amp, 1 + Math.sin(t * 2.1 + 1) * 0.014 * amp, 1);
      head.rotation.set(S.hx, S.hy, S.hz);
      ant.rotation.z = Math.sin(t * 2.4) * 0.18 * amp - S.hz * 0.4; (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.7 + S.glow * 0.6 + Math.sin(t * 3) * 0.2 * amp;
      for (const d of ears) (d.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + S.glow * 0.7;
      jet.scale.setScalar(1 + Math.sin(t * 5) * 0.05 * amp); belt.rotation.z = t * 0.4;

      const L = arms[0], R = arms[1];
      L.sh.rotation.set(S.lf, 0, -S.lo); L.el.rotation.set(S.le, 0, -S.lw);
      R.sh.rotation.set(S.rf, 0, S.ro); R.el.rotation.set(S.re, 0, S.rw);
      // The paper sits between the hands, tilted toward the reader's eyes.
      paperG.position.set(0, -0.02 + (1 - S.paper) * -0.35, 0.42 + S.paper * 0.16); paperG.rotation.set(-0.25, 0, Math.sin(t * 1.3) * 0.02 * amp); paperG.scale.setScalar(Math.max(0.001, S.paper));
      chips.forEach(({ m, i }) => {
        const a = t * 0.9 + (i * Math.PI * 2) / 3; const r = 0.95;
        m.position.set(bot.position.x + Math.sin(a) * r, bot.position.y + 0.35 + Math.sin(a * 1.7) * 0.18, 0.35 + Math.cos(a) * 0.6);
        m.rotation.y = Math.sin(a) * 0.4; (m.material as THREE.MeshBasicMaterial).opacity = damp((m.material as THREE.MeshBasicMaterial).opacity, S.chips * (Math.cos(a) > -0.6 ? 0.92 : 0.35), 6, dt); m.visible = (m.material as THREE.MeshBasicMaterial).opacity > 0.02;
      });
      const since = (performance.now() - burst.current) / 1000;
      if (since < 2.2 && !reduce) {
        const pos = sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
        sv.forEach((v, i) => { const q = since; pos.setXYZ(i, v.vx * q * 0.7, 0.9 + v.vy * q - 2.2 * q * q, v.vz * q * 0.5 + 0.2); });
        pos.needsUpdate = true; (sparks.material as THREE.PointsMaterial).opacity = clamp(1 - since / 2.2); (sparks.material as THREE.PointsMaterial).color.setHSL((since * 0.8) % 1, 0.8, 0.75);
      } else (sparks.material as THREE.PointsMaterial).opacity = 0;

      drawFace(fc, S, blink, t); faceTex.needsUpdate = true;
      // Camera eases between the full-body view and a head-and-shoulders view when minimised.
      const z = 6.3 - cmp * 3.5, y = 0.12 + cmp * 0.5; cam.position.set(0, y + 0.55, z); cam.lookAt(0, y + 0.05 + cmp * 0.2, 0);
      renderer.render(scene, cam);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", onMove); document.removeEventListener("visibilitychange", onVis);
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); }); });
      envTex.dispose(); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, []); // one persistent scene for the whole session; props are read through a ref

  return <div ref={host} className="pip-canvas" aria-hidden="true" />;
}
