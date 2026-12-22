/**
 * Celestial sphere maths for the star chart view.
 *
 * World space: unit vectors, x toward RA 0h / Dec 0, z toward the north celestial pole.
 * Camera: a 3x3 rotation whose rows are screen-right, screen-up and forward, so the camera
 * coordinates of a world vector v are [right·v, up·v, forward·v]. The sky is seen from inside,
 * so with north up, east is on the left.
 */

export type Vec3 = [number, number, number]
/** Row-major 3x3 matrix. */
export type Mat3 = [number, number, number, number, number, number, number, number, number]

const RAD = Math.PI / 180

export function toVec (ra: number, dec: number): Vec3 {
  const a = ra * RAD
  const d = dec * RAD
  return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]
}

const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]

export function normalize (a: Vec3): Vec3 {
  const length = Math.hypot(a[0], a[1], a[2]) || 1
  return scale(a, 1 / length)
}

/** Camera looking at `forward` with north up (any up if looking at a pole). */
export function lookAt (forward: Vec3): Mat3 {
  const f = normalize(forward)
  let up = sub([0, 0, 1], scale(f, f[2]))
  if (Math.hypot(up[0], up[1], up[2]) < 1e-6) {
    up = [1, 0, 0]
  }
  const u = normalize(up)
  const r = cross(f, u)
  return [...r, ...u, ...f] as Mat3
}

/** Camera coordinates of a world vector. */
export function toCamera (m: Mat3, v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ]
}

/**
 * Turns the camera so the sky follows a drag: `dx` / `dy` are the angles (radians) the point
 * under the pointer should move right / down on screen.
 */
export function rotate (m: Mat3, dx: number, dy: number): Mat3 {
  const r: Vec3 = [m[0], m[1], m[2]]
  const u: Vec3 = [m[3], m[4], m[5]]
  const f: Vec3 = [m[6], m[7], m[8]]
  // Turn about screen-up by dx, then about screen-right by dy (both in camera space).
  const cx = Math.cos(dx)
  const sx = Math.sin(dx)
  let r1: Vec3 = [r[0] * cx + f[0] * sx, r[1] * cx + f[1] * sx, r[2] * cx + f[2] * sx]
  let f1: Vec3 = [f[0] * cx - r[0] * sx, f[1] * cx - r[1] * sx, f[2] * cx - r[2] * sx]
  const cy = Math.cos(dy)
  const sy = Math.sin(dy)
  let u1: Vec3 = [u[0] * cy - f1[0] * sy, u[1] * cy - f1[1] * sy, u[2] * cy - f1[2] * sy]
  f1 = normalize([f1[0] * cy + u[0] * sy, f1[1] * cy + u[1] * sy, f1[2] * cy + u[2] * sy])
  // Re-orthonormalise against drift.
  u1 = normalize(sub(u1, scale(f1, dot(u1, f1))))
  r1 = cross(f1, u1)
  return [...r1, ...u1, ...f1] as Mat3
}

/** Spherical interpolation between two unit vectors. */
export function slerp (a: Vec3, b: Vec3, t: number): Vec3 {
  const angle = Math.acos(Math.min(1, Math.max(-1, dot(a, b))))
  if (angle < 1e-6) {
    return a
  }
  const s = Math.sin(angle)
  const wa = Math.sin((1 - t) * angle) / s
  const wb = Math.sin(t * angle) / s
  return [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]
}

/** Star colour from its B-V index, as an "r, g, b" string (approximate blackbody tint). */
export function starColor (bv: number): string {
  const t = Math.min(1, Math.max(0, (bv + 0.3) / 2))
  const stops: [number, [number, number, number]][] = [
    [0, [155, 176, 255]],
    [0.2, [202, 215, 255]],
    [0.38, [248, 247, 255]],
    [0.55, [255, 244, 234]],
    [0.75, [255, 210, 161]],
    [1, [255, 170, 110]],
  ]
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i]!
    const [t0, c0] = stops[i - 1]!
    if (t <= t1) {
      const k = (t - t0) / (t1 - t0)
      return c0.map((v, j) => Math.round(v + (c1[j]! - v) * k)).join(', ')
    }
  }
  return stops[stops.length - 1]![1].join(', ')
}

