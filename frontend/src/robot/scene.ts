import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildProps } from "./props";
import { mixPoses, STATES, type Pose, type RobotState } from "./states";

const BLUE = 0x2f6bff;
const CYAN = 0x35e6ff;

/** A slab with well rounded corners, which a rounded box this thin cannot give. */
function visorShape(w: number, h: number, r: number) {
  const x = w / 2, y = h / 2, shape = new THREE.Shape();
  shape.moveTo(-x + r, -y);
  shape.lineTo(x - r, -y); shape.quadraticCurveTo(x, -y, x, -y + r);
  shape.lineTo(x, y - r); shape.quadraticCurveTo(x, y, x - r, y);
  shape.lineTo(-x + r, y); shape.quadraticCurveTo(-x, y, -x, y - r);
  shape.lineTo(-x, -y + r); shape.quadraticCurveTo(-x, -y, -x + r, -y);
  return new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 16 });
}

/** Builds the companion and returns the function that applies a pose to it. */
function buildRobot() {
  const pearl = new THREE.MeshPhysicalMaterial({ color: 0xf3f4fb, roughness: 0.28, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.15, iridescence: 0.25 });
  const blue = new THREE.MeshStandardMaterial({ color: BLUE, emissive: BLUE, emissiveIntensity: 0.35, roughness: 0.25, metalness: 0.4 });
  const cyan = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false });
  const screen = new THREE.MeshPhysicalMaterial({ color: 0x050a18, roughness: 0.12, clearcoat: 1, envMapIntensity: 0.4 });

  const robot = new THREE.Group();
  const part = (name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g;
  };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };

  // Head with a dark visor and two large digital eyes
  const head = part("head", robot, 0, 0.62, 0);
  mesh(new RoundedBoxGeometry(1.8, 1.3, 1.3, 8, 0.56), pearl, head);
  mesh(visorShape(1.42, 0.9, 0.34), screen, head, 0, -0.02, 0.6);
  const eyes = part("eyes", head, 0, 0, 0.715);
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const faces: { eye: THREE.Group; open: THREE.Group; arc: THREE.Mesh; brow: THREE.Mesh }[] = [];
  for (const s of [-1, 1]) {
    const eye = part("eye", eyes, s * 0.31, 0, 0);
    const open = part("open", eye);
    mesh(new THREE.CapsuleGeometry(0.15, 0.12, 8, 24), cyan, open).scale.z = 0.12;
    mesh(new THREE.CircleGeometry(0.052, 20), white, open, -0.045, 0.09, 0.025);
    const arc = mesh(new THREE.TorusGeometry(0.15, 0.05, 10, 32, Math.PI), cyan, eye, 0, -0.05, 0);
    const brow = mesh(new THREE.CapsuleGeometry(0.028, 0.18, 6, 12), cyan, eyes, s * 0.31, 0.32, 0);
    brow.rotation.z = Math.PI / 2;
    faces.push({ eye, open, arc, brow });
    // Side pods
    const pod = mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.16, 32), blue, head, s * 0.92, 0, 0);
    pod.rotation.z = Math.PI / 2;
    const ring = mesh(new THREE.TorusGeometry(0.15, 0.028, 12, 32), cyan, head, s * 1.005, 0, 0);
    ring.rotation.y = Math.PI / 2;
  }
  mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.24, 12), pearl, head, 0, 0.74, 0);
  mesh(new THREE.SphereGeometry(0.11, 24, 16), cyan, head, 0, 0.9, 0);

  // Rounded egg-shaped body with a chest light
  const collar = mesh(new THREE.TorusGeometry(0.34, 0.07, 16, 48), blue, robot, 0, -0.08, 0);
  collar.rotation.x = Math.PI / 2;
  const body = mesh(new THREE.SphereGeometry(0.66, 48, 32), pearl, robot, 0, -0.6, 0);
  body.scale.set(1, 0.92, 0.86);
  mesh(new THREE.TorusGeometry(0.15, 0.03, 12, 40), blue, robot, 0, -0.5, 0.57);
  mesh(new THREE.CircleGeometry(0.085, 32), cyan, robot, 0, -0.5, 0.585);

  // Small arms with mitten hands. Each group pivots at the shoulder.
  const arms: THREE.Group[] = [];
  let finger!: THREE.Mesh;
  for (const s of [-1, 1]) {
    const arm = part(s < 0 ? "armLeft" : "armRight", robot, s * 0.66, -0.36, 0.05);
    mesh(new THREE.SphereGeometry(0.13, 24, 16), blue, arm);
    mesh(new THREE.CapsuleGeometry(0.11, 0.24, 8, 20), pearl, arm, 0, -0.24, 0);
    mesh(new THREE.SphereGeometry(0.155, 24, 16), pearl, arm, 0, -0.52, 0);
    mesh(new THREE.SphereGeometry(0.065, 16, 12), pearl, arm, -s * 0.13, -0.47, 0.06);
    if (s > 0) finger = mesh(new THREE.CapsuleGeometry(0.05, 0.14, 6, 12), pearl, arm, 0, -0.7, 0);
    arms.push(arm);
  }

  // Hover ring instead of legs
  const hover = mesh(new THREE.TorusGeometry(0.36, 0.045, 12, 48), cyan, robot, 0, -1.34, 0);
  hover.rotation.x = Math.PI / 2;

  const props = buildProps(robot, CYAN, BLUE);

  const apply = (p: Pose, t: number, blink: number) => {
    robot.position.set(p.sway, p.lift, 0);
    robot.rotation.y = -0.22 + p.turn;
    head.rotation.set(p.pitch, p.yaw, p.roll);
    hover.scale.setScalar(1 - p.lift * 0.6); // the ring shrinks as the robot rises
    hover.position.y = -1.34 - p.lift * 0.4;
    arms[0].rotation.set(p.lx, 0, p.lz);
    arms[1].rotation.set(p.rx, 0, p.rz);
    finger.scale.setScalar(Math.max(0.001, p.point));
    eyes.position.set(p.gazeX, p.gazeY, 0.715);
    faces.forEach(({ open, arc, brow }, i) => {
      const height = i === 0 ? p.openL : p.openR;
      open.scale.set(1 - p.smile, Math.max(0.06, height * (1 - blink)) * (1 - p.smile), 1);
      open.visible = p.smile < 0.98;
      arc.scale.setScalar(Math.max(0.001, p.smile));
      arc.visible = p.smile > 0.02;
      brow.scale.setScalar(Math.max(0.001, p.brows));
      brow.visible = p.brows > 0.02;
      brow.rotation.z = Math.PI / 2 + (i === 0 ? p.tiltL : p.tiltR);
      brow.position.y = 0.32 + (height - 0.8) * 0.12;
    });
    props(p, t);
  };

  return { robot, apply };
}

