import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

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

/** Builds the companion. Head, eyes and arms are named so later phases can move them. */
export function buildRobot() {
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
  for (const s of [-1, 1]) {
    const eye = mesh(new THREE.CapsuleGeometry(0.15, 0.12, 8, 24), cyan, eyes, s * 0.31, 0, 0);
    eye.scale.z = 0.12;
    mesh(new THREE.CircleGeometry(0.052, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), eyes, s * 0.31 - 0.045, 0.09, 0.025);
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

  // Small arms with mitten hands
  for (const s of [-1, 1]) {
    const arm = part(s < 0 ? "armLeft" : "armRight", robot, s * 0.66, -0.36, 0.05);
    arm.rotation.z = s * 0.5;
    mesh(new THREE.SphereGeometry(0.13, 24, 16), blue, arm);
    mesh(new THREE.CapsuleGeometry(0.11, 0.24, 8, 20), pearl, arm, 0, -0.24, 0);
    mesh(new THREE.SphereGeometry(0.155, 24, 16), pearl, arm, 0, -0.52, 0);
    mesh(new THREE.SphereGeometry(0.065, 16, 12), pearl, arm, -s * 0.13, -0.47, 0.06);
  }

  // Hover ring instead of legs
  const hover = mesh(new THREE.TorusGeometry(0.36, 0.045, 12, 48), cyan, robot, 0, -1.34, 0);
  hover.rotation.x = Math.PI / 2;

  return robot;
}

/** Draws a still robot into the canvas. Renders only on size changes, so it costs nothing while idle. */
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
  const robot = buildRobot();
  robot.rotation.y = -0.28;
  scene.add(robot);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
  camera.position.set(0, 0.4, 6.2);
  camera.lookAt(0, 0.04, 0);

  const draw = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
  };
  const resize = new ResizeObserver(draw);
  resize.observe(canvas);
  canvas.addEventListener("webglcontextrestored", draw);
  draw();

  return () => {
    resize.disconnect();
    canvas.removeEventListener("webglcontextrestored", draw);
    scene.traverse((o) => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      (m.material as THREE.Material | undefined)?.dispose();
    });
    env.dispose(); pmrem.dispose(); renderer.dispose();
  };
}
