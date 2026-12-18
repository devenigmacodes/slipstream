import test from 'node:test'
import assert from 'node:assert/strict'
import { Session, Car, defaults, GENES, MAX_SPEED } from '../src/engine.ts'
import { Track, validate, circuits, RADIUS } from '../src/track.ts'
const track = new Track(circuits[0])
test('all built-in circuits are valid and keep a full road width at spawn', () => {
  for (const c of circuits) {
    assert.equal(validate(c.points), '')
    const t = new Track(c)
    assert.ok(t.clearance(...t.path[0]) > RADIUS - 1)
    assert.ok(t.path.every(([x, y]) => t.clearance(x, y) > RADIUS - 1))
  }
})
test('editor rejects crossing, out-of-bounds and degenerate loops', () => {
  assert.match(
    validate([
      [100, 110],
      [780, 470],
      [100, 450],
      [800, 100],
    ]),
    /crossing/,
  )
  assert.ok(
    validate([
      [20, 30],
      [550, 110],
      [780, 340],
      [300, 510],
    ]),
  )
  assert.ok(
    validate([
      [200, 180],
      [200, 180],
      [900, 180],
      [970, 490],
    ]),
  )
  assert.ok(validate([]))
  assert.equal(
    validate([
      [210, 450],
      [895, 450],
      [895, 160],
      [210, 160],
    ]),
    '',
  )
})
test('a ray sees farther down the straight than across it', () => {
  const [x, y] = track.path[0],
    side = track.ray(x, y, 0, 1, 170)
  assert.ok(Math.abs(side - RADIUS) < 2)
  assert.equal(track.ray(x, y, 1, 0, 170), 170)
  assert.ok(track.clearance(-1, 2) < 0)
})
test('progress unwraps at the start line and cannot jump to another stretch', () => {
  assert.equal(track.nearest(...track.path.at(-1)!, 0), -1)
  assert.equal(track.nearest(...track.path[0], track.path.length - 1), track.path.length)
  assert.ok(Math.abs(track.nearest(...track.path[700], 0)) <= 5)
})
test('equal seeds replay the same selection and the same weights', () => {
  const a = new Session(track),
    b = new Session(track)
  for (let i = 0; i < 5; i++) {
    a.next()
    b.next()
  }
  assert.deepEqual(a.history, b.history)
  assert.deepEqual(
    a.cars.map((c) => c.brain),
    b.cars.map((c) => c.brain),
  )
})
test('training finds a lap from random weights and preserves the champion', () => {
  const s = new Session(track)
  for (let i = 0; i < 10; i++) {
    s.next()
    assert.equal(s.cars.length, defaults.population)
    assert.deepEqual(s.champion!.brain, s.cars[0].brain)
    assert.notEqual(s.cars[0].brain, s.champion!.brain)
    assert.ok(s.history[i].top >= (s.history[i - 1]?.top ?? 0))
  }
  assert.ok(s.history[0].top < 100)
  assert.ok(s.history[9].lap! > 0)
  assert.ok(s.history[9].mean > s.history[0].mean)
})
test('the demo checkpoint continues the original training trajectory', () => {
  const s = new Session(track)
  for (let i = 0; i < 6; i++) s.next()
  const loaded = Session.resume(track, { history: s.history, genes: s.cars.map((c) => c.brain) })
  assert.equal(loaded.champion?.ticks, s.champion?.ticks)
  s.next()
  loaded.next()
  assert.deepEqual(loaded.history, s.history)
  assert.deepEqual(loaded.cars[4].brain, s.cars[4].brain)
})
test('a changed population takes effect at the next boundary', () => {
  const s = new Session(track)
  s.settings.population = 12
  s.next()
  assert.equal(s.cars.length, 12)
  assert.ok(s.cars.every((c) => c.brain.length === GENES && c.brain.every(Number.isFinite)))
})
test('manual controls respect the speed cap and collision stops the car', () => {
  const c = new Car(track, [])
  for (let i = 0; i < 600; i++) c.tick(track, { power: 1, steer: 0 })
  assert.equal(c.done, true)
  assert.equal(c.finished, false)
  assert.ok(c.speed <= MAX_SPEED)
  const last = c.x
  c.tick(track, { power: 1, steer: 1 })
  assert.equal(c.x, last)
})
