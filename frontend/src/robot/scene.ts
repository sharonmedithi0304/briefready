import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { ACCENT, TRIM, buildCharacter } from "./model";
import { buildProps } from "./props";
import { mixPoses, STATES, type Pose, type RobotState } from "./states";

/** Returns the companion and the function that applies a pose to it. */
function buildRobot() {
  const { robot, head, eyes, faces, arms, finger, tip, hover, smile, talk } = buildCharacter();
  const props = buildProps(robot, ACCENT, TRIM);

  const apply = (p: Pose, t: number, blink: number, talking: boolean, doze: number) => {
    const frown = p.brows > 0.5;
    talk.visible = talking;
    talk.scale.set(1, 0.45 + 0.55 * Math.abs(Math.sin(t * 9) * Math.sin(t * 5.3)), 1);
    smile.visible = !talking;
    smile.rotation.z = frown ? Math.PI * 0.1 : Math.PI * 1.1;
    smile.position.y = frown ? -0.37 : -0.25;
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
      open.scale.set(1 - p.smile, Math.max(0.06, height * (1 - blink) * (1 - doze * 0.92)) * (1 - p.smile), 1);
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
 * Animates the robot in the canvas. It draws at 30 frames a second when parked, 60 on tour and 12 while
 * napping, and only one WebGL context is ever created for it. The loop pauses in hidden tabs and while the robot is not displayed.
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
  // How the companion is being shown: head-and-shoulders when parked, whole robot on tour.
  const view = { portrait: true, talking: false, asleep: false };
  let zoom = 1, doze = 0;                 // eased 0..1 versions of portrait and asleep
  const eye = { x: 0, y: 0, tx: 0, ty: 0 }; // where the pointer is, and where the eyes are now
  const frameCamera = () => {
    camera.position.set(0, 0.45 + 0.17 * zoom, 6.5 - 1.75 * zoom);
    camera.lookAt(0, 0.08 + 0.48 * zoom, 0);
  };

  const draw = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const sinceBlink = t - nextBlink;
    const blink = !still && sinceBlink > 0 ? Math.sin(Math.min(1, sinceBlink / 0.16) * Math.PI) : 0;
    if (sinceBlink > 0.16) nextBlink = t + 2 + Math.random() * 3;
    const time = still ? 0.6 : t;
    const pose = mixPoses(weights, time);
    pose.gazeX += eye.x * 0.09; pose.gazeY += eye.y * 0.05; pose.yaw += eye.x * 0.3; pose.pitch -= eye.y * 0.16 - doze * 0.22;
    frameCamera();
    apply(pose, time, blink, view.talking && !still, doze);
    renderer.render(scene, camera);
  };
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const fps = doze > 0.9 ? 12 : view.portrait ? 30 : 60;
    if (last && now - last < 1000 / fps - 4) return;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0; // a long pause must not cause a jump
    last = now;
    t += dt;
    const step = 1 - Math.exp(-dt * 7);
    zoom += ((view.portrait ? 1 : 0) - zoom) * step;
    doze += ((view.asleep ? 1 : 0) - doze) * step;
    eye.x += (eye.tx - eye.x) * step; eye.y += (eye.ty - eye.y) * step;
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

  const setView = (next: Partial<typeof view>) => {
    Object.assign(view, next);
    if (still) { zoom = view.portrait ? 1 : 0; draw(); }
  };
  /** Pointer direction from the robot, each axis in -1..1. */
  const look = (x: number, y: number) => { if (!still) { eye.tx = x; eye.ty = y; } };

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

  return { setState, setView, look, dispose };
}
