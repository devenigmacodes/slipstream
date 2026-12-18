// The static circuit is drawn once per track. Coordinates match the physics world.
import { H, W, RADIUS, type Point, type Track } from './track.ts'
import { random } from './engine.ts'
export type Pen = CanvasRenderingContext2D
export const lime = '#ceff32',
  cyan = '#46dce9'
export const PAD = 260
export function line(c: Pen, points: Point[], color: string, width: number, close = false) {
  if (!points.length) return
  c.beginPath()
  for (const p of points) c.lineTo(p[0], p[1])
  if (close) c.closePath()
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke()
}
function circle(c: Pen, x: number, y: number, r: number, color: string) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fill()
}
export function glow(c: Pen, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, color.slice(0, 7) + '00')
  c.fillStyle = g
  c.fillRect(x - r, y - r, 2 * r, 2 * r)
}
export function stripeLogo(c: Pen, x: number, y: number) {
  c.save()
  c.translate(x, y)
  c.transform(1, 0, -0.42, 1, 0, 0)
  for (let i = 0; i < 3; i++) c.fillRect(i * 10, 0, 7, 23)
  c.restore()
}
export function scenery(t: Track) {
  const canvas = document.createElement('canvas')
  const scale = 2
  canvas.width = (W + PAD * 2) * scale
  canvas.height = (H + PAD * 2) * scale
  const c = canvas.getContext('2d', { alpha: false })!
  c.scale(scale, scale)
  c.translate(PAD, PAD)
  c.lineJoin = 'round'
  const rnd = random(t.circuit.seed)
  const width = W + 2 * PAD,
    height = H + 2 * PAD
  c.fillStyle = '#101e21'
  c.fillRect(-PAD, -PAD, width, height)
  const n = t.path.length
  const at = (i: number) => t.path[(i + n) % n]
  function normal(i: number, d: number): Point {
    const [a, b] = at(i - 2),
      [e, f] = at(i + 2),
      [x, y] = at(i)
    const s = d / Math.hypot(e - a, f - b)
    return [x - (f - b) * s, y + (e - a) * s]
  }
  const road = (w: number, color: string) => line(c, t.path, color, w, true)
  // Service roads and runoff. Alternate stripes follow the local road normal.
  for (let i = 30; i < n; i += 155) {
    const [x, y] = at(i),
      [x1, y1] = normal(i, 140)
    line(
      c,
      [
        [x, y],
        [x1, y1],
        [x1 + 130, y1 + 60],
      ],
      '#243033',
      12,
    )
    line(
      c,
      [
        [x, y],
        [x1, y1],
        [x1 + 130, y1 + 60],
      ],
      '#344045',
      0.8,
    )
  }
  road(135, '#283437')
  road(127, '#19292a')
  road(118, '#293935')
  road(106, '#223432')
  // Fill the infield with layered conifer crowns, each casting a small shadow.
  c.save()
  const boundary = new Path2D()
  boundary.rect(-PAD, -PAD, width, height)
  for (const sign of [-1, 1]) {
    for (let i = 0; i < n; i++) boundary.lineTo(...normal(i, sign * 61))
    boundary.closePath()
  }
  c.clip(boundary, 'evenodd')
  const trees: Point[] = []
  const keepLogo = t.circuit.name === 'Alpine Ring'
  for (let i = 0; i < 12300; i++) {
    const x = rnd() * width - PAD,
      y = rnd() * height - PAD
    if (keepLogo && x > 470 && x < 820 && y > 309 && y < 453) continue
    if (Math.sin(x / 62 + y / 87) + Math.cos(y / 42 - x / 72) + rnd() * 0.9 < -1.11) continue
    trees.push([x, y])
  }
  for (const [x, y] of trees) circle(c, x + 4, y + 6, 6 + rnd() * 8, '#000b1188')
  for (const [x, y] of trees) {
    const r = 4 + rnd() * 10
    const shade = rnd()
    for (let j = 0; j < 3; j++) {
      const size = r * (1 - j * 0.27)
      const path = new Path2D()
      for (let k = 0; k < 16; k++) {
        const a = ((k + j) * Math.PI) / 8
        const d = (k % 2 ? 0.66 : 1) * size
        path.lineTo(x + d * Math.sin(a) - j, y + d * Math.cos(a) - j * 1.4)
      }
      c.fillStyle = ['#091a1d', '#112629', '#1a3332', '#203938'][j + (shade > 0.57 ? 1 : 0)]
      c.fill(path)
    }
  }
  c.restore()
  // Draw the rail and reflective posts over the vegetation.
  road(121, '#080e10d4')
  road(118, '#586464')
  road(115, '#121e21')
  road(108, '#344343')
  road(105, '#1b302e')
  road(97, '#1c272b')
  for (let i = 0; i < n; i += 4)
    for (const side of [-1, 1]) {
      line(c, [normal(i, side * 55), normal(i, side * 59)], i % 32 ? '#273736' : '#aababc', 1.35)
    }
  for (let i = 0; i < n; i += 2) {
    const a = at(i - 12),
      b = at(i),
      d = at(i + 12)
    const k = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])
    if (Math.abs(k) < 95) continue
    const side = -Math.sign(k)
    line(
      c,
      [normal(i, side * 42), normal(i + 3, side * 54)],
      i % 6 === 0 ? '#638a8466' : '#20645d',
      3.9,
    )
  }
  road(87, '#11171a')
  road(83, '#354247')
  for (let i = 0; i < n; i += 4) {
    const a = at(i - 9),
      b = at(i),
      d = at(i + 9)
    const bend = (b[0] - a[0]) * (d[1] - b[1]) - (b[1] - a[1]) * (d[0] - b[0])
    for (const side of [-1, 1]) {
      if (Math.abs(bend) < 34 || (side * bend < 0 && Math.abs(bend) < 72)) continue
      const offset = side * (RADIUS + 3)
      const p = [normal(i, offset), normal(i + 2, offset), normal(i + 4, offset)]
      line(c, p, i % 8 ? '#e86253' : '#e1dfcf', 7.6)
    }
  }
  road(71, '#c0c9c5')
  road(68, '#41474b')
  road(65, '#393f45')
  road(61, '#353b40')
  road(53, '#33393f')
  // Rubber laid down along the racing line.
  for (let i = 0; i < 58; i++) {
    const d = (rnd() - 0.5) * 38,
      phase = rnd() * 7,
      amp = rnd() * 8
    const path = t.path.map((_, j) => normal(j, d + amp * Math.sin(phase + (Math.PI * 8 * j) / n)))
    line(c, path, i % 3 ? '#15181e0d' : '#96999309', 0.4 + rnd() * 2.5, true)
  }
  c.setLineDash([12, 15])
  road(1.15, '#c5cecd57')
  c.setLineDash([])
  for (let i = 64; i < n; i += 120) {
    const [x, y] = at(i),
      b = at(i + 1)
    c.save()
    c.translate(x, y)
    c.rotate(Math.atan2(b[1] - y, b[0] - x))
    for (let j = -1; j <= 1; j++)
      line(
        c,
        [
          [j * 8 - 2, -7],
          [j * 8 + 2, 0],
          [j * 8 - 2, 7],
        ],
        '#becac980',
        2.8,
      )
    c.restore()
  }
  c.save()
  c.translate(...at(0))
  c.rotate(t.angle)
  for (let i = -8; i < 8; i++)
    for (let j = 0; j < 3; j++) {
      c.fillStyle = (i + j) % 2 ? '#13171b' : '#e7e7dc'
      c.fillRect(j * 4, i * 4, 4, 4)
    }
  c.restore()
  for (let i = 1; i <= 6; i++) {
    const idx = n - 13 * i,
      [x, y] = normal(idx, i % 2 ? 14 : -14),
      a = at(idx),
      b = at(idx + 2)
    c.save()
    c.translate(x, y)
    c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]))
    line(
      c,
      [
        [-7, -7],
        [8, -7],
        [8, 7],
        [-7, 7],
      ],
      '#e8eee68f',
      1.2,
    )
    c.restore()
  }
  if (keepLogo) {
    c.save()
    c.translate(635, 377)
    c.rotate(-0.105)
    c.textAlign = 'center'
    c.font = 'italic 800 52px barlow-condensed'
    c.fillStyle = '#08181a'
    c.fillRect(-167, -44, 334, 84)
    c.fillStyle = '#1b3030'
    c.fillRect(-158, -37, 316, 70)
    c.fillStyle = '#a0b9ae70'
    c.fillText('SLIPSTREAM', 26, 15)
    c.fillStyle = '#c5f3507a'
    c.scale(1.4, 1.4)
    stripeLogo(c, -94, -13)
    c.restore()
    // Lit pit buildings adjacent to the start grid.
    for (const y of [588, 607]) {
      for (let i = 0; i < 13; i++) {
        const x = 473 + i * 24
        c.fillStyle = '#080d11'
        c.fillRect(x - 1, y - 3, 25, 23)
        c.fillStyle = '#424e53'
        c.fillRect(x, y, 22, 16)
        c.fillStyle = '#728089'
        c.fillRect(x, y, 22, 2)
        c.fillStyle = '#2d373d'
        c.fillRect(x + 3, y + 5, 14, 7)
        if (rnd() > 0.3) {
          c.fillStyle = '#bad6ce'
          c.fillRect(x + 1, y - 2, 12, 1.5)
        }
      }
    }
  }
  // Floodlights with a broad pool, a warm core and a sharp fixture.
  c.globalCompositeOperation = 'screen'
  for (let i = 10; i < n; i += 46) {
    const side = rnd() > 0.5 ? -1 : 1
    const [x, y] = normal(i, side * 55),
      p = normal(i, side * 32)
    glow(c, ...p, 90, '#b5d8f325')
    glow(c, x, y, 29, '#ffe4b966')
    glow(c, x, y, 8, '#fff6cccc')
    line(c, [normal(i - 1, side * 55), normal(i + 1, side * 55)], '#fffce3', 2.5)
  }
  c.globalCompositeOperation = 'source-over'
  // Use a small repeating noise tile for the asphalt and canopy grain.
  const tile = document.createElement('canvas')
  tile.width = tile.height = 256
  const tc = tile.getContext('2d')!,
    noise = tc.createImageData(256, 256)
  for (let i = 0; i < noise.data.length; i += 4) {
    const v = rnd() > 0.6 ? 255 : 0
    noise.data.set([v, v, v, rnd() * 19], i)
  }
  tc.putImageData(noise, 0, 0)
  c.scale(0.5, 0.5)
  c.fillStyle = c.createPattern(tile, 'repeat')!
  c.fillRect(-PAD * 2, -PAD * 2, width * 2, height * 2)
  return canvas
}
