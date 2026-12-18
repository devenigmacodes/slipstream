import { ANGLES, Car, clamp, HIDDEN, RANGE, type Session } from './engine.ts'
import { H, W, type Point, type Track } from './track.ts'
import { line, glow, lime, cyan, PAD, scenery, type Pen } from './scenery.ts'

function fit(canvas: HTMLCanvasElement) {
  const { clientWidth: w, clientHeight: h } = canvas,
    d = Math.min(devicePixelRatio, 2)
  if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
    canvas.width = Math.round(w * d)
    canvas.height = Math.round(h * d)
  }
  const c = canvas.getContext('2d')!
  c.setTransform(d, 0, 0, d, 0, 0)
  c.clearRect(0, 0, w, h)
  return { c, w, h }
}

function vehicle(
  c: Pen,
  car: Car,
  color: string,
  focus: boolean,
  rays: boolean,
  label: string,
  zoom: number,
) {
  c.save()
  c.translate(car.x, car.y)
  c.rotate(car.angle)
  if (focus && rays) {
    for (let i = 0; i < ANGLES.length; i++) {
      const a = ANGLES[i],
        d = car.input[i] * RANGE,
        x = d * Math.cos(a),
        y = d * Math.sin(a)
      line(
        c,
        [
          [0, 0],
          [x, y],
        ],
        color + 'bb',
        1,
      )
      c.fillStyle = color
      c.beginPath()
      c.arc(x, y, 2, 0, 7)
      c.fill()
    }
  }
  if (focus) {
    glow(c, 0, 0, 32, color + '4d')
    const beam = c.createLinearGradient(10, 0, 85, 0)
    beam.addColorStop(0, '#fffacc55')
    beam.addColorStop(1, '#fffacc00')
    c.fillStyle = beam
    c.beginPath()
    c.moveTo(9, -5)
    c.lineTo(81, -21)
    c.lineTo(81, 21)
    c.lineTo(9, 5)
    c.fill()
  }
  c.scale(focus ? 1.23 : 1, focus ? 1.23 : 1)
  c.fillStyle = '#040b12'
  c.fillRect(-11, -6, 22, 12)
  for (const x of [-9, 5]) for (const y of [-7, 4]) c.fillRect(x, y, 6, 3)
  c.fillStyle = color
  c.beginPath()
  c.roundRect(-10, -5.4, 21, 10.8, 2)
  c.fill()
  c.fillStyle = '#162833'
  c.fillRect(-6, -4, 10, 8)
  c.fillStyle = color
  c.fillRect(-4, -3.6, 5, 7.2)
  c.fillStyle = '#131f28'
  c.fillRect(-11, -6, 2, 12)
  c.fillStyle = '#ffffff'
  c.fillRect(9, -4.5, 2, 3)
  c.fillRect(9, 1.5, 2, 3)
  c.fillStyle = '#ff4c43'
  c.fillRect(-10, -4, 2, 3)
  c.fillRect(-10, 1, 2, 3)
  c.restore()
  if (focus) {
    c.save()
    c.translate(car.x, car.y)
    c.scale(1 / zoom, 1 / zoom)
    const y = label === 'AI' ? 35 : label === 'YOU' ? -35 : car.y < 110 ? 36 : -36
    c.font = 'bold 12px barlow'
    c.textAlign = 'center'
    const w = c.measureText(label).width + 16
    c.fillStyle = color
    c.beginPath()
    c.roundRect(-w / 2, y - 10, w, 20, 4)
    c.fill()
    const s = Math.sign(y)
    c.beginPath()
    c.moveTo(-5, y - s * 10)
    c.lineTo(0, y - s * 15)
    c.lineTo(5, y - s * 10)
    c.fill()
    c.fillStyle = '#091012'
    c.fillText(label, 0, y + 4)
    c.restore()
  }
}

