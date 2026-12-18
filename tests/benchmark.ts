import { circuits, Track, validate } from '../src/track.ts'
import { Session } from '../src/engine.ts'
import assert from 'node:assert/strict'
for (const c of circuits) {
  assert.equal(validate(c.points), '')
  const session = new Session(new Track(c))
  const report = []
  for (let generation = 1; generation <= 30; generation++) {
    session.next()
    const { top, mean, lap } = session.history.at(-1)!
    if (generation < 6 || generation % 5 === 0) {
      report.push({
        generation,
        top: top.toFixed(2),
        mean: mean.toFixed(2),
        lap: lap?.toFixed(2) ?? '—',
      })
    }
  }
  const first = session.history.findIndex((point) => point.lap !== null)
  console.log(
    c.name +
      '  /  seed ' +
      c.seed +
      '  /  first lap ' +
      (first === -1 ? 'none' : 'G' + (first + 1)),
  )
  console.table(report)
}
