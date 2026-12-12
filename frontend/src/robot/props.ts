import * as THREE from "three";

/** Small objects that appear only in some states. They belong to the same character and share its accents. */
export function buildProps(robot: THREE.Group, cyanHex: number, blueHex: number) {
  const flat = (color: number, opacity = 1) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: opacity < 1, opacity, side: THREE.DoubleSide });
  const cyan = flat(cyanHex), blue = flat(blueHex), white = flat(0xf3f4fb), amber = flat(0xffc24b), glass = flat(cyanHex, 0.28);
  const group = (x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); robot.add(g); return g; };
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); parent.add(m); return m;
  };

  // Virtual document for reading
  const doc = group(0, -0.62, 0.9); doc.rotation.x = -0.35;
  mesh(new THREE.PlaneGeometry(1.08, 0.72), flat(0x0b1a3a, 0.92), doc);
  mesh(new THREE.PlaneGeometry(1.14, 0.78), glass, doc, 0, 0, -0.01);
  const lines = [0.8, 0.66, 0.74, 0.5].map((w, i) => mesh(new THREE.PlaneGeometry(w, 0.055), cyan, doc, (w - 0.82) / 2, 0.21 - i * 0.14, 0.01));

  // Floating information with a scan line for processing
  const data = group();
  const cards = ([[-1.14, 0.95], [1.14, 0.55], [-1.12, -0.35]] as const).map(([x, y]) => {
    const card = new THREE.Group(); card.position.set(x, y, 0.35); data.add(card);
    mesh(new THREE.PlaneGeometry(0.46, 0.34), glass, card);
    for (const [i, w] of [0.3, 0.2, 0.26].entries()) mesh(new THREE.PlaneGeometry(w, 0.035), white, card, (w - 0.32) / 2, 0.08 - i * 0.08, 0.01);
    const scan = mesh(new THREE.PlaneGeometry(0.46, 0.025), cyan, card, 0, 0, 0.02);
    return { card, scan, y };
  });

  const dots = group();
  const bubbles = [0.055, 0.075, 0.1].map((r, i) => mesh(new THREE.SphereGeometry(r, 16, 12), cyan, dots, 0.72 + i * 0.22, 1.1 + i * 0.16, 0.3));

  const question = group(1.14, 1.14, 0.3);
  mesh(new THREE.TorusGeometry(0.15, 0.045, 10, 32, Math.PI * 1.45), cyan, question, 0, 0.08, 0).rotation.z = -Math.PI * 0.45;
  mesh(new THREE.CapsuleGeometry(0.045, 0.07, 6, 12), cyan, question, 0, -0.12, 0);
  mesh(new THREE.SphereGeometry(0.055, 14, 10), cyan, question, 0, -0.29, 0);

  const alert = group(1.14, 1.08, 0.3);
  mesh(new THREE.CircleGeometry(0.25, 32), amber, alert);
  const ink = flat(0x101218);
  mesh(new THREE.CapsuleGeometry(0.035, 0.13, 6, 12), ink, alert, 0, 0.04, 0.03);
  mesh(new THREE.SphereGeometry(0.042, 12, 10), ink, alert, 0, -0.13, 0.03);

  const confetti = group();
  const colours = [cyan, blue, white, amber];
  const bits = Array.from({ length: 26 }, (_, i) =>
    mesh(new THREE.PlaneGeometry(0.075, 0.12), colours[i % 4], confetti));

  const show = (g: THREE.Group, amount: number) => { g.visible = amount > 0.02; g.scale.setScalar(Math.max(0.001, amount)); };
  // Scaled about the robot's centre these would fly in from the middle, so they only scale in place.
  const showAt = (g: THREE.Group, parts: THREE.Object3D[], amount: number) => { g.visible = amount > 0.02; parts.forEach((p) => p.scale.setScalar(Math.max(0.001, amount))); };

  return (amount: { doc: number; data: number; dots: number; question: number; alert: number; confetti: number }, t: number) => {
    show(doc, amount.doc);
    lines.forEach((l, i) => { l.visible = (t * 2.2) % 5 > i * 0.8; });
    showAt(data, cards.map((c) => c.card), amount.data);
    cards.forEach((c, i) => { c.card.position.y = c.y + Math.sin(t * 2 + i * 2) * 0.07; c.scan.position.y = Math.sin(t * 4 + i) * 0.15; });
    showAt(dots, bubbles, amount.dots);
    if (dots.visible) bubbles.forEach((b, i) => b.scale.multiplyScalar(0.75 + 0.35 * Math.max(0, Math.sin(t * 4 - i))));
    show(question, amount.question); question.rotation.z = Math.sin(t * 2.5) * 0.14;
    show(alert, amount.alert);
    showAt(confetti, bits, amount.confetti);
    bits.forEach((b, i) => {
      const fall = (t * 0.55 + i * 0.137) % 1;
      b.position.set(Math.sin(i * 12.9) * 1.3, 1.6 - fall * 2.9, 0.4 + Math.cos(i * 7.3) * 0.4);
      b.rotation.set(t * 4 + i, t * 3 + i * 2, i);
    });
  };
}
