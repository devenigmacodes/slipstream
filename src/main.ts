import { Car, Session, defaults, HZ, type Snapshot, clamp } from './engine.ts'
import { circuits, Track, validate, type Circuit, type Point } from './track.ts'
import { View, historyChart, networkDiagram, speedText } from './view.ts'
import { editor } from './editor.ts'
import { icon } from './icons.ts'

declare const __DEMO__: Snapshot
const el = (id: string) => document.getElementById(id)!
const canvas = (id: string) => el(id) as HTMLCanvasElement
const button = (id: string) => el(id) as HTMLButtonElement
const pressed = (id: string, on: boolean) => el(id).setAttribute('aria-pressed', String(on))
const show = (id: string, on: boolean) => (el(id).hidden = !on)
const set = (id: string, value: string | number) => (el(id).textContent = String(value))
document
  .querySelectorAll<HTMLElement>('[data-icon]')
  .forEach((node) => (node.outerHTML = icon(node.dataset.icon!)))
const view = new View(canvas('track'))
const modal = el('modal') as HTMLDialogElement,
  body = el('body')
const trackKey = 'slipstream.custom.v1'
let custom: Circuit | undefined
try {
  const points = JSON.parse(localStorage.getItem(trackKey) ?? '[]') as Point[]
  if (
    Array.isArray(points) &&
    points.every(
      (p) => Array.isArray(p) && p.every((v) => Number.isFinite(v) && v >= 0 && v <= 1100),
    ) &&
    !validate(points)
  )
    custom = { name: 'Custom loop', seed: 174, points }
} catch {
  /* Storage may be blocked in private browsing. */
}
let session = Session.resume(new Track(circuits[0]), __DEMO__)
for (let t = 0; t < 388; t++) session.tick(true)
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches
let rate = 1,
  dirty = true
