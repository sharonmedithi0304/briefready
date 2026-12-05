import { Component, lazy, Suspense } from "react";
import type { Risk, Status } from "./model";

export interface Block { id: string; title: string; status: Status; risk: Risk }
const Structure = lazy(() => import("./Structure"));

function canRender3D() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}
const webgl = canRender3D();

function Flat({ blocks, pick }: { blocks: Block[]; pick?: (id: string) => void }) {
  return <div className="flat">{blocks.map((b) =>
    <button key={b.id} className={b.status} onClick={() => pick?.(b.id)}>{b.title}</button>)}</div>;
}

class Guard extends Component<{ fallback: React.ReactNode; children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function Stage(props: { blocks: Block[]; active?: string; pick?: (id: string) => void }) {
  const fallback = <Flat {...props} />;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return (
    <div className="stage" role="img" aria-label={props.blocks.map((b) => `${b.title} ${b.status}`).join(", ")}>
      {webgl ? <Guard fallback={fallback}><Suspense fallback={fallback}><Structure {...props} still={still} /></Suspense></Guard> : fallback}
    </div>
  );
}
