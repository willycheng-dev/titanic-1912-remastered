// Runs the release checks. Every test is its own process, so they share the
// machine's cores instead of waiting for each other.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const full = process.argv.includes('--all')
const where = process.argv.indexOf('--dir')
const site = where >= 0 ? resolve(process.argv[where + 1]) : 'dist'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))

const hd = existsSync(resolve(site, 'finale.json'))
const own = resolve(site) === resolve('dist')
const units =
  'release picture strakes signal counter waterline firn clearance arc lenses gate spectral apertures vapour eddies suspension link negative spray brine uptakes notes'
const jobs = []
// Longest first, so a slow test never starts last and holds up the finish.
if (full) jobs.push(['geometry'], ['player', 'paced'], ['player', 'tour'], ['player', 'tour', 'en'])
jobs.push(...units.split(' ').map((name) => [name]))
if (own) jobs.push(['serving'])
const player = (modes, language) => jobs.push(...modes.split(' ').map((mode) => ['player', mode, language]))
player('climax review network direct')
player('climax review', 'en')
if (hd) player('climax-hd day-hd large pre-hd hd')
if (full) {
  player('local forced slow bad retry managed managed-bad')
  if (hd) {
    player('hd-managed hd-error hd-slow')
    player('hd-local hd-stall', 'en')
    jobs.push(['throughput'])
  }
}

const run = (job) =>
  new Promise((done) => {
    const [test, mode = '', language = 'zh-Hant'] = job
    const started = performance.now()
    // uptakes takes an optional motion recording, not a site folder.
    const args = test === 'uptakes' ? [] : [site, mode]
    const child = spawn(process.execPath, ['--no-warnings', 'tests/' + test + '.mjs', ...args], {
      env: { ...process.env, FILM_LANGUAGE: language },
    })
    let log = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (log += chunk))
    child.on('error', (error) => done({ code: 1, log: String(error), label: test, job }))
    child.on('close', (code) => {
      const label = [test, mode, mode && language].filter(Boolean).join(' ')
      console.log(code === 0 ? '✓' : '✗', label, Math.round(performance.now() - started) + ' ms')
      done({ code: code ?? 1, log, label, job })
    })
  })
const results = []
const queue = jobs.values()
const worker = async () => {
  for (const job of queue) results.push(await run(job))
}
await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, worker))
// Some player tests race real timers, so a busy machine can fail them. Each failure gets one more
// run with nothing beside it. A fault fails twice; a test that recovers is still named in the log.
for (const result of results.filter((r) => r.code !== 0)) {
  const again = await run(result.job)
  if (process.env.GITHUB_ACTIONS) {
    const text = result.log.trim().slice(-1500).replaceAll('%', '%25').replaceAll('\r', '').replaceAll('\n', '%0A')
    console.log(`::${again.code ? 'error' : 'warning'} title=${result.label} failed ${again.code ? 'twice' : 'once'}::${text}`)
  } else if (!again.code) console.warn('Passed only when run alone: ' + result.label + '\n' + result.log.trim())
  Object.assign(result, again)
}
const failed = results.filter((result) => result.code !== 0)
for (const { label, log } of failed) console.error('\n--- ' + label + '\n' + log.trim())
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`)
if (failed.length) process.exit(1)
console.log('Browser media and GPU contexts were simulated. Run npm run test:browser for real pixels.')
