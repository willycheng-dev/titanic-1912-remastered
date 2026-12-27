import { english } from './i18n.js'
import { shots } from './cuts.js'
import shotNames from './copy/shots.en.json'

// Playback state shared by the player modules.
export const S = {
  film: undefined,
  noticeTimer: undefined,
  resumeMenu: false,
  active: false,
  t: 0,
  playing: false,
  free: false,
  pending: false,
  speed: 1,
  muted: false,
  failed: false,
  movie: true,
  needsTap: false,
  cause: '',
  homeHD: false,
  offline: undefined,
  wantHD: false,
  heroListen: false,
  seekPlay: false,
  dragging: false,
  moved: false,
  blocked: false,
  scoreAt: 0,
  sourceAttempt: 0,
  walking: 0,
  look: 0,
  reel: 0,
  drawn: false,
  song: false,
  lens: 0,
  tour: null,
  hop: null,
}

if (english) for (const shot of shots) shot.name = shotNames[shot.id]

export const $ = (id) => document.getElementById(id),
  on = (id, fn) => ($(id).onclick = fn)
export const home = $('home'),
  player = $('player'),
  music = $('music'),
  line = $('time')
export const num = (x) => String(x).padStart(2, '0'),
  clock = (t) => num(Math.floor(t / 60)) + ':' + num(Math.floor(t % 60))
const previews = __STILLS__
export const shotSrc = (i) => 'stills/' + num(i) + '.jpg?v=' + previews[i]
