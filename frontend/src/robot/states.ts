/** Every animation is a pose: plain numbers for one shared model, as a function of time. */
export const STATES = ["idle", "greeting", "thinking", "reading", "processing", "explaining", "confused", "happy", "celebrating", "error"] as const;
export type RobotState = (typeof STATES)[number];

export interface Pose {
  lift: number; sway: number; turn: number;            // whole robot
  pitch: number; yaw: number; roll: number;            // head (pitch > 0 looks down)
  lx: number; lz: number; rx: number; rz: number;      // arms: x swings forward (< 0), z raises outwards
  gazeX: number; gazeY: number;
  openL: number; openR: number; smile: number;         // eyes: height, and 0..1 cross-fade to happy arcs
  brows: number; tiltL: number; tiltR: number;         // eyebrow visibility and angle
  point: number; doc: number; data: number; dots: number; question: number; alert: number; confetti: number;
}

const { sin, abs, max, PI } = Math;

const rest = (t: number): Pose => ({
  lift: sin(t * 1.7) * 0.06, sway: sin(t * 0.85) * 0.025, turn: sin(t * 0.5) * 0.08,
  pitch: sin(t * 0.9) * 0.025, yaw: sin(t * 0.6) * 0.06, roll: sin(t * 0.7) * 0.02,
  lx: 0, lz: -0.5 - sin(t * 1.7) * 0.06, rx: 0, rz: 0.5 + sin(t * 1.7) * 0.06,
  gazeX: 0, gazeY: 0, openL: 1, openR: 1, smile: 0, brows: 0, tiltL: 0, tiltR: 0,
  point: 0, doc: 0, data: 0, dots: 0, question: 0, alert: 0, confetti: 0,
});

const CHANGES: Record<RobotState, (t: number) => Partial<Pose>> = {
  idle: () => ({}),
  greeting: (t) => ({ rz: 2.45 + sin(t * 9) * 0.35, rx: -0.2, roll: 0.1, smile: 1 }),
  thinking: (t) => ({ roll: 0.2, yaw: 0.16, pitch: -0.12, rx: -2.2, rz: -0.5 + sin(t * 3) * 0.04,
    gazeX: 0.07 + sin(t * 1.3) * 0.035, gazeY: 0.09, openL: 0.75, openR: 0.75, dots: 1 }),
  reading: (t) => ({ pitch: 0.3, yaw: 0, roll: 0, turn: 0, lx: -1.35, lz: -0.05, rx: -1.35, rz: 0.05,
    gazeX: (((t * 0.55) % 1) - 0.5) * 0.14, gazeY: -0.09, openL: 0.7, openR: 0.7, doc: 1 }),
  processing: (t) => ({ yaw: sin(t * 1.4) * 0.4, pitch: -0.08, gazeX: sin(t * 2.8) * 0.1, gazeY: 0.02 + sin(t * 1.9) * 0.04,
    openL: 0.8, openR: 0.8, lz: -0.85, rz: 0.85, lx: -0.5, rx: -0.5, data: 1 }),
  explaining: (t) => ({ rz: 1.75 + sin(t * 2.6) * 0.18, rx: -0.45, lz: -0.9 - sin(t * 2.6 + 1.5) * 0.15, lx: -0.7,
    yaw: 0.14 + sin(t * 1.3) * 0.08, pitch: sin(t * 5.2) * 0.04, gazeX: 0.05, point: 1 }),
  confused: (t) => ({ roll: -0.25 + sin(t * 1.5) * 0.03, yaw: -0.1, lz: -1.15, rz: 1.15, lx: -0.35, rx: -0.35,
    openL: 1.25, openR: 0.65, gazeY: 0.03, brows: 1, tiltL: 0.3, tiltR: 0.05, question: 1 }),
  happy: (t) => ({ lift: abs(sin(t * 4)) * 0.09, roll: sin(t * 4) * 0.06, lz: -1.0, rz: 1.0, smile: 1 }),
  celebrating: (t) => ({ lift: max(0, sin(t * 6)) * 0.22, turn: sin(t * 3) * 0.3, lz: -2.55 - sin(t * 12) * 0.2,
    rz: 2.55 + sin(t * 12) * 0.2, pitch: -0.1, smile: 1, confetti: 1 }),
  error: (t) => ({ lift: -0.05 + sin(t * 1.4) * 0.03, pitch: 0.17, roll: 0.06 + sin(t * PI) * 0.025, yaw: 0, lx: -1.1, rx: -1.1,
    lz: 0.12, rz: -0.12, openL: 0.7, openR: 0.7, gazeY: -0.03, brows: 1, tiltL: 0.42, tiltR: -0.42, alert: 1 }),
};

export const poseOf = (state: RobotState, t: number): Pose => ({ ...rest(t), ...CHANGES[state](t) });

/** Weighted mix of poses. The weights sum to 1, which is what makes every transition smooth. */
export function mixPoses(weights: Record<RobotState, number>, t: number): Pose {
  let mix: Pose | undefined;
  let total = 0;
  for (const state of STATES) {
    const w = weights[state];
    if (w < 0.001) continue;
    total += w;
    const pose = poseOf(state, t);
    if (!mix) { mix = pose; (Object.keys(mix) as (keyof Pose)[]).forEach((k) => { mix![k] *= w; }); }
    else (Object.keys(mix) as (keyof Pose)[]).forEach((k) => { mix![k] += pose[k] * w; });
  }
  const out = mix ?? poseOf("idle", t);
  if (mix) (Object.keys(out) as (keyof Pose)[]).forEach((k) => { out[k] /= total; });
  return out;
}
