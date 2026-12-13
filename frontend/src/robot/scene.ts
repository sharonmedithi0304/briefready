import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ACCENT, TRIM, buildCharacter } from "./model";
import { buildProps } from "./props";
import { mixPoses, STATES, type Pose, type RobotState } from "./states";

/** Returns the companion and the function that applies a pose to it. */
function buildRobot() {
  const { robot, head, eyes, faces, arms, finger, tip, hover } = buildCharacter();
  const props = buildProps(robot, ACCENT, TRIM);

  const apply = (p: Pose, t: number, blink: number) => {
    robot.position.set(p.sway, p.lift, 0);
    robot.rotation.y = -0.22 + p.turn;
    head.rotation.set(p.pitch, p.yaw, p.roll);
    hover.scale.setScalar(1 - p.lift * 0.6); // the ring shrinks as the robot rises
    hover.position.y = -1.34 - p.lift * 0.4;
    arms[0].rotation.set(p.lx, 0, p.lz);
    arms[1].rotation.set(p.rx, 0, p.rz);
    finger.scale.setScalar(Math.max(0.001, p.point));
    tip.scale.setScalar(1 + 0.2 * Math.sin(t * 5));
    eyes.position.set(p.gazeX, p.gazeY, 0.72);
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
  const rim = new THREE.DirectionalLight(ACCENT, 1.4); rim.position.set(-4, 1, -2); scene.add(rim);
  const { robot, apply } = buildRobot();
  scene.add(robot);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.45, 6.5);
  camera.lookAt(0, 0.08, 0);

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
