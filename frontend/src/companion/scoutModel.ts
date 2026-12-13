import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** One character, one model. Scout is white pearl with a black visor and lavender accents. Used by the landing story and the companion panel. */
export const LAV = 0x8f9be8;
export const LAV_CSS = "#8f9be6";
const AMBER_CSS = "#ffc24b";
/** Distance from the model origin down to the bottom of the hover ring. */
export const HOVER = 1.28;

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export interface Face { eye: number; happy: number; browLr: number; browLt: number; browRr: number; browRt: number; mouth: number; open: number; gx: number; gy: number; tint: number; scan: number }
export const newFace = (): Face => ({ eye: 1, happy: 0, browLr: 0, browLt: 0, browRr: 0, browRt: 0, mouth: 0.5, open: 0, gx: 0, gy: 0, tint: 0, scan: 0 });

const FW = 320, FH = 212; // matches the 1.36 x 0.9 face plane

/** The visor: round lavender eyes with a white highlight and a small smile, as in the reference. */
export function drawFace(c: CanvasRenderingContext2D, f: Face, blink: number, t: number) {
  c.clearRect(0, 0, FW, FH); c.save();
  c.beginPath(); c.roundRect(0, 0, FW, FH, 66); c.clip(); // rounded visor: the corners stay transparent
  c.fillStyle = "#030305"; c.fillRect(0, 0, FW, FH);
  const col = f.tint > 0.5 ? AMBER_CSS : LAV_CSS;
  c.fillStyle = col; c.strokeStyle = col; c.lineCap = "round";
  const open = clamp(f.eye, 0, 1.2) * (1 - blink * 0.94);
  for (const side of [-1, 1] as const) {
    const cx = 160 + side * 69 + f.gx * 10, cy = 100 + f.gy * 9;
    if (f.happy > 0.55) {
      c.lineWidth = 12; c.beginPath(); c.arc(cx, cy + 14, 25, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    } else {
      const w = 64, h = Math.max(5, 82 * open * (1 - f.happy * 0.45));
      c.beginPath(); c.roundRect(cx - w / 2, cy - h / 2 + f.happy * 8, w, h, Math.min(30, h / 2)); c.fill();
      if (h > 26) { c.fillStyle = "#ffffff"; c.beginPath(); c.arc(cx - 12 + f.gx * 3, cy - h / 2 + Math.min(22, h * 0.27), Math.min(11, h * 0.16), 0, 7); c.fill(); c.fillStyle = col; }
    }
    const raise = side < 0 ? f.browLr : f.browRr, tilt = side < 0 ? f.browLt : f.browRt;
    if (Math.abs(raise) + Math.abs(tilt) > 0.05) {
      c.lineWidth = 7; const by = cy - 62 - raise * 16;
      c.beginPath(); c.moveTo(cx - 22, by + (side < 0 ? 1 : -1) * tilt * 10); c.lineTo(cx + 22, by + (side < 0 ? -1 : 1) * tilt * 10); c.stroke();
    }
  }
  if (f.happy > 0.3) { c.fillStyle = `rgba(255,150,200,${0.45 * f.happy})`; for (const x of [52, 268]) { c.beginPath(); c.ellipse(x, 142, 17, 9, 0, 0, 7); c.fill(); } c.fillStyle = col; }
  const my = 166, mw = 28 + f.happy * 10;
  c.lineWidth = 8; c.beginPath();
  if (f.open > 0.12) { c.ellipse(160, my + 4, mw * 0.5, 4 + f.open * 12, 0, 0, 7); c.fill(); }
  else { c.moveTo(160 - mw, my); c.quadraticCurveTo(160, my + f.mouth * 26, 160 + mw, my); c.stroke(); }
  if (f.scan > 0.05) {
    const x = ((t * 170) % 420) - 50, g = c.createLinearGradient(x - 30, 0, x + 30, 0);
    g.addColorStop(0, "rgba(143,155,230,0)"); g.addColorStop(0.5, `rgba(214,220,255,${0.5 * f.scan})`); g.addColorStop(1, "rgba(143,155,230,0)");
    c.fillStyle = g; c.fillRect(x - 30, 20, 60, FH - 40);
  }
  c.restore();
}

export interface Arm { sh: THREE.Group; el: THREE.Group; s: number }
export interface Rig {
  root: THREE.Group; body: THREE.Group; head: THREE.Group; arms: Arm[]; ant: THREE.Group; bulb: THREE.Mesh; ring: THREE.Mesh;
  /** Redraws the face texture. */
  update: (f: Face, blink: number, t: number) => void;
  dispose: () => void;
}

export function buildScout(): Rig {
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf8f9fc, roughness: 0.34, metalness: 0.02, clearcoat: 0.9, clearcoatRoughness: 0.25 });
  const lav = new THREE.MeshStandardMaterial({ color: LAV, roughness: 0.42, metalness: 0.04, emissive: LAV, emissiveIntensity: 0.16 });
  const glass = new THREE.MeshPhysicalMaterial({ color: 0x030305, roughness: 0.08, metalness: 0.5, clearcoat: 1, clearcoatRoughness: 0.05 });

  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const put = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, parent: THREE.Object3D = body) => { o.position.set(x, y, z); parent.add(o); return o; };

  // Round body, lavender neck ring and target-style chest button
  const torso = put(new THREE.Mesh(new THREE.SphereGeometry(0.55, 56, 40), pearl), 0, -0.5, 0); torso.scale.set(1, 1, 0.95);
  const neck = put(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.06, 16, 48), lav), 0, 0.03, 0); neck.rotation.x = Math.PI / 2; neck.scale.set(1, 0.9, 1);
  put(new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.036, 16, 40), lav), 0, -0.38, 0.52);
  put(new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.02, 12, 32), pearl), 0, -0.38, 0.527);
  put(new THREE.Mesh(new THREE.CircleGeometry(0.075, 28), lav), 0, -0.38, 0.532);

  // Wide rounded head with a black visor
  const head = put(new THREE.Group(), 0, 0.57, 0);
  head.add(new THREE.Mesh(new RoundedBoxGeometry(1.56, 1.08, 1.06, 10, 0.5), pearl));
  const vw = 1.4, vh = 0.94, vr = 0.3, shape = new THREE.Shape();
  shape.moveTo(-vw / 2 + vr, -vh / 2); shape.lineTo(vw / 2 - vr, -vh / 2); shape.absarc(vw / 2 - vr, -vh / 2 + vr, vr, -Math.PI / 2, 0, false); shape.lineTo(vw / 2, vh / 2 - vr);
  shape.absarc(vw / 2 - vr, vh / 2 - vr, vr, 0, Math.PI / 2, false); shape.lineTo(-vw / 2 + vr, vh / 2); shape.absarc(-vw / 2 + vr, vh / 2 - vr, vr, Math.PI / 2, Math.PI, false);
  shape.lineTo(-vw / 2, -vh / 2 + vr); shape.absarc(-vw / 2 + vr, -vh / 2 + vr, vr, Math.PI, Math.PI * 1.5, false);
  put(new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 20 }), glass), 0, -0.01, 0.47, head);
  const faceCv = document.createElement("canvas"); faceCv.width = FW; faceCv.height = FH; const fc = faceCv.getContext("2d")!;
  const faceTex = new THREE.CanvasTexture(faceCv); faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4;
  put(new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.9), new THREE.MeshBasicMaterial({ map: faceTex, toneMapped: false, transparent: true, alphaTest: 0.3 })), 0, -0.01, 0.585, head);
  for (const s of [-1, 1]) put(new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.42, 0.34, 5, 0.07), lav), s * 0.82, -0.03, 0, head);
  const ant = put(new THREE.Group(), 0, 0.5, 0, head);
  put(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.24, 12), pearl), 0, 0.12, 0, ant);
  const bulb = put(new THREE.Mesh(new THREE.SphereGeometry(0.095, 24, 18), lav), 0, 0.3, 0, ant);

  // Arms: lavender shoulder, white upper arm, elbow, forearm, round fist with a thumb
  const arms: Arm[] = [-1, 1].map((s) => {
    const sh = new THREE.Group(); sh.position.set(s * 0.5, -0.2, 0.02); sh.rotation.order = "XYZ"; body.add(sh);
    sh.add(new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 18), lav));
    put(new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.16, 8, 16), pearl), 0, -0.17, 0, sh);
    const el = put(new THREE.Group(), 0, -0.31, 0, sh); el.rotation.order = "XYZ";
    put(new THREE.Mesh(new THREE.SphereGeometry(0.085, 18, 14), pearl), 0, 0, 0, el);
    put(new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.1, 8, 16), pearl), 0, -0.12, 0, el);
    const hand = put(new THREE.Mesh(new THREE.SphereGeometry(0.125, 24, 18), pearl), 0, -0.3, 0, el); hand.scale.set(1, 1.02, 0.92);
    put(new THREE.Mesh(new THREE.SphereGeometry(0.048, 14, 12), pearl), -s * 0.1, -0.28, 0.06, el);
    return { sh, el, s };
  });

  // Floating ring instead of legs
  const ring = put(new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.04, 14, 56), lav), 0, -HOVER + 0.04, 0); ring.rotation.x = Math.PI / 2;

  return {
    root, body, head, arms, ant, bulb, ring,
    update(f, blink, t) { drawFace(fc, f, blink, t); faceTex.needsUpdate = true; },
    dispose() { root.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); faceTex.dispose(); pearl.dispose(); lav.dispose(); glass.dispose(); },
  };
}
