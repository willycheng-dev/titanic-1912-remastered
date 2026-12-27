import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const full = process.argv.includes('--all')
const where = process.argv.indexOf('--dir')
const site = where >= 0 ? resolve(process.argv[where + 1]) : 'dist'
process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const run = (test, mode = '', language = 'zh-Hant') => {
  console.log('·', test, mode, language)
  const result = spawnSync(process.execPath, ['--no-warnings', 'tests/' + test + '.mjs', site, mode], {
    stdio: 'inherit',
    env: { ...process.env, FILM_LANGUAGE: language },
  })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
}
run('release')
run('picture')
run('player', 'climax')
run('player', 'climax', 'en')
if (existsSync(resolve(site, 'finale.json'))) run('player', 'climax-hd')
run('strakes')
run('signal')
run('counter')
run('waterline')
run('firn')
run('clearance')
run('arc')
run('lenses')
run('gate')
run('spectral')
run('apertures')
run('vapour')
run('eddies')
run('suspension')
run('link')
run('negative')
run('spray')
if (resolve(site) === resolve('dist')) run('serving')
run('player', 'review')
run('player', 'review', 'en')
run('player', 'network')
run('player', 'direct')
if (existsSync(resolve(site, 'finale.json'))) {
  for (const mode of ['day-hd', 'large', 'pre-hd', 'hd']) run('player', mode)
  if (full) {
    run('player', 'hd-local', 'en')
    run('player', 'hd-managed')
    run('player', 'hd-error')
    run('player', 'hd-slow')
    run('player', 'hd-stall', 'en')
  }
}
if (full) {
  if (existsSync(resolve(site, 'finale.json'))) run('throughput')
  for (const mode of ['local', 'paced', 'forced', 'slow', 'bad', 'retry', 'managed', 'managed-bad']) run('player', mode)
  run('geometry')
  run('player', 'tour')
  run('player', 'tour', 'en')
}
console.log('All checks passed. Browser media and GPU contexts were simulated in the player tests.')
