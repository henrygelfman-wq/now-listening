// Ball flight. Pure functions so tests can check them directly.
import { DT, PHYS } from '../config';
import { hyp } from '../core/math';

export interface Vec6 { x: number; y: number; z: number; vx: number; vy: number; vz: number }

/** One tick of gravity, drag and ground contact. Returns the bounce speed, or 0. */
export function flyStep(b: Vec6, bounceMul: number, rollMul: number): number {
  const sp = Math.sqrt(b.vx * b.vx + b.vy * b.vy + b.vz * b.vz);
  const k = 1 - PHYS.drag * sp * DT;
  b.vx *= k; b.vz *= k; b.vy = b.vy * k - PHYS.g * DT;
  b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
  let hit = 0;
  if (b.y < PHYS.ballR) {
    b.y = PHYS.ballR;
    if (b.vy < -1.1) {
      hit = -b.vy;
      b.vy = -b.vy * PHYS.bounce * bounceMul;
      b.vx *= PHYS.bounceFriction + 0.1; b.vz *= PHYS.bounceFriction + 0.1;
    } else {
      b.vy = 0;
      const h = hyp(b.vx, b.vz);
      if (h > 0) { const n = Math.max(0, h - PHYS.rollFriction * rollMul * DT); b.vx *= n / h; b.vz *= n / h; }
    }
  }
  return hit;
}

/** Flight time over a flat distance, allowing for drag. */
export const flightTime = (d: number, v: number) => (Math.exp(PHYS.drag * d) - 1) / (PHYS.drag * v);

/** Launch velocity that carries a ball from a to b. `high` picks the lob solution. */
export function launch(ax: number, ay: number, az: number, bx: number, by: number, bz: number, speed: number, high = false): [number, number, number, number] {
  const dx = bx - ax, dz = bz - az, D = Math.max(0.2, hyp(dx, dz)), h = by - ay;
  let v = speed;
  for (let i = 0; i < 14; i++) {
    const ve = v * (1 - PHYS.drag * D * 0.5), v2 = ve * ve;
    const disc = v2 * v2 - PHYS.g * (PHYS.g * D * D + 2 * h * v2);
    if (disc >= 0) {
      const tan = (v2 + (high ? 1 : -1) * Math.sqrt(disc)) / (PHYS.g * D);
      const c = 1 / Math.sqrt(1 + tan * tan);
      return [(dx / D) * v * c, v * c * tan, (dz / D) * v * c, flightTime(D, v * c)];
    }
    v *= 1.08;
  }
  return [(dx / D) * v * 0.7, v * 0.7, (dz / D) * v * 0.7, flightTime(D, v * 0.7)];
}

/** Launch a shot that skips off the turf `short` yards in front of the goal. */
export function launchBounce(ax: number, ay: number, az: number, bx: number, bz: number, short: number, speed: number): [number, number, number, number] {
  const dx = bx - ax, dz = bz - az, D = hyp(dx, dz) || 1, f = Math.max(0.25, 1 - short / D);
  return launch(ax, ay, az, ax + dx * f, PHYS.ballR, az + dz * f, speed);
}
