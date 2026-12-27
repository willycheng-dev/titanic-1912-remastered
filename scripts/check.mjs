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

const run = ([test, mode = '', language = 'zh-Hant']) =>
  new Promise((done) => {
    const started = performance.now()
    // uptakes takes an optional motion recording, not a site folder.
    const args = test === 'uptakes' ? [] : [site, mode]
    const child = spawn(process.execPath, ['--no-warnings', 'tests/' + test + '.mjs', ...args], {
      env: { ...process.env, FILM_LANGUAGE: language },
    })
    let log = ''
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => (log += chunk))
    child.on('error', (error) => done({ code: 1, log: String(error) }))
    child.on('close', (code) => {
      const label = [test, mode, mode && language].filter(Boolean).join(' ')
      console.log(code === 0 ? '✓' : '✗', label, Math.round(performance.now() - started) + ' ms')
      done({ code: code ?? 1, log, label })
    })
  })
const results = []
const queue = jobs.values()
const worker = async () => {
  for (const job of queue) results.push(await run(job))
}
await Promise.all(Array.from({ length: Math.min(jobs.length, availableParallelism()) }, worker))
const failed = results.filter((result) => result.code !== 0)
for (const { label, log } of failed) console.error('\n--- ' + label + '\n' + log.trim())
console.log(`\n${results.length - failed.length} of ${results.length} checks passed.`)
if (failed.length) process.exit(1)
console.log('Browser media and GPU contexts were simulated. Run npm run test:browser for real pixels.')
