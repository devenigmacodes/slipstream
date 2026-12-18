import { build } from 'esbuild'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { watch } from 'node:fs'
import { createServer } from 'node:http'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

if (process.argv.includes('--watch')) {
  let timer
  const rebuild = () =>
    spawn(process.execPath, [fileURLToPath(import.meta.url)], { stdio: 'inherit' })
  rebuild()
  watch('src', () => {
    clearTimeout(timer)
    timer = setTimeout(rebuild, 150)
  })
  createServer(async (req, res) => {
    if (req.url !== '/' && req.url !== '/index.html') {
      res.writeHead(404)
      res.end()
      return
    }
    try {
      const html = await readFile('dist/index.html')
      res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' })
      res.end(html)
    } catch {
      res.writeHead(503)
      res.end('Building, refresh in a moment.')
    }
  }).listen(4173, '127.0.0.1', () => console.log('http://127.0.0.1:4173'))
} else {
  const { Session } = await import('./src/engine.ts')
  const { Track, circuits } = await import('./src/track.ts')
  const run = new Session(new Track(circuits[0]))
  for (let i = 0; i < 18; i++) run.next()
  const snapshot = { history: run.history, genes: run.cars.map((car) => car.brain) }
  const result = await build({
    entryPoints: ['src/main.ts'],
    bundle: true,
    minify: true,
    write: false,
    target: 'es2022',
    define: { __DEMO__: JSON.stringify(snapshot) },
  })
  const css = await readFile('src/style.css', 'utf8')
  let fonts = ''
  const licenses = new Set()
  for (const [family, weight, style] of [
    ['barlow-condensed', 700, 'normal'],
    ['barlow-condensed', 800, 'italic'],
    ['barlow', 500, 'normal'],
    ['barlow', 700, 'normal'],
    ['ibm-plex-mono', 500, 'normal'],
  ]) {
    const root = 'node_modules/@fontsource/' + family
    const data = await readFile(
      root + '/files/' + family + '-latin-' + weight + '-' + style + '.woff2',
    )
    fonts +=
      '@font-face{font-family:' +
      family +
      ';font-weight:' +
      weight +
      ';font-style:' +
      style +
      ';src:url(data:font/woff2;base64,' +
      data.toString('base64') +
      ') format("woff2")}\n'
    licenses.add(await readFile(root + '/LICENSE', 'utf8'))
  }
  const html = (await readFile('src/index.html', 'utf8'))
    .replace(
      '<!--STYLE-->',
      () => '<style>' + fonts + css + '</style>\n<!--\n' + [...licenses].join('\n') + '\n-->',
    )
    .replace('<!--SCRIPT-->', () => '<script>' + result.outputFiles[0].text + '</script>')
  await mkdir('dist', { recursive: true })
  await writeFile('dist/index.html', html)
  console.log('Built self-contained dist/index.html')
}