/** Local sidereal time in degrees (J2000 coordinates, precession ignored). */
export function siderealDeg (time: number, lon: number): number {
  const jd = time / 86_400_000 + 2_440_587.5
  const gmst = 280.460_618_37 + 360.985_647_366_29 * (jd - 2_451_545)
  return ((gmst + lon) % 360 + 360) % 360
}

/**
 * Equatorial (RA/Dec) to horizon frame for an observer: rows are the unit vectors of the
 * horizon frame (x north, y east, z zenith) in equatorial coordinates.
 */
export function equatorialToHorizon (time: number, lat: number, lon: number): Mat3 {
  const lst = siderealDeg(time, lon) * RAD
  const phi = lat * RAD
  // Meridian frame: x toward hour angle 0 on the equator, y toward the east point, z the pole.
  const mx: Vec3 = [Math.cos(lst), Math.sin(lst), 0]
  const my: Vec3 = [-Math.sin(lst), Math.cos(lst), 0]
  const mz: Vec3 = [0, 0, 1]
  const comb = (a: number, u: Vec3, b: number, w: Vec3): Vec3 => [a * u[0] + b * w[0], a * u[1] + b * w[1], a * u[2] + b * w[2]]
  const north = comb(-Math.sin(phi), mx, Math.cos(phi), mz)
  const zenith = comb(Math.cos(phi), mx, Math.sin(phi), mz)
  return [...north, ...my, ...zenith] as Mat3
}

/**
 * Camera in the horizon frame looking at azimuth `az` (from north through east) and
 * altitude `alt` (radians). `alt` may run past ±90°, which turns the view over the zenith.
 */
export function horizonView (az: number, alt: number): Mat3 {
  const f: Vec3 = [Math.cos(alt) * Math.cos(az), Math.cos(alt) * Math.sin(az), Math.sin(alt)]
  const u: Vec3 = [-Math.sin(alt) * Math.cos(az), -Math.sin(alt) * Math.sin(az), Math.cos(alt)]
  // The horizon frame is left-handed seen from inside, so right = up × forward (west when facing south).
  const r = cross(u, f)
  return [...r, ...u, ...f] as Mat3
}

export function multiply (a: Mat3, b: Mat3): Mat3 {
  const out = Array.from({ length: 9 }, () => 0) as Mat3
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[i * 3 + j] = a[i * 3]! * b[j]! + a[i * 3 + 1]! * b[3 + j]! + a[i * 3 + 2]! * b[6 + j]!
    }
  }
  return out
}

export type RiseSet =
  | { kind: 'normal', rise: number, set: number, transit: number }
  | { kind: 'circumpolar', transit: number }
  | { kind: 'never' }

/**
 * Next rising, setting and upper transit (ms since epoch) after `time` for a fixed object,
 * using the geometric horizon (no refraction): good to a few minutes.
 */
export function riseSet (ra: number, dec: number, lat: number, lon: number, time: number): RiseSet {
  const SIDEREAL_DEG_PER_DAY = 360.985_647
  const hourAngle = ((siderealDeg(time, lon) - ra) % 360 + 540) % 360 - 180
  const until = (targetHourAngle: number) => {
    const delta = ((targetHourAngle - hourAngle) % 360 + 360) % 360
    return time + delta / SIDEREAL_DEG_PER_DAY * 86_400_000
  }
  const transit = until(0)
  const cosH0 = -Math.tan(lat * RAD) * Math.tan(dec * RAD)
  if (cosH0 < -1) {
    return { kind: 'circumpolar', transit }
  }
  if (cosH0 > 1) {
    return { kind: 'never' }
  }
  const h0 = Math.acos(cosH0) / RAD
  return { kind: 'normal', rise: until(-h0), set: until(h0), transit }
}

/** Unit vector back to right ascension / declination in degrees. */
export function toRaDec (v: Vec3): { ra: number, dec: number } {
  return {
    ra: (Math.atan2(v[1], v[0]) / RAD + 360) % 360,
    dec: Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD,
  }
}

/** Turns the camera frame about the view axis: content rotates clockwise on screen by `roll`. */
export function rollView (roll: number): Mat3 {
  const c = Math.cos(roll)
  const s = Math.sin(roll)
  return [c, s, 0, -s, c, 0, 0, 0, 1]
}
