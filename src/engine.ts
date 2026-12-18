import type { Track, Point } from './track.ts'
export const HZ = 60,
  MAX_SPEED = 248,
  RANGE = 184
export const ANGLES = [-1.27, -0.72, -0.32, 0, 0.32, 0.72, 1.27]
const sensors = ANGLES.map((a) => [Math.cos(a), Math.sin(a)])
export const HIDDEN = 6,
  GENES = HIDDEN * 9 + 2 * (HIDDEN + 1)
export type Brain = number[]
export const clamp = (v: number, min = 0, max = 1) => Math.max(min, Math.min(max, v))

export function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function network(brain: Brain, input: number[], hidden: number[]) {
  let k = 0
  for (let i = 0; i < HIDDEN; i++) {
    let v = 0
    for (let j = 0; j < 7; j++) v += brain[k++] * input[j]
    hidden[i] = Math.tanh(v + brain[k++] * input[7] + brain[k++])
  }
  let steer = brain[k++],
    power = brain[k++]
  for (let i = 0; i < HIDDEN; i++) {
    steer += brain[k++] * hidden[i]
    power += brain[k++] * hidden[i]
  }
  return [steer, power]
}
export class Car {
  id: number
  brain: Brain
  x: number
  y: number
  angle: number
  speed = 0
  steer = 0
  power = 0
  index = 0
  ticks = 0
  done = false
  finished = false
  best = 0
  lastAdvance = 0
  input = Array<number>(8).fill(0)
  hidden = Array<number>(HIDDEN).fill(0)
  trail: Point[] = []
  constructor(track: Track, brain: Brain, id = 0) {
    this.brain = brain
    this.id = id
    ;[this.x, this.y] = track.path[0]
    this.angle = track.angle
  }
  sense(track: Track) {
    const dx = Math.cos(this.angle),
      dy = Math.sin(this.angle)
    for (let i = 0; i < sensors.length; i++) {
      const [c, s] = sensors[i]
      this.input[i] = track.ray(this.x, this.y, dx * c - dy * s, dx * s + dy * c, RANGE) / RANGE
    }
    this.input[7] = this.speed / MAX_SPEED
  }
  decide() {
    const [turn, throttle] = network(this.brain, this.input, this.hidden)
    this.steer = Math.tanh(turn * 1.25)
    this.power = 0.63 + 0.37 * Math.tanh(throttle)
  }
  tick(track: Track, human?: { steer: number; power: number }, trace = false) {
    if (this.done) return
    if (human) {
      this.steer += (human.steer - this.steer) * 0.31
      this.power = human.power
    } else if (this.ticks % 2 === 0) {
      this.sense(track)
      this.decide()
    }
    this.ticks++
    const dt = 1 / HZ
    this.speed = clamp(
      this.speed + dt * (this.power * 150 - 18 - 114 * (this.speed / MAX_SPEED) ** 2),
      0,
      MAX_SPEED,
    )
    // The tighter of the steering lock and lateral grip bounds determines yaw.
    const yaw = Math.min(this.speed / 37, 4.1, 420 / Math.max(1, this.speed))
    this.angle += this.steer * yaw * dt
    const c = Math.cos(this.angle),
      s = Math.sin(this.angle)
    this.x += c * this.speed * dt
    this.y += s * this.speed * dt
    this.index = track.nearest(this.x, this.y, this.index)
    if (trace && this.ticks % 2 === 0) {
      this.trail.push([this.x, this.y])
      if (this.trail.length > 28) this.trail.shift()
    }
    if (
      track.clearance(this.x + 7 * c, this.y + 7 * s) < 5.5 ||
      track.clearance(this.x - 7 * c, this.y - 7 * s) < 5.5
    ) {
      this.done = true
      return
    }
    if (this.index > this.best) {
      this.best = this.index
      this.lastAdvance = this.ticks
    }
    if (this.index >= track.path.length) {
      this.done = true
      this.finished = true
    }
    if (!human && (this.ticks - this.lastAdvance > HZ * 2 || this.ticks > HZ * 45)) this.done = true
  }
  get seconds() {
    return this.ticks / HZ
  }
  fitness(track: Track) {
    if (this.finished) return 100 + (100 * (track.length / MAX_SPEED)) / this.seconds
    return (100 * this.best) / track.path.length
  }
}
export type RecordPoint = { top: number; mean: number; lap: number | null }
export interface Settings {
  population: number
  mutation: number
}
export const defaults: Settings = { population: 48, mutation: 0.18 }
export interface Snapshot {
  history: RecordPoint[]
  genes: Brain[]
}
export class Session {
  track: Track
  settings: Settings
  generation = 1
  cars: Car[] = []
  history: RecordPoint[] = []
  champion?: Car
  leader: Car
  remaining: number
  elapsed = 0
  constructor(track: Track, settings: Settings = { ...defaults }) {
    this.track = track
    this.settings = settings
    this.spawn([])
    this.leader = this.cars[0]
    this.remaining = this.cars.length
  }
  static resume(track: Track, data: Snapshot) {
    const run = new Session(track)
    run.generation = data.history.length + 1
    run.history = data.history.slice()
    run.cars = data.genes.map((b, i) => new Car(track, b, i + 1))
    run.leader = run.cars[0]
    run.remaining = run.cars.length
    const champion = new Car(track, data.genes[0], 1)
    while (!champion.done) champion.tick(track)
    run.champion = champion
    return run
  }
  private spawn(parents: Car[]) {
    const rnd = random(this.track.circuit.seed + this.generation * 7507)
    const { population, mutation } = this.settings
    this.cars = Array.from({ length: population }, (_, i) => {
      let genes: Brain
      if (!parents.length || i >= population * 0.92) {
        genes = Array.from({ length: GENES }, () => rnd() * 2 - 1)
      } else if (i < 2) {
        genes = parents[i].brain.slice()
      } else {
        const pool = Math.max(2, Math.floor(parents.length * 0.2))
        const a = parents[Math.floor(rnd() ** 2 * pool)].brain
        const b = parents[Math.floor(rnd() ** 2 * pool)].brain
        const cross = rnd() < 0.3
        const scale = i < population * 0.4 ? 0.28 : 1.15
        genes = a.map((v, k) => {
          const value = cross && rnd() < 0.35 ? b[k] : v
          return rnd() < mutation ? clamp(value + (rnd() + rnd() - 1) * scale, -4, 4) : value
        })
      }
      return new Car(this.track, genes, i + 1)
    })
  }
  tick(trace = false) {
    if (!this.remaining) return
    this.elapsed++
    let lead: Car | undefined
    for (const car of this.cars) {
      if (!car.done) {
        car.tick(this.track, undefined, trace)
        if (car.done) this.remaining--
      }
      if (!car.done && (!lead || car.index > lead.index)) lead = car
    }
    if (lead) this.leader = lead
  }
  next() {
    while (this.remaining) this.tick()
    const ranked = this.cars.slice().sort((a, b) => b.fitness(this.track) - a.fitness(this.track))
    const best = ranked[0]
    this.champion = best
    this.history.push({
      top: best.fitness(this.track),
      mean: ranked.reduce((n, c) => n + c.fitness(this.track), 0) / ranked.length,
      lap: best.finished ? best.seconds : null,
    })
    if (this.history.length > 500) this.history.shift()
    this.generation++
    this.spawn(ranked)
    this.leader = this.cars[0]
    this.remaining = this.cars.length
    this.elapsed = 0
  }
}
