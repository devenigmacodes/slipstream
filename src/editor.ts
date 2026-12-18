import { type Point, type Circuit, dist, H, W, smooth, validate, RADIUS } from './track.ts'
import { cyan, lime, line } from './scenery.ts'
import { clamp } from './engine.ts'

export function editor(body: HTMLElement, initial: Point[], save: (c: Circuit) => void) {
  body.innerHTML =
    '<p>Tap to add a point, or drag one to reshape the circuit. The first point marks the start. Cars head toward the second.</p><canvas width="1650" height="930" id="designer" aria-label="Place and drag track points"></canvas><p class="notice" aria-live="polite"></p><div class="row"><button class="secondary">Clear</button><button class="secondary">Undo</button><button class="primary">Save &amp; train</button></div>'
  const canvas = body.querySelector('canvas')!,
    ctx = canvas.getContext('2d')!
  const [clear, undo, apply] = body.querySelectorAll('button')
  const points = initial.slice(),
    history: Point[][] = []
  let drag = -1
  ctx.scale(1.5, 1.5)
  ctx.lineJoin = 'round'
  function draw() {
    ctx.clearRect(0, 0, W, H)
    for (let x = 0; x <= W; x += 40)
      for (let y = 0; y <= H; y += 40) {
        ctx.fillStyle = '#4e545b'
        ctx.fillRect(x, y, 3, 3)
      }
    const curve = smooth(points)
    line(ctx, curve, '#47515d', RADIUS * 2, true)
    line(ctx, curve, '#788695', 2, true)
    points.forEach(([x, y], i) => {
      ctx.fillStyle = i === 0 ? lime : cyan
      ctx.beginPath()
      ctx.arc(x, y, 19, 0, 7)
      ctx.fill()
      ctx.fillStyle = '#0d1a19'
      ctx.font = 'bold 23px barlow'
      ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), x, y + 8)
    })
    const warning = validate(points)
    body.querySelector('.notice')!.textContent =
      warning || 'Circuit ready. Saving starts a new training session.'
    apply.disabled = Boolean(warning)
    undo.disabled = !history.length
    clear.disabled = !points.length
  }
  const coords = (e: PointerEvent): Point => {
    const rect = canvas.getBoundingClientRect()
    return [
      clamp(((e.clientX - rect.x) / rect.width) * W, 55, W - 55),
      clamp(((e.clientY - rect.y) / rect.height) * H, 55, H - 55),
    ]
  }
  canvas.onpointerdown = (e) => {
    if (drag !== -1) return
    const p = coords(e)
    drag = points.findIndex((pt) => dist(pt, p) < 36)
    if (drag < 0 && points.length >= 32) return
    canvas.setPointerCapture(e.pointerId)
    history.push(points.slice())
    if (drag === -1) {
      drag = points.length
      points.push(p)
    }
    draw()
  }
  canvas.onpointermove = (e) => {
    if (drag >= 0 && canvas.hasPointerCapture(e.pointerId)) {
      points[drag] = coords(e)
      draw()
    }
  }
  canvas.onlostpointercapture = () => {
    drag = -1
  }
  clear.onclick = () => {
    history.push(points.splice(0))
    draw()
  }
  undo.onclick = () => {
    points.splice(0, points.length, ...history.pop()!)
    draw()
  }
  apply.onclick = () => {
    if (!validate(points)) save({ name: 'Custom loop', seed: 174, points })
  }
  draw()
}