/**
 * Animates the robot in the canvas. The loop pauses in hidden tabs and while the robot is not displayed.
 * With reduced motion it holds a still pose for each state instead.
 */
export function mountRobot(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "low-power" });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.65;
  const key = new THREE.DirectionalLight(0xffffff, 1.3); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(CYAN, 1.6); rim.position.set(-4, 1, -2); scene.add(rim);
  const { robot, apply } = buildRobot();
  scene.add(robot);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.4, 6.2);
  camera.lookAt(0, 0.04, 0);

  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const weights = Object.fromEntries(STATES.map((s) => [s, s === "idle" ? 1 : 0])) as Record<RobotState, number>;
  let target: RobotState = "idle";
  let raf = 0, last = 0, t = 0, nextBlink = 2.5;

  const draw = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const sinceBlink = t - nextBlink;
    const blink = !still && sinceBlink > 0 ? Math.sin(Math.min(1, sinceBlink / 0.16) * Math.PI) : 0;
    if (sinceBlink > 0.16) nextBlink = t + 2 + Math.random() * 3;
    apply(mixPoses(weights, still ? 0.6 : t), still ? 0.6 : t, blink);
    renderer.render(scene, camera);
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; // a long pause must not cause a jump
    last = now;
    t += dt;
    const step = 1 - Math.exp(-dt * 7);
    for (const s of STATES) weights[s] += ((s === target ? 1 : 0) - weights[s]) * step;
    draw();
  };
  const run = () => {
    cancelAnimationFrame(raf); last = 0;
    if (!still && !document.hidden && canvas.clientWidth) raf = requestAnimationFrame(frame);
  };
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w && h) {
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    draw();
    run();
  };
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  document.addEventListener("visibilitychange", run);
  canvas.addEventListener("webglcontextrestored", fit);
  fit();

  const setState = (next: RobotState) => {
    target = next;
    if (still) { for (const s of STATES) weights[s] = s === next ? 1 : 0; draw(); }
  };

  const dispose = () => {
    cancelAnimationFrame(raf);
    resize.disconnect();
    document.removeEventListener("visibilitychange", run);
    canvas.removeEventListener("webglcontextrestored", fit);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    env.dispose(); pmrem.dispose(); renderer.dispose();
  };

  return { setState, dispose };
}
