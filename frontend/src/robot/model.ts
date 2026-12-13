import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/** The one BriefReady robot, shared by the companion panel and the landing story. */
export const ACCENT = 0x8f9ae3;   // periwinkle: eyes, antenna, hover ring
export const TRIM = 0x6e78cc;     // deeper periwinkle: collar, pods, shoulders

function roundedRect(w: number, h: number, r: number) {
  const x = w / 2, y = h / 2, shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y); shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return shape;
}

/** The model is centred on its chest: it spans roughly y = -1.4 (hover ring) to 1.65 (antenna). */
export function buildCharacter() {
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xeceef5, roughness: 0.3, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15 });
  const trim = new THREE.MeshPhysicalMaterial({ color: TRIM, roughness: 0.28, metalness: 0.2, clearcoat: 1 });
  const accent = new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const screen = new THREE.MeshPhysicalMaterial({ color: 0x030305, roughness: 0.12, clearcoat: 1, envMapIntensity: 0.25 });

  const robot = new THREE.Group();
  const part = (name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g;
  };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };

  // Wide rounded head, black visor, two large eyes, side pods and a ball antenna
  const head = part("head", robot, 0, 0.62, 0);
  mesh(new RoundedBoxGeometry(1.8, 1.32, 1.3, 8, 0.58), pearl, head);
  mesh(new THREE.ExtrudeGeometry(roundedRect(1.5, 0.98, 0.34), { depth: 0.07, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 }), screen, head, 0, -0.03, 0.6);
  const eyes = part("eyes", head, 0, 0, 0.72);
  const faces: { eye: THREE.Group; open: THREE.Group; arc: THREE.Mesh; brow: THREE.Mesh }[] = [];
  for (const s of [-1, 1]) {
    const eye = part("eye", eyes, s * 0.34, 0, 0);
    const open = part("open", eye);
    mesh(new THREE.ShapeGeometry(roundedRect(0.31, 0.39, 0.14), 16), accent, open);
    mesh(new THREE.CircleGeometry(0.052, 20), white, open, -0.05, 0.09, 0.005);
    const arc = mesh(new THREE.TorusGeometry(0.15, 0.05, 10, 32, Math.PI), accent, eye, 0, -0.05, 0);
    const brow = mesh(new THREE.CapsuleGeometry(0.028, 0.18, 6, 12), accent, eyes, s * 0.34, 0.32, 0);
    brow.rotation.z = Math.PI / 2;
    faces.push({ eye, open, arc, brow });
    mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 32), trim, head, s * 0.93, 0, 0).rotation.z = Math.PI / 2;
    mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.08, 32), accent, head, s * 1.04, 0, 0).rotation.z = Math.PI / 2;
  }
  // A small smile below the eyes. It flips into a frown when the robot is puzzled, and opens while it talks.
  const smile = mesh(new THREE.TorusGeometry(0.13, 0.034, 10, 28, Math.PI * 0.8), accent, head, 0, -0.25, 0.72);
  smile.rotation.z = Math.PI * 1.1;
  const talk = mesh(new THREE.CircleGeometry(0.09, 24), accent, head, 0, -0.32, 0.72);
  talk.visible = false;
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.22, 12), pearl, head, 0, 0.74, 0);
  const tip = mesh(new THREE.SphereGeometry(0.13, 24, 16), accent, head, 0, 0.93, 0);

  // Collar, round body and the ringed chest button
  mesh(new THREE.TorusGeometry(0.4, 0.085, 16, 48), trim, robot, 0, -0.08, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.68, 48, 32), pearl, robot, 0, -0.62, 0).scale.set(1, 0.94, 0.9);
  mesh(new THREE.TorusGeometry(0.17, 0.04, 16, 48), trim, robot, 0, -0.56, 0.61);
  mesh(new THREE.CircleGeometry(0.14, 40), pearl, robot, 0, -0.56, 0.615);
  mesh(new THREE.CircleGeometry(0.085, 32), accent, robot, 0, -0.56, 0.625);

  // Arms: each group pivots at the shoulder; each thumb turns about its hand so it can pinch
  const arms: THREE.Group[] = [], thumbs: THREE.Group[] = [];
  let finger!: THREE.Mesh;
  for (const s of [-1, 1]) {
    const arm = part(s < 0 ? "armLeft" : "armRight", robot, s * 0.68, -0.36, 0.05);
    mesh(new THREE.SphereGeometry(0.16, 24, 16), trim, arm);
    mesh(new THREE.CapsuleGeometry(0.105, 0.24, 8, 20), pearl, arm, 0, -0.26, 0);
    mesh(new THREE.SphereGeometry(0.17, 24, 16), pearl, arm, 0, -0.55, 0);
    const thumb = part("thumb", arm, 0, -0.55, 0);
    mesh(new THREE.SphereGeometry(0.075, 16, 12), pearl, thumb, -s * 0.14, -0.02, 0.09);
    if (s > 0) finger = mesh(new THREE.CapsuleGeometry(0.05, 0.14, 6, 12), pearl, arm, 0, -0.75, 0);
    arms.push(arm); thumbs.push(thumb);
  }
  finger.scale.setScalar(0.001);

  // Hover ring instead of legs
  const hover = mesh(new THREE.TorusGeometry(0.4, 0.05, 12, 48), accent, robot, 0, -1.34, 0);
  hover.rotation.x = Math.PI / 2;

  return { robot, head, eyes, faces, arms, thumbs, finger, tip, hover, smile, talk };
}
