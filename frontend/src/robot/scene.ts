import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { buildProps } from "./props";
import { mixPoses, STATES, type Pose, type RobotState } from "./states";

const BLUE = 0x4d7f9c;   // steel-teal accent for props
const CYAN = 0x43e6a0;   // Scout green: eyes, status lights and props

/** Builds Scout, the BriefReady inspector, and returns the function that applies a pose to it. */
function buildRobot() {
  const std = (color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.4, ...o });
  const hull = std(0x23455a, { metalness: 0.55, roughness: 0.38 }), hull2 = std(0x172f40, { roughness: 0.45 });
  const dark = std(0x07090f, { metalness: 0.5, roughness: 0.2 }), steel = std(0x9aa4b8, { metalness: 0.85, roughness: 0.28 }), rubber = std(0x101218, { metalness: 0.1, roughness: 0.9 });
  const glow = new THREE.MeshStandardMaterial({ color: CYAN, emissive: CYAN, emissiveIntensity: 0.85 });
  const amber = new THREE.MeshStandardMaterial({ color: 0xffc24b, emissive: 0xffc24b, emissiveIntensity: 1.2 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: CYAN, toneMapped: false });
  const lensBg = new THREE.MeshBasicMaterial({ color: 0x04060a });

  const robot = new THREE.Group();
  // The model is built with its feet at y = 0 and then centred and scaled so props around it keep their layout.
  const model = new THREE.Group(); model.scale.setScalar(0.92); model.position.y = -1.66; robot.add(model);
  const part = (name: string, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); parent.add(g); return g; };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m; };

  // Tracked base
  for (const s of [-1, 1]) {
    const unit = part("track", model, s * 0.88, 0.34, 0);
    mesh(new RoundedBoxGeometry(0.46, 0.62, 1.7, 3, 0.2), rubber, unit);
    for (let i = 0; i < 7; i++) mesh(new THREE.BoxGeometry(0.52, 0.07, 0.12), hull2, unit, 0, 0.33, -0.72 + i * 0.24);
    for (const z of [-0.62, 0, 0.62]) {
      mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 20), hull, unit, 0, 0, z).rotation.z = Math.PI / 2;
      mesh(new THREE.TorusGeometry(0.1, 0.025, 8, 20), glow, unit, s * 0.26, 0, z).rotation.y = Math.PI / 2;
    }
    mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 12), steel, model, s * 0.58, 0.72, 0).rotation.z = Math.PI / 2;
  }
  // Armoured body with name plate
  mesh(new THREE.CylinderGeometry(0.82, 0.95, 1.0, 8), hull, model, 0, 1.3, 0).rotation.y = Math.PI / 8;
  mesh(new THREE.CylinderGeometry(0.97, 0.97, 0.08, 8), dark, model, 0, 1.02, 0).rotation.y = Math.PI / 8;
  mesh(new THREE.CylinderGeometry(0.86, 0.8, 0.24, 8), hull2, model, 0, 1.92, 0).rotation.y = Math.PI / 8;
  mesh(new RoundedBoxGeometry(0.9, 0.38, 0.06, 3, 0.05), dark, model, 0, 1.38, 0.9);
  const tc = document.createElement("canvas"); tc.width = 256; tc.height = 96;
  { const c = tc.getContext("2d")!; c.fillStyle = "#06090f"; c.fillRect(0, 0, 256, 96); c.fillStyle = "#43e6a0"; c.font = "800 52px Inter, system-ui, sans-serif"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("SCOUT", 138, 50); c.fillStyle = "#ffc24b"; for (let i = 0; i < 3; i++) c.fillRect(22 + i * 11, 28, 6, 40); }
  const tt = new THREE.CanvasTexture(tc); tt.colorSpace = THREE.SRGBColorSpace;
  mesh(new THREE.PlaneGeometry(0.82, 0.3), new THREE.MeshBasicMaterial({ map: tt }), model, 0, 1.38, 0.94);
  for (const [x, y] of [[-0.55, 1.0], [0.55, 1.0], [-0.62, 1.62], [0.62, 1.62]]) mesh(new THREE.BoxGeometry(0.07, 0.3, 0.04), glow, model, x, y, 0.82).rotation.y = x < 0 ? 0.4 : -0.4;
  mesh(new THREE.BoxGeometry(0.1, 0.06, 0.03), amber, model, 0.5, 1.5, 0.94);
  mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.3, 14), steel, model, 0, 2.12, 0);

  // Binocular head
  const head = part("head", model, 0, 2.55, 0);
  mesh(new RoundedBoxGeometry(1.55, 0.72, 0.9, 5, 0.3), hull, head);
  mesh(new RoundedBoxGeometry(1.2, 0.06, 0.7, 2, 0.03), hull2, head, 0, 0.37, 0.05);
  mesh(new THREE.BoxGeometry(0.12, 0.05, 0.03), amber, head, 0, -0.2, 0.46);
  mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.7, 8), steel, head, 0.55, 0.62, -0.1);
  const tip = mesh(new THREE.SphereGeometry(0.075, 12, 12), glow, head, 0.55, 1.0, -0.1);
  const eyes = part("eyes", head, 0, 0, 0.74);
  const faces: { open: THREE.Group; arc: THREE.Mesh }[] = [];
  for (const s of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(0.31, 0.34, 0.4, 24), dark, head, s * 0.38, 0, 0.52).rotation.x = Math.PI / 2;
    mesh(new THREE.TorusGeometry(0.31, 0.04, 10, 28), steel, head, s * 0.38, 0, 0.72);
    mesh(new THREE.CircleGeometry(0.27, 24), lensBg, head, s * 0.38, 0, 0.725);
    const eye = part("eye", eyes, s * 0.38, 0, 0.01);
    const open = part("open", eye);
    mesh(new THREE.CircleGeometry(0.19, 24), eyeMat, open);
    mesh(new THREE.CircleGeometry(0.06, 14), new THREE.MeshBasicMaterial({ color: 0xd8fff0 }), open, -0.05, 0.06, 0.01);
    const arc = mesh(new THREE.TorusGeometry(0.15, 0.045, 10, 32, Math.PI), eyeMat, eye, 0, -0.04, 0.01);
    faces.push({ open, arc });
  }

  // Arms with claws. Each group pivots at the shoulder, and rotation.z lifts the arm outwards.
  const arms: THREE.Group[] = [];
  let pointer!: THREE.Mesh;
  for (const s of [-1, 1]) {
    const a = part(s < 0 ? "armLeft" : "armRight", model, s * 1.0, 1.65, 0.05);
    mesh(new THREE.SphereGeometry(0.2, 16, 16), steel, a);
    mesh(new RoundedBoxGeometry(0.26, 0.62, 0.26, 3, 0.07), hull, a, 0, -0.4, 0);
    mesh(new THREE.SphereGeometry(0.15, 14, 14), steel, a, 0, -0.74, 0);
    mesh(new RoundedBoxGeometry(0.22, 0.5, 0.22, 3, 0.06), hull2, a, 0, -1.02, 0);
    for (const k of [-1, 1]) mesh(new THREE.BoxGeometry(0.08, 0.34, 0.1), steel, a, k * 0.07, -1.43, 0).rotation.z = k * -0.12;
    if (s > 0) pointer = mesh(new THREE.CapsuleGeometry(0.035, 0.42, 6, 10), glow, a, 0, -1.75, 0);
    arms.push(a);
  }

  const props = buildProps(robot, CYAN, BLUE);

  const apply = (p: Pose, t: number, blink: number) => {
    robot.position.set(p.sway, p.lift, 0);
    robot.rotation.y = 0.12 + p.turn;
    head.rotation.set(p.pitch, p.yaw, p.roll);
    arms[0].rotation.set(p.lx, 0, p.lz * 0.75);
    arms[1].rotation.set(p.rx, 0, p.rz * 0.75);
    pointer.scale.setScalar(Math.max(0.001, p.point));
    tip.scale.setScalar(1 + 0.25 * Math.sin(t * 5));
    eyes.position.set(p.gazeX * 0.9, p.gazeY * 0.9, 0.74);
    faces.forEach(({ open, arc }, i) => {
      const height = i === 0 ? p.openL : p.openR;
      open.scale.set(1 - p.smile, Math.max(0.06, height * (1 - blink)) * (1 - p.smile), 1);
      open.visible = p.smile < 0.98;
      arc.scale.setScalar(Math.max(0.001, p.smile));
      arc.visible = p.smile > 0.02;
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
  const rim = new THREE.DirectionalLight(CYAN, 1.2); rim.position.set(-4, 1, -2); scene.add(rim);
  const { robot, apply } = buildRobot();
  scene.add(robot);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.5, 6.6);
  camera.lookAt(0, 0.0, 0);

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
