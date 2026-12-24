/** The little maths the video shop needs: column-major 4x4 matrices, as WebGL reads them, and quaternions for turning a tape in the hand. */

export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
export type Mat4 = Float32Array;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: readonly number[], b: readonly number[], t: number): Vec3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Starts and ends at rest. */
export const ease = (t: number) => {
  const x = clamp(t, 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
};
/** Quick off the mark, soft landing. */
export const easeOut = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
/** Lands a touch past the mark and settles. */
export const easeBack = (t: number) => {
  const x = clamp(t, 0, 1) - 1;
  return 1 + 2.1 * x * x * x + 1.1 * x * x;
};
/** Moves `a` towards `b`, the same speed at any frame rate. */
export const damp = (a: number, b: number, rate: number, dt: number) => lerp(a, b, 1 - Math.exp(-rate * dt));
/** The short way round from one angle to another. */
export const turn = (from: number, to: number) => {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};

export function perspective(fovY: number, aspect: number, near: number, far: number, shiftX = 0, shiftY = 0): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  // a slide of the whole picture, so the shop can sit beside an open panel
  m[8] = shiftX;
  m[9] = shiftY;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

export function mul(a: Mat4, b: Mat4): Mat4 {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}

/** The view from `eye`, turned `yaw` to the left and `pitch` up; yaw 0 looks along -z. */
export function viewFrom(eye: readonly number[], yaw: number, pitch: number): Mat4 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // the camera's own right, up and back
  const r: Vec3 = [cy, 0, -sy];
  const u: Vec3 = [sy * sp, cp, cy * sp];
  const b: Vec3 = [sy * cp, -sp, cy * cp];
  const m = new Float32Array(16);
  m[0] = r[0];
  m[4] = r[1];
  m[8] = r[2];
  m[1] = u[0];
  m[5] = u[1];
  m[9] = u[2];
  m[2] = b[0];
  m[6] = b[1];
  m[10] = b[2];
  m[12] = -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]);
  m[13] = -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]);
  m[14] = -(b[0] * eye[0] + b[1] * eye[1] + b[2] * eye[2]);
  m[15] = 1;
  return m;
}

/** The view that sees one side of a cube picture, for the shop's reflections. */
export function cubeView(eye: readonly number[], side: number): Mat4 {
  const f: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const up: Vec3[] = [[0, -1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, -1, 0]];
  const b = f[side].map((v) => -v) as Vec3;
  const r = cross(up[side], b);
  const u = cross(b, r);
  const m = new Float32Array(16);
  m[0] = r[0];
  m[4] = r[1];
  m[8] = r[2];
  m[1] = u[0];
  m[5] = u[1];
  m[9] = u[2];
  m[2] = b[0];
  m[6] = b[1];
  m[10] = b[2];
  m[12] = -dot(r, eye);
  m[13] = -dot(u, eye);
  m[14] = -dot(b, eye);
  m[15] = 1;
  return m;
}

export const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: readonly number[], b: readonly number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a: readonly number[]) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: readonly number[]): Vec3 => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

export const qAxis = (x: number, y: number, z: number, angle: number): Quat => {
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
};
export const qMul = (a: Quat, b: Quat): Quat => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
export const qConj = (q: Quat): Quat => [-q[0], -q[1], -q[2], q[3]];
export function qSlerp(a: Quat, b: Quat, t: number): Quat {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  let e = b;
  if (d < 0) {
    d = -d;
    e = [-b[0], -b[1], -b[2], -b[3]];
  }
  if (d > 0.9995) {
    const q: Quat = [lerp(a[0], e[0], t), lerp(a[1], e[1], t), lerp(a[2], e[2], t), lerp(a[3], e[3], t)];
    const l = Math.hypot(...q);
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  }
  const th = Math.acos(d);
  const s = Math.sin(th);
  const p = Math.sin((1 - t) * th) / s;
  const q = Math.sin(t * th) / s;
  return [a[0] * p + e[0] * q, a[1] * p + e[1] * q, a[2] * p + e[2] * q, a[3] * p + e[3] * q];
}
export function qRotate(q: Quat, v: readonly number[]): Vec3 {
  const [x, y, z, w] = q;
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}

/** Move, turn and scale, as one matrix. */
export function place(p: readonly number[], q: Quat, s = 1): Mat4 {
  const [x, y, z, w] = q;
  const m = new Float32Array(16);
  m[0] = (1 - 2 * (y * y + z * z)) * s;
  m[1] = 2 * (x * y + z * w) * s;
  m[2] = 2 * (x * z - y * w) * s;
  m[4] = 2 * (x * y - z * w) * s;
  m[5] = (1 - 2 * (x * x + z * z)) * s;
  m[6] = 2 * (y * z + x * w) * s;
  m[8] = 2 * (x * z + y * w) * s;
  m[9] = 2 * (y * z - x * w) * s;
  m[10] = (1 - 2 * (x * x + y * y)) * s;
  m[12] = p[0];
  m[13] = p[1];
  m[14] = p[2];
  m[15] = 1;
  return m;
}

/** Where a ray enters a box, or null. */
export function rayBox(o: readonly number[], d: readonly number[], a: readonly number[], b: readonly number[]): number | null {
  let near = -Infinity;
  let far = Infinity;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (o[i] < a[i] || o[i] > b[i]) return null;
      continue;
    }
    const t0 = (a[i] - o[i]) / d[i];
    const t1 = (b[i] - o[i]) / d[i];
    near = Math.max(near, Math.min(t0, t1));
    far = Math.min(far, Math.max(t0, t1));
  }
  return far < Math.max(near, 0) ? null : Math.max(near, 0);
}
