import { MutableRefObject, useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Anim } from "./scripts";
import { buildScout, Face, newFace } from "./scoutModel";

export interface Point2 { x: number; y: number }
interface Props { anim: Anim; speaking: boolean; minimised: boolean; celebrate: number; paused: boolean; pointRef: MutableRefObject<Point2 | null> }

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const damp = (cur: number, to: number, k: number, dt: number) => cur + (to - cur) * (1 - Math.exp(-k * dt));
const back = (x: number) => { x = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

/** Face + pose parameters that are blended smoothly every frame, so states never snap. */
const init = () => ({
  ...newFace(),
  hx: 0, hy: 0, hz: 0, tilt: 0, bobAmp: 1, spin: 0, paper: 0, chips: 0, glow: 0.7,
  lo: 0.4, lf: 0, le: -0.1, lw: 0, ro: 0.4, rf: 0, re: -0.1, rw: 0,
});
type S = ReturnType<typeof init>;

function paperTexture() {
  const cv = document.createElement("canvas"); cv.width = 256; cv.height = 320; const c = cv.getContext("2d")!;
  c.fillStyle = "#fbfdff"; c.fillRect(0, 0, 256, 320);
  c.fillStyle = "#8f9be6"; c.fillRect(24, 28, 90, 12);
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
    const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(2, 3, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0xb8c0ff, 1.3); rim.position.set(-3, 1.5, -2); scene.add(rim);
    scene.add(new THREE.AmbientLight(0xd6dcff, 0.4));

    const rig = buildScout(); scene.add(rig.root);
    const { root: bot, body, head, ant, bulb, ring, arms } = rig;

    // Paper (held while reading) and floating data chips (while processing)
    const paperG = new THREE.Group(); body.add(paperG);
    const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.7), new THREE.MeshBasicMaterial({ map: paperTexture(), side: THREE.DoubleSide, toneMapped: false })); paperG.add(paper);
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 0.72), new THREE.MeshBasicMaterial({ color: 0x8f9be6, transparent: true, opacity: 0.3 })); edge.position.z = -0.004; paperG.add(edge);
    const chips = ["#8f9be6", "#ffc24b", "#43e6a0"].map((col, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.2), new THREE.MeshBasicMaterial({ map: chipTexture(col), transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: false })); scene.add(m); return { m, i }; });
    const sparks = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(36 * 3), 3)), new THREE.PointsMaterial({ size: 0.07, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
    scene.add(sparks); const sv = Array.from({ length: 36 }, () => ({ vx: (Math.random() - 0.5) * 2.4, vy: 1 + Math.random() * 2.2, vz: (Math.random() - 0.2) * 1.2 }));

    const S = init(); let blink = 0, nextBlink = 2.2, enter = 0, cmp = props.minimised ? 1 : 0, last = performance.now(), t = 0, raf = 0, visible = true;
    const look = { x: 0, y: 0 };
    const onMove = (e: PointerEvent) => { look.x = (e.clientX / innerWidth) * 2 - 1; look.y = (e.clientY / innerHeight) * 2 - 1; };
    addEventListener("pointermove", onMove, { passive: true });
    const onVis = () => { visible = !document.hidden; last = performance.now(); };
    document.addEventListener("visibilitychange", onVis);
    const resize = () => { const w = el.clientWidth || 1, h = el.clientHeight || 1; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(resize); ro.observe(el); resize();

    function pose(a: Anim, p: Props, dt: number) {
      const T: Partial<S> = {}; const set = (o: Partial<S>) => Object.assign(T, o);
      const pt = p.pointRef.current;
      set({ eye: 1, happy: 0, browLr: 0, browLt: 0, browRr: 0, browRt: 0, mouth: 0.5, tint: 0, scan: 0, paper: 0, chips: 0, glow: 0.7, hx: look.y * 0.1, hy: look.x * 0.28, hz: 0, tilt: 0, bobAmp: 1, spin: 0,
        lo: 0.4, lf: 0, le: -0.1, lw: 0, ro: 0.4, rf: 0, re: -0.1, rw: 0, gx: look.x * 0.7, gy: look.y * 0.5 });
      switch (a) {
        case "greeting": set({ happy: 0.75, mouth: 1, hz: 0.1, hy: 0.05, ro: 2.5, rf: 0, re: -0.3, rw: Math.sin(t * 9) * 0.55, gx: 0, gy: 0 }); break;
        case "listening": set({ eye: 1.12, hz: 0.2, hx: -0.04, mouth: 0.4, browLr: 0.5, browRr: 0.5, gx: 0, gy: -0.1 }); break;
        case "reading": {
          const ph = (t * 0.5) % 1, line = Math.floor(t * 0.5) % 3, up = (t % 6.5) > 5.7;
          set({ paper: 1, hx: up ? 0.05 : 0.3, hy: 0, eye: 0.78, mouth: 0.35, browLr: -0.15, browRr: -0.15, browLt: -0.35, browRt: -0.35,
            gx: up ? 0.2 : -1 + 2 * clamp(ph * 1.15), gy: up ? -0.55 : 0.55 + line * 0.18, lo: -0.35, lf: -1.45, le: -0.55, ro: -0.35, rf: -1.45, re: -0.55 }); break; }
        case "thinking": set({ hz: -0.16, hy: 0.14, hx: -0.05, eye: 0.9, mouth: 0.1, gx: 0.6 + Math.sin(t * 0.8) * 0.15, gy: -0.55, browRr: 0.8, browLt: -0.3,
          ro: -0.45, rf: -2.0, re: -1.45, bobAmp: 0.6 }); break;
        case "processing": set({ scan: 1, eye: 0.8, mouth: 0.3, chips: 1, hy: Math.sin(t * 1.4) * 0.28, hx: 0.08, glow: 1.2, gx: Math.sin(t * 2.2) * 0.9, gy: 0,
          lo: 0.5, lf: -0.9, le: -0.8 + Math.sin(t * 8) * 0.1, ro: 0.5, rf: -0.9, re: -0.8 + Math.cos(t * 8) * 0.1 }); break;
        case "explaining": {
          const dx = pt?.x ?? -1, dy = pt?.y ?? 0.1; const left = dx < 0;
          const o = clamp(Math.atan2(Math.abs(dx), -clamp(dy, -0.7, 0.5)), 0.5, 2.7);
          set({ happy: 0.25, mouth: 0.85, hy: clamp(dx) * 0.38, hz: clamp(dx) * -0.06, gx: clamp(dx) * 0.9, gy: clamp(-dy) * 0.6,
            ...(left ? { lo: o, lf: -0.2, le: -0.15, ro: 0.5, rf: -0.4 + Math.sin(t * 2.2) * 0.12, re: -0.4 } : { ro: o, rf: -0.2, re: -0.15, lo: 0.5, lf: -0.4 + Math.sin(t * 2.2) * 0.12, le: -0.4 }) }); break; }
        case "confused": set({ hz: 0.24, hx: 0.04, eye: 0.95, mouth: -0.2, browLr: 0.9, browLt: 0.3, browRr: -0.1, browRt: -0.4, gx: Math.sin(t * 1.5) * 0.7, gy: -0.2, ro: 2.0, rf: -0.3, re: -0.3, rw: Math.sin(t * 5) * 0.12 }); break;
        case "happy": set({ happy: 1, mouth: 1, hz: Math.sin(t * 2.5) * 0.06, lo: 0.8, ro: 0.8, lf: -0.1, rf: -0.1, bobAmp: 1.6, glow: 1 }); break;
        case "celebrating": set({ happy: 1, mouth: 1, open: 0, hz: Math.sin(t * 6) * 0.12, lo: 2.6 + Math.sin(t * 9) * 0.15, ro: 2.6 - Math.sin(t * 9) * 0.15, lw: Math.sin(t * 9) * 0.3, rw: Math.sin(t * 9) * 0.3, bobAmp: 3, spin: Math.sin(t * 3) * 0.35, glow: 1.2 }); break;
        case "error": set({ tint: 1, eye: 0.9, mouth: -0.6, hx: 0.08, hz: -0.1, browLr: 0.5, browRr: 0.5, browLt: 1, browRt: 1, gx: 0, gy: 0.2, lo: 0.9, ro: 0.9, lf: -0.4, rf: -0.4, le: -0.5, re: -0.5, bobAmp: 0.4 }); break;
        default: break;
      }
      const k = reduce ? 40 : a === "celebrating" ? 9 : 5.2;
      for (const key of Object.keys(T) as (keyof S)[]) (S[key] as number) = damp(S[key], T[key] as number, key === "gx" || key === "gy" ? 9 : k, dt);
    }

    function frame(now: number) {
      raf = requestAnimationFrame(frame);
      const p = live.current;
      if (!visible || p.paused) { last = now; return; } // hidden (another Scout is on stage) or tab in the background: do no work
      const real = (now - last) / 1000, dt = Math.min(0.2, real); last = now; t += dt;
      enter = Math.min(1, enter + real / 0.95);
      pose(p.anim, p, dt);
      S.open = damp(S.open, p.speaking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 13)) * (0.6 + 0.4 * Math.sin(t * 4.7)) : 0, 18, dt);
      blink = Math.max(0, blink - dt / 0.13); nextBlink -= dt;
      if (nextBlink <= 0) { blink = 1; nextBlink = 2.4 + Math.random() * 3.2; }
      cmp = damp(cmp, p.minimised ? 1 : 0, 5, dt);

      const amp = reduce ? 0 : S.bobAmp;
      const bob = Math.sin(t * 1.7) * 0.05 * amp + (p.anim === "celebrating" ? Math.abs(Math.sin(t * 9)) * 0.14 : 0);
      const e = back(enter);
      bot.position.y = bob + (1 - e) * 1.1; bot.scale.setScalar(Math.max(0.001, e)); bot.rotation.y = S.spin; bot.rotation.z = S.tilt;
      body.scale.set(1 + Math.sin(t * 2.1) * 0.01 * amp, 1 + Math.sin(t * 2.1 + 1) * 0.012 * amp, 1);
      head.rotation.set(S.hx, S.hy, S.hz);
      ant.rotation.z = Math.sin(t * 2.4) * 0.16 * amp - S.hz * 0.4; (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.16 + S.glow * 0.1 + Math.sin(t * 3) * 0.06 * amp;
      ring.scale.setScalar(1 + Math.sin(t * 2.2) * 0.04 * amp);

      const L = arms[0], R = arms[1];
      L.sh.rotation.set(S.lf, 0, -S.lo); L.el.rotation.set(S.le, 0, -S.lw);
      R.sh.rotation.set(S.rf, 0, S.ro); R.el.rotation.set(S.re, 0, S.rw);
      paperG.position.set(0, -0.4 + (1 - S.paper) * -0.4, 0.62 + S.paper * 0.08); paperG.rotation.set(-0.35, 0, Math.sin(t * 1.3) * 0.02 * amp); paperG.scale.setScalar(Math.max(0.001, S.paper));
      chips.forEach(({ m, i }) => {
        const a = t * 0.9 + (i * Math.PI * 2) / 3; const r = 1.05;
        m.position.set(bot.position.x + Math.sin(a) * r, bot.position.y + 0.55 + Math.sin(a * 1.7) * 0.2, 0.35 + Math.cos(a) * 0.6);
        m.rotation.y = Math.sin(a) * 0.4; const mm = m.material as THREE.MeshBasicMaterial;
        mm.opacity = damp(mm.opacity, S.chips * (Math.cos(a) > -0.6 ? 0.92 : 0.35), 6, dt); m.visible = mm.opacity > 0.02;
      });
      const since = (performance.now() - burst.current) / 1000;
      if (since < 2.2 && !reduce) {
        const pos = sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
        sv.forEach((v, i) => { pos.setXYZ(i, v.vx * since * 0.7, 1.2 + v.vy * since - 2.2 * since * since, v.vz * since * 0.5 + 0.2); });
        pos.needsUpdate = true; (sparks.material as THREE.PointsMaterial).opacity = clamp(1 - since / 2.2); (sparks.material as THREE.PointsMaterial).color.setHSL((since * 0.8) % 1, 0.8, 0.75);
      } else (sparks.material as THREE.PointsMaterial).opacity = 0;

      rig.update(S as Face, blink, t);
      // Camera eases between the full-body view and a head-and-shoulders view when minimised.
      const z = 7.4 - cmp * 4.0, y = 0.05 + cmp * 0.5; cam.position.set(0, y + 0.45, z); cam.lookAt(0, y + 0.02 + cmp * 0.1, 0);
      renderer.render(scene, cam);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf); ro.disconnect(); removeEventListener("pointermove", onMove); document.removeEventListener("visibilitychange", onVis);
      scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose(); x.dispose(); }); });
      rig.dispose(); envTex.dispose(); pmrem.dispose(); renderer.dispose(); renderer.domElement.remove();
    };
  }, []); // one persistent scene for the whole session; props are read through a ref

  return <div ref={host} className="pip-canvas" aria-hidden="true" />;
}