export class View {
  canvas: HTMLCanvasElement
  backdrop?: HTMLCanvasElement
  track?: Track
  follow = false
  rays = true
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
  }
  draw(track: Track, cars: Car[], focus: Car, race = false) {
    const { c, w, h } = fit(this.canvas)
    if (w === 0 || h === 0) return
    if (this.track !== track || !this.backdrop) {
      this.track = track
      this.backdrop = scenery(track)
    }
    const zoom = this.follow
      ? Math.max(1.6, Math.min(w / 453, h / 285))
      : Math.min(w / W, (h - Math.min(h * 0.14, 88)) / H)
    c.save()
    c.translate(w * 0.5, h * 0.5)
    c.scale(zoom, zoom)
    c.translate(this.follow ? -focus.x : -W / 2, this.follow ? -focus.y : -H / 2)
    c.drawImage(this.backdrop, -PAD, -PAD, W + 2 * PAD, H + 2 * PAD)
    // Draw trails first so that the car shapes stay legible in the pack.
    for (const car of cars) {
      if (car.done && !race) continue
      const selected = car === focus
      const color = selected ? lime : cyan
      if (car.trail.length > 1) {
        const first = car.trail[0],
          last = car.trail.at(-1)!
        const g = c.createLinearGradient(...first, ...last)
        g.addColorStop(0, color + '00')
        g.addColorStop(1, color + (selected ? 'bb' : '55'))
        c.beginPath()
        for (const p of car.trail) c.lineTo(...p)
        c.strokeStyle = g
        c.lineWidth = selected ? 5 : 3
        c.stroke()
      }
    }
    for (const car of cars) {
      if (car === focus || (car.done && !race)) continue
      c.globalAlpha = race ? 1 : 0.8
      vehicle(c, car, cyan, race, false, 'AI', zoom)
    }
    c.globalAlpha = 1
    vehicle(
      c,
      focus,
      lime,
      true,
      this.rays && !race,
      race ? 'YOU' : '#' + String(focus.id).padStart(2, '0'),
      zoom,
    )
    c.restore()
  }
}
export function networkDiagram(canvas: HTMLCanvasElement, car: Car) {
  const { c, w, h } = fit(canvas)
  const layers = [car.input, car.hidden, [car.steer, car.power]]
  const position = (l: number, i: number): Point => [
    10 + l * (w - 20) * 0.5,
    h / 2 +
      (i - (layers[l].length - 1) / 2) *
        (l === 0 ? (h - 18) / 7 : l === 1 ? (h - 32) / 5 : h * 0.36),
  ]
  for (let k = 0; k < 2; k++) {
    layers[k].forEach((v, i) =>
      layers[k + 1].forEach((_, j) => {
        const weight = car.brain[k === 0 ? j * 9 + i : HIDDEN * 9 + 2 + i * 2 + j]
        c.globalAlpha = clamp(0.11 + 0.58 * Math.abs(weight * v), 0.1, 0.82)
        line(c, [position(k, i), position(k + 1, j)], weight < 0 ? cyan : lime, 1)
      }),
    )
  }
  c.globalAlpha = 1
  layers.forEach((layer, k) =>
    layer.forEach((v, i) => {
      const [x, y] = position(k, i)
      const color = k === 0 ? cyan : v >= 0 ? lime : cyan
      const r = k === 2 ? 6 : 4
      glow(c, x, y, r * 3, color + '28')
      c.fillStyle = '#13191f'
      c.strokeStyle = color
      c.lineWidth = 1.2
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fill()
      c.stroke()
      c.globalAlpha = clamp(Math.abs(v) + 0.12)
      c.fillStyle = color
      c.fill()
      c.globalAlpha = 1
    }),
  )
}

export function historyChart(canvas: HTMLCanvasElement, run: Session) {
  const { c, w, h } = fit(canvas)
  if (!w || !h) return
  const history = run.history.slice(-50)
  const first = run.generation - history.length,
    n = Math.max(2, history.length)
  const max = Math.max(200, ...history.map((p) => Math.ceil(p.top / 20) * 20))
  const X = (i: number) => 31 + ((w - 39) * i) / (n - 1),
    Y = (v: number) => 9 + (h - 33) * (1 - v / max)
  c.font = '500 10px ibm-plex-mono'
  c.fillStyle = '#89939c'
  c.textAlign = 'left'
  for (let j = 0; j <= 4; j++) {
    const v = (max * j) / 4
    c.fillText(String(v), 0, Y(v) + 3)
    c.setLineDash([3, 4])
    line(
      c,
      [
        [X(0), Y(v)],
        [X(n - 1), Y(v)],
      ],
      '#384048',
      0.85,
    )
  }
  c.setLineDash([])
  if (!history.length) {
    c.textAlign = 'center'
    c.fillStyle = '#b7c0c7'
    c.font = '500 14px barlow'
    c.fillText('Waiting for the first result', w / 2 + 12, h / 2)
    return
  }
  const steps = Math.min(4, history.length - 1)
  for (let j = 0; j <= steps; j++) {
    const i = Math.round((j * (history.length - 1)) / (steps || 1))
    c.textAlign = j === 0 ? 'left' : j === steps ? 'right' : 'center'
    c.fillText('G' + (first + i), X(i), h - 4)
  }
  for (const key of ['mean', 'top'] as const) {
    const color = key === 'top' ? lime : cyan
    const points = history.map((p, i): Point => [X(i), Y(p[key])])
    line(c, points, color, 2)
    const [x, y] = points.at(-1)!
    c.lineTo(x, Y(0))
    c.lineTo(X(0), Y(0))
    c.closePath()
    const grad = c.createLinearGradient(0, 0, 0, Y(0))
    grad.addColorStop(0, color + '2a')
    grad.addColorStop(1, color + '00')
    c.fillStyle = grad
    c.fill()
    c.fillStyle = color
    c.beginPath()
    c.arc(x, y, 3.2, 0, Math.PI * 2)
    c.fill()
  }
}
export const speedText = (car: Car) => Math.round((car.speed * 3.6) / 4.5)
