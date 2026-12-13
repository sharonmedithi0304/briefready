import { Canvas, useFrame } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Block } from "./Stage";

const COLORS = { confirmed: "#43e6a0", unclear: "#ffc24b", missing: "#ff6b8a" };
const SHAKE = { High: 1, Medium: 0.45, Low: 0 };
const PER_ROW = 3, W = 1.5, H = 0.72;

function useLabel(text: string) {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 224;
    const c = canvas.getContext("2d")!;
    c.font = "600 64px Inter, system-ui, sans-serif";
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff";
    c.shadowColor = "#000"; c.shadowBlur = 12;
    const words = text.split(" ");
    const lines = c.measureText(text).width > 470 && words.length > 1
      ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")]
      : [text];
    lines.forEach((line, i) => c.fillText(line, 256, 112 + (i - (lines.length - 1) / 2) * 76, 490));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [text]);
}

function Cube({ block, index, total, active, still, pick, hover }: {
  block: Block; index: number; total: number; active: boolean; still: boolean;
  pick?: (id: string) => void; hover: (label: string) => void;
}) {
  const ref = useRef<THREE.Group>(null);
  const geometry = useMemo(() => new THREE.BoxGeometry(W - 0.14, H - 0.12, 1.15), []);
  const edges = useMemo(() => new THREE.EdgesGeometry(geometry), [geometry]);
  const beam = useMemo(() => new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.3, 0, 0), new THREE.Vector3(-0.3, 1.6, 0), new THREE.Vector3(0.3, 0, 0), new THREE.Vector3(0.3, 2.2, 0)]), []);
  const name = useLabel(block.title);
  // Settled blocks sink to the foundation; open ones stack above them.
  const row = Math.floor(index / PER_ROW);
  const inRow = Math.min(PER_ROW, total - row * PER_ROW);
  const x = (index % PER_ROW - (inRow - 1) / 2) * W;
  const y = row * H - (Math.ceil(total / PER_ROW) - 1) * H / 2;

  useFrame(({ clock }, delta) => {
    const g = ref.current;
    if (!g) return;
    const t = clock.elapsedTime * 2.2 + index * 1.7;
    const shake = still || block.status === "confirmed" ? 0 : SHAKE[block.risk];
    const ease = still ? 1 : Math.min(1, delta * 5);
    g.position.x += (x + Math.sin(t) * 0.07 * shake - g.position.x) * ease;
    g.position.y += (y + (active ? 0.08 : 0) - g.position.y) * ease;
    g.position.z += ((active ? 0.5 : 0) - g.position.z) * ease;
    g.rotation.z = Math.sin(t * 1.3) * 0.055 * shake;
  });

  const color = COLORS[block.status];
  return (
    <group ref={ref} position={[x, y + (still ? 0 : 3 + index * 0.4), 0]}>
      <mesh geometry={geometry}
        onClick={(e) => { e.stopPropagation(); pick?.(block.id); }}
        onPointerOver={(e) => { e.stopPropagation(); hover(`${block.title}: ${block.status}`); dispatchEvent(new CustomEvent("br-explain", { detail: { id: block.id, hover: true } })); }}
        onPointerOut={() => { hover(""); dispatchEvent(new CustomEvent("br-explain", { detail: { id: "", hover: true } })); }}>
        <meshStandardMaterial color={color} roughness={0.35} metalness={0.15}
          transparent opacity={block.status === "confirmed" ? 1 : block.status === "unclear" ? 0.45 : 0.06}
          emissive={color} emissiveIntensity={active ? 0.55 : 0.12} depthWrite={block.status === "confirmed"} />
      </mesh>
      <mesh position={[0, 0, 0.59]} raycast={() => null}>
        <planeGeometry args={[W - 0.2, (W - 0.2) * 224 / 512]} />
        <meshBasicMaterial map={name} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      <lineSegments geometry={edges}>
        <lineBasicMaterial color={active ? "#ffffff" : color} />
      </lineSegments>
      <lineSegments geometry={edges} scale={1.07} raycast={() => null}>
        <lineBasicMaterial color={color} transparent opacity={block.status === "missing" ? 0.55 : 0.28} blending={THREE.AdditiveBlending} depthWrite={false} />
      </lineSegments>
      {block.status !== "confirmed" && (
        <lineSegments geometry={beam} position={[0, H / 2, 0]} raycast={() => null}>
          <lineBasicMaterial color={color} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} />
        </lineSegments>
      )}
    </group>
  );
}

/** Drifting holographic dust: static when motion is reduced. */
function Dust({ still }: { still: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const a = new Float32Array(180 * 3);
    for (let i = 0; i < a.length; i += 3) { a[i] = (Math.random() - 0.5) * 7; a[i + 1] = (Math.random() - 0.5) * 5; a[i + 2] = (Math.random() - 0.5) * 4; }
    return a;
  }, []);
  useFrame((_, delta) => {
    const p = ref.current;
    if (!p || still) return;
    const arr = p.geometry.attributes.position.array as Float32Array;
    for (let i = 1; i < arr.length; i += 3) { arr[i] += delta * 0.12; if (arr[i] > 2.5) arr[i] = -2.5; }
    p.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref} raycast={() => null}>
      <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
      <pointsMaterial color="#9ab0ff" size={0.035} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  );
}

function Rig({ children, still }: { children: React.ReactNode; still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ pointer, viewport }) => {
    const g = ref.current;
    if (!g) return;
    g.rotation.y += ((still ? -0.45 : -0.45 + pointer.x * 0.35) - g.rotation.y) * 0.06;
    g.rotation.x += ((still ? 0.08 : 0.08 - pointer.y * 0.15) - g.rotation.x) * 0.06;
    g.scale.setScalar(Math.min(1, viewport.width / 5.6, viewport.height / 4.4));
  });
  return <group ref={ref}>{children}</group>;
}

export default function Structure({ blocks, active, pick, still }: {
  blocks: Block[]; active?: string; pick?: (id: string) => void; still: boolean;
}) {
  const [label, setLabel] = useState("");
  const order = { confirmed: 0, unclear: 1, missing: 2 };
  const sorted = [...blocks].sort((a, b) => order[a.status] - order[b.status]);
  return (
    <>
      <Canvas camera={{ position: [0, 0.6, 6.5], fov: 42 }} dpr={[1, 2]}>
        <ambientLight intensity={0.8} />
        <directionalLight position={[3, 6, 5]} intensity={2} />
        <pointLight position={[-5, -2, 3]} intensity={30} color="#7c8cff" />
        <pointLight position={[4, 3, -2]} intensity={18} color="#b06cff" />
        <Rig still={still}>
          {sorted.map((b, i) => <Cube key={b.id} block={b} index={i} total={sorted.length}
            active={active === b.id} still={still} pick={pick} hover={setLabel} />)}
          <Dust still={still} />
          <gridHelper args={[7, 14, "#7a5cf0", "#2a2f7a"]} position={[0, -Math.ceil(blocks.length / PER_ROW) * H / 2 - 0.1, 0]} />
        </Rig>
      </Canvas>
      <span className="stage-label">{label}</span>
    </>
  );
}
