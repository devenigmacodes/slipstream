export type Point = [number, number]
export interface Circuit {
  name: string
  seed: number
  points: Point[]
}
export const W = 1100,
  H = 620,
  RADIUS = 34
export const circuits: Circuit[] = [
  {
    name: 'Alpine Ring',
    seed: 26,
    points: [
      [493, 519],
      [720, 519],
      [909, 508],
      [1000, 412],
      [963, 281],
      [1010, 168],
      [954, 93],
      [812, 99],
      [674, 232],
      [551, 237],
      [438, 120],
      [316, 98],
      [148, 163],
      [91, 277],
      [124, 391],
      [220, 412],
      [325, 321],
      [397, 350],
      [419, 463],
    ],
  },
  {
    name: 'Port Meridian',
    seed: 72,
    points: [
      [403, 513],
      [729, 515],
      [964, 477],
      [998, 353],
      [880, 291],
      [742, 350],
      [625, 244],
      [741, 177],
      [900, 189],
      [969, 121],
      [900, 60],
      [600, 70],
      [500, 136],
      [448, 274],
      [345, 319],
      [268, 250],
      [295, 132],
      [206, 93],
      [100, 192],
      [120, 416],
      [252, 494],
    ],
  },
  {
    name: 'Cascade Park',
    seed: 113,
    points: [
      [368, 518],
      [536, 513],
      [710, 422],
      [914, 489],
      [1004, 399],
      [963, 229],
      [831, 101],
      [694, 124],
      [663, 259],
      [580, 309],
      [481, 232],
      [376, 105],
      [206, 109],
      [95, 206],
      [116, 339],
      [232, 480],
    ],
  },
]
export const dist = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])
// Sample a closed Catmull–Rom spline, then resample by arc length. Progress is
// independent of how far apart the designer placed successive anchors.
export function smooth(points: Point[]): Point[] {
  if (points.length < 3) return points.slice()
  const n = points.length,
    curve: Point[] = []
  for (let i = 0; i < n; i++) {
    const a = points[(i + n - 1) % n],
      b = points[i],
      c = points[(i + 1) % n],
      d = points[(i + 2) % n]
    const steps = Math.max(8, Math.ceil(dist(b, c) / 2))
    for (let j = 0; j < steps; j++) {
      const t = j / steps
      const axis = (k: number) =>
        b[k] +
        0.5 *
          t *
          (c[k] -
            a[k] +
            t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))
      curve.push([axis(0), axis(1)])
    }
  }
  return curve
}
export function validate(points: Point[]): string {
  if (points.length < 4) return 'Place at least four points to form a loop.'
  if (
    points.length > 32 ||
    points.some(
      (p) =>
        p.length !== 2 ||
        p.some((x) => !Number.isFinite(x)) ||
        p[0] < 0 ||
        p[1] < 0 ||
        p[0] > W ||
        p[1] > H,
    )
  )
    return 'Use up to 32 points.'
  const curve = smooth(points)
  if (curve.some(([x, y]) => x < 45 || y < 45 || x > W - 45 || y > H - 45))
    return 'Move the outside bends away from the edge.'
  if (points.some((p, i) => dist(p, points[(i + 1) % points.length]) < 65))
    return 'Leave more space between adjacent points.'
  const t = resample(curve, 6)
  if (t.path.length < 90) return 'Make a longer circuit.'
  for (let i = 0; i < t.path.length; i++) {
    for (let j = i + 19; j < t.path.length - 18 + i; j++) {
      if (dist(t.path[i], t.path[j % t.path.length]) < 83)
        return 'Widen tight turns and separate crossing lanes.'
    }
  }
  return ''
}
function resample(curve: Point[], interval: number) {
  const arc = [0]
  for (let i = 0; i < curve.length; i++)
    arc.push(arc[i] + dist(curve[i], curve[(i + 1) % curve.length]))
  const length = arc[curve.length],
    n = Math.ceil(length / interval),
    step = length / n
  const path: Point[] = []
  for (let i = 0, j = 0; i < n; i++) {
    const s = i * step
    while (arc[j + 1] <= s) j++
    const a = curve[j],
      b = curve[(j + 1) % curve.length],
      u = (s - arc[j]) / (arc[j + 1] - arc[j])
    path.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u])
  }
  return { length, path, step }
}
export class Track {
  circuit: Circuit
  path: Point[]
  length: number
  step: number
  angle: number
  private field = new Float32Array(W * H).fill(-RADIUS)
  constructor(circuit: Circuit) {
    this.circuit = circuit
    const { length, path, step } = resample(smooth(circuit.points), 2)
    this.path = path
    this.length = length
    this.step = step
    this.angle = Math.atan2(path[1][1] - path.at(-1)![1], path[1][0] - path.at(-1)![0])
    // A distance field lets every car share the same cheap wall queries.
    const reach = RADIUS + 6
    for (const [x, y] of path) {
      for (let j = Math.ceil(y - reach); j <= y + reach; j++) {
        const dy2 = (j - y) ** 2
        for (let i = Math.ceil(x - reach); i <= x + reach; i++) {
          const idx = j * W + i,
            d2 = (i - x) ** 2 + dy2
          if (d2 < (RADIUS - this.field[idx]) ** 2) this.field[idx] = RADIUS - Math.sqrt(d2)
        }
      }
    }
  }
  clearance(x: number, y: number) {
    if (x < 1 || x >= W - 1 || y < 1 || y >= H - 1) return -RADIUS
    const i = x | 0,
      j = y | 0,
      k = j * W + i,
      fx = x - i,
      fy = y - j,
      f = this.field
    return (
      (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + W] * (1 - fx) + f[k + W + 1] * fx) * fy
    )
  }
  ray(x: number, y: number, dx: number, dy: number, range: number) {
    let s = 0
    while (s < range) {
      const margin = this.clearance(x + s * dx, y + s * dy)
      if (margin <= 0.4) break
      s += Math.max(1, margin)
    }
    return Math.min(s, range)
  }
  // Limit index changes so a hairpin or a reversed finish crossing cannot grant a lap.
  nearest(x: number, y: number, previous: number) {
    let best = previous,
      score = Infinity
    const n = this.path.length
    for (let i = previous - 5; i <= previous + 5; i++) {
      const p = this.path[((i % n) + n) % n],
        d = (x - p[0]) ** 2 + (y - p[1]) ** 2
      if (d < score) {
        best = i
        score = d
      }
    }
    return best
  }
}
