import { useEffect, useRef } from "react";

/** A faint field of slow-drifting dots behind the page. Off for reduced-motion users, paused when the tab is hidden. */
export default function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current; if (!canvas) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let w = 0, h = 0, raf = 0;
    const N = innerWidth < 700 ? 22 : 40;
    const dots = Array.from({ length: N }, () => ({ x: Math.random(), y: Math.random(), r: 0.6 + Math.random() * 1.3, vx: (Math.random() - 0.5) * 0.00008, vy: -0.00005 - Math.random() * 0.00009, a: 0.15 + Math.random() * 0.35 }));
    const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); w = innerWidth; h = innerHeight; canvas.width = w * d; canvas.height = h * d; ctx.setTransform(d, 0, 0, d, 0, 0); };
    const tick = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of dots) {
        p.x += p.vx * 16; p.y += p.vy * 16;
        if (p.y < -0.02) { p.y = 1.02; p.x = Math.random(); } if (p.x < -0.02) p.x = 1.02; if (p.x > 1.02) p.x = -0.02;
        ctx.beginPath(); ctx.arc(p.x * w, p.y * h, p.r, 0, 6.283); ctx.fillStyle = `rgba(255,255,255,${p.a})`; ctx.fill();
      }
      raf = requestAnimationFrame(tick);
    };
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(tick); };
    fit(); addEventListener("resize", fit); document.addEventListener("visibilitychange", vis); raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); removeEventListener("resize", fit); document.removeEventListener("visibilitychange", vis); };
  }, []);
  return <canvas ref={ref} className="particles" aria-hidden="true" />;
}