const keys = new Set<string>()
type Race = {
  player: Car
  opponent: Car
  countdown: number
  state: 'ready' | 'running' | 'finished'
}
let race: Race | undefined
function dialog(title: string, html: string, large = false) {
  set('title', title)
  body.innerHTML = html
  modal.classList.toggle('editor', large)
  if (!modal.open) modal.showModal()
  keys.clear()
  dirty = true
}
el('close').onclick = () => modal.close()
modal.onclose = () => {
  dirty = true
}
function guide() {
  dialog(
    'How it works',
    `<p><strong>Learn by racing.</strong> Each car has its own neural network. Seven wall distances and speed feed six hidden neurons that control steering and throttle. The diagram follows the frontmost active car. Lime lines show positive weights and blue lines show negative ones.</p>
 <p><strong>Fitness.</strong> Cars earn one point per percent of the lap. Finishers earn 100 plus a speed bonus. The best two drivers survive, the rest evolve through crossover, mutation and fresh random networks. The chart tracks the last 50 completed generations.</p>
 <p><strong>Try an experiment.</strong> The opening run has 18 generations of training. Use the reset arrow to start from random weights, then speed up or skip generations. Race AI pits you against the best driver from the last completed generation.</p>
 <p><strong>Keys</strong> &nbsp; Space to pause, N to finish a generation, F to follow, Esc to exit wide view. Race with ← and → or A and D. Hold ↓ or S to brake.</p>`,
  )
}
el('help').onclick = el('explain').onclick = guide
function start(track: Circuit, withDemo = false) {
  race = undefined
  session = withDemo
    ? Session.resume(new Track(circuits[0]), __DEMO__)
    : new Session(new Track(track), { ...session.settings })
  paused = false
  view.follow = false
  pressed('focus', false)
  set('name', session.track.circuit.name)
  const index = circuits.indexOf(session.track.circuit)
  set('circuitId', index < 0 ? 'CUSTOM CIRCUIT' : 'CIRCUIT 0' + (index + 1))
  training()
  modal.close()
}
el('reset').onclick = () => {
  dialog(
    'Restart training?',
    `<p>Start again with random drivers on this circuit, or load the Alpine Ring demo. Either option replaces this session and its history.</p><div class="row"><button class="secondary" id="demo">Load demo</button><button class="primary" id="restart">Start fresh</button></div>`,
  )
  el('demo').onclick = () => start(circuits[0], true)
  el('restart').onclick = () => start(session.track.circuit)
}
el('settings').onclick = () => {
  const { population, mutation } = session.settings
  dialog(
    'Training settings',
    `<label><span>Population <output id="populationValue"></output></span><input id="population" type="range" min="12" max="96" step="12" value="${population}"></label>
 <label><span>Mutation rate <output id="mutationValue"></output></span><input id="mutation" type="range" min="0" max="60" value="${Math.round(mutation * 100)}"></label>
 <p>Mutation rate controls the chance of changing each inherited weight. These settings apply to the next generation.</p>
 <div class="row"><button class="secondary" id="default">Defaults</button><button id="apply" class="primary">Apply</button></div>`,
  )
  const pop = el('population') as HTMLInputElement,
    mut = el('mutation') as HTMLInputElement
  const update = () => {
    set('populationValue', pop.value)
    set('mutationValue', mut.value + '%')
  }
  pop.oninput = mut.oninput = update
  update()
  el('default').onclick = () => {
    pop.value = String(defaults.population)
    mut.value = String(defaults.mutation * 100)
    update()
  }
  el('apply').onclick = () => {
    session.settings = { population: +pop.value, mutation: +mut.value / 100 }
    modal.close()
  }
}
el('circuit').onclick = () => {
  const choices = custom ? [...circuits, custom] : circuits
  dialog(
    'Choose circuit',
    '<p>Switching circuits starts a fresh population.</p>' +
      choices
        .map(
          (c) =>
            `<button class="secondary circuitChoice" aria-pressed="${session.track.circuit === c}"><svg viewBox="0 0 1100 620"><polygon points="${c.points.join(' ')}" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="34"/></svg>${c.name}</button>`,
        )
        .join(''),
  )
  body
    .querySelectorAll('button')
    .forEach(
      (b, i) =>
        (b.onclick = () =>
          choices[i] === session.track.circuit ? modal.close() : start(choices[i])),
    )
}
el('editTab').onclick = () => {
  dialog('Track editor', '', true)
  editor(body, custom?.points ?? [], (c) => {
    custom = c
    try {
      localStorage.setItem(trackKey, JSON.stringify(c.points))
    } catch {
      /* In-memory circuit remains available. */
    }
    start(c)
  })
}
function updatePlay() {
  el('play').innerHTML =
    icon(paused ? 'play' : 'pause') + '<span>' + (paused ? 'Resume' : 'Pause') + '</span>'
  el('play').setAttribute('aria-label', paused ? 'Resume training' : 'Pause training')
}
function toggle() {
  if (!race) {
    paused = !paused
    dirty = true
    updatePlay()
  }
}
el('play').onclick = toggle
el('skip').onclick = () => {
  if (!race) {
    session.next()
    session.tick(true)
    dirty = true
  }
}
el('focus').onclick = () => {
  view.follow = !view.follow
  pressed('focus', view.follow)
  dirty = true
}
el('sensors').onclick = () => {
  view.rays = !view.rays
  pressed('sensors', view.rays)
  dirty = true
}
el('expand').onclick = () => {
  pressed('expand', document.body.classList.toggle('wide'))
  dirty = true
}
el('rates')
  .querySelectorAll('button')
  .forEach(
    (b) =>
      (b.onclick = () => {
        rate = parseInt(b.textContent!)
        el('rates')
          .querySelectorAll('button')
          .forEach((n) => n.setAttribute('aria-pressed', String(b === n)))
      }),
  )
function training() {
  race = undefined
  keys.clear()
  dirty = true
  pressed('trainTab', true)
  pressed('raceTab', false)
  show('result', false)
  show('racing', false)
  show('training', true)
  show('sensors', true)
  set('leaderKey', 'Leader')
  set('packKey', 'Population')
  set('sessionTitle', 'Training session')
  set('gtitle', 'Generation')
  set('atitle', 'Alive')
  set('btitle', 'Best lap')
  updatePlay()
}
el('trainTab').onclick = el('leave').onclick = training
function message(title: string, detail = '') {
  el('result').innerHTML = '<strong>' + title + '</strong>' + detail
  show('result', true)
}
function prepareRace() {
  const champion = session.champion!
  race = {
    player: new Car(session.track, []),
    opponent: new Car(session.track, champion.brain, 1),
    countdown: HZ * 3,
    state: 'ready',
  }
  pressed('trainTab', false)
  pressed('raceTab', true)
  show('racing', true)
  show('training', false)
  show('sensors', false)
  set('leaderKey', 'You')
  set('packKey', 'AI')
  set('sessionTitle', 'Head to head')
  set('gtitle', 'You')
  set('atitle', 'AI')
  set('btitle', 'Time')
  set('startRace', 'Start race')
  keys.clear()
  dirty = true
  message('One lap', 'Auto acceleration. Steer with ← → or A D. Hold ↓ to brake.')
}
el('raceTab').onclick = () => {
  if (race) return
  if (!session.champion) {
    dialog(
      'Train a challenger',
      '<p>Finish the current generation to race its best driver. Your training session will wait during the race.</p><button class="primary" id="qualify">Finish & race</button>',
    )
    el('qualify').onclick = () => {
      session.next()
      modal.close()
      prepareRace()
    }
  } else prepareRace()
}
el('startRace').onclick = () => {
  if (!race) return
  prepareRace()
  race.state = 'running'
  set('startRace', 'Restart')
}
function raceTick(r: Race) {
  if (r.countdown > 0) {
    message(String(Math.ceil(r.countdown / HZ)))
    if (--r.countdown === 0) show('result', false)
    return
  }
  const key = (...names: string[]) => names.some((k) => keys.has(k))
  const steer = Number(key('ArrowRight', 'd', 'right')) - Number(key('ArrowLeft', 'a', 'left'))
  r.player.tick(session.track, { steer, power: key('ArrowDown', 's', 'brake') ? -1.45 : 1 }, true)
  r.opponent.tick(session.track, undefined, true)
  if (r.player.done || r.opponent.finished) {
    r.state = 'finished'
    const draw = r.player.finished && r.opponent.finished
    const title = draw
      ? 'Dead heat'
      : r.player.finished
        ? 'You win'
        : r.opponent.finished
          ? 'AI wins'
          : 'Off track'
    message(title, 'You covered ' + percent(r.player) + ' in ' + r.player.seconds.toFixed(2) + ' s')
    set('startRace', 'Race again')
  }
}
const percent = (c: Car) => Math.floor(clamp(c.best / session.track.path.length) * 100) + '%'
for (const id of ['left', 'right', 'brake']) {
  const b = el(id)
  b.onpointerdown = (e) => {
    b.setPointerCapture(e.pointerId)
    keys.add(id)
  }
  b.onlostpointercapture =
    b.onpointerup =
    b.onpointercancel =
      () => {
        keys.delete(id)
      }
}
window.onblur = () => keys.clear()
window.onkeydown = (e) => {
  if (modal.open || e.altKey || e.metaKey || e.ctrlKey) return
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
  keys.add(key)
  if (race && key.startsWith('Arrow')) e.preventDefault()
  if (e.repeat) return
  if (key === ' ' && !(e.target instanceof HTMLButtonElement)) {
    e.preventDefault()
    if (race) button('startRace').click()
    else toggle()
  }
  if (key === 'n' && !race) button('skip').click()
  if (key === 'f') button('focus').click()
  if (key === '?') guide()
  if (key === 'Escape' && document.body.classList.contains('wide')) button('expand').click()
}
window.onkeyup = (e) => keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key)
function draw() {
  const car = race?.opponent ?? session.leader
  const latest = session.history.at(-1)
  if (race) {
    view.draw(session.track, [race.player, race.opponent], race.player, true)
    set('gen', percent(race.player))
    set('alive', race.opponent.done && !race.opponent.finished ? 'DNF' : percent(race.opponent))
    set('best', race.player.seconds.toFixed(2) + 's')
    set('live', race.state === 'running' ? 'Live' : race.state === 'ready' ? 'Ready' : 'Done')
    set('driver', 'AI')
  } else {
    view.draw(session.track, session.cars, car)
    set('gen', session.generation)
    el('alive').innerHTML = session.remaining + '<em> / ' + session.cars.length + '</em>'
    el('best').innerHTML = latest?.lap ? latest.lap.toFixed(2) + '<em> s</em>' : '—'
    set('live', paused ? 'Paused' : 'Live')
    set('driver', '#' + String(car.id).padStart(2, '0'))
  }
  el('live').classList.toggle('idle', race ? race.state !== 'running' : paused)
  historyChart(canvas('chart'), session)
  networkDiagram(canvas('network'), car)
  set('peak', latest?.top.toFixed(1) ?? '—')
  set('mean', latest?.mean.toFixed(1) ?? '—')
  set('velocity', speedText(car))
  el('steer').style.width = Math.abs(car.steer) * 50 + '%'
  el('steer').style.left = Math.min(50, 50 + car.steer * 50) + '%'
  el('power').style.width = car.power * 100 + '%'
}
let last = 0,
  acc = 0
function frame(now: number) {
  const dt = clamp((now - last) / 1000, 0, 0.1)
  last = now
  if (!modal.open && !document.hidden && (race ? race.state === 'running' : !paused)) {
    acc += dt * HZ * (race ? 1 : rate)
    while (acc >= 1) {
      if (race) {
        if (race.state === 'running') raceTick(race)
      } else {
        if (!session.remaining) session.next()
        session.tick(true)
      }
      dirty = true
      acc--
    }
  }
  if (dirty) {
    draw()
    dirty = false
  }
  requestAnimationFrame(frame)
}
new ResizeObserver(() => (dirty = true)).observe(el('map'))
document.fonts.ready.then(() => {
  view.backdrop = undefined
  dirty = true
})
training()
requestAnimationFrame(frame)
