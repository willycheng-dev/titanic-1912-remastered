import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { say } from './i18n.js'
import { notes, sources } from './notes.js'
import { toll, ding, tone, hush } from './instrument-sounds.js'

const $ = (id) => document.getElementById(id)
const models = __MODELS__
const canvas = $('plinth')
const step = (30 * Math.PI) / 180 // STEP in studio/instruments/build.py
const speeds = [say('全速', 'Full'), say('半速', 'Half'), say('慢速', 'Slow'), say('微速', 'Dead slow')]
const orders = [
  ...speeds.map((s) => say('前進' + s, s + ' ahead')),
  say('停車', 'Stop'),
  ...[...speeds].reverse().map((s) => say('後退' + s, s + ' astern')),
]
const morse = { C: '-.-.', Q: '--.-', D: '-..', S: '...', O: '---', M: '--', G: '--.', Y: '-.--', A: '.-', B: '-...', E: '.', F: '..-.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', N: '-.', P: '.--.', R: '.-.', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Z: '--..' }
const letters = Object.fromEntries(Object.entries(morse).map(([letter, code]) => [code, letter]))

let renderer, scene, camera, orbit, current, parts, frame
const loaded = {}
const timers = new Set()
const later = (ms, act) => {
  const id = setTimeout(() => (timers.delete(id), act()), ms)
  timers.add(id)
}
const tell = (text) => ($('readout').textContent = text)
const button = (label, act) => {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = act
  $('controls').append(b)
  return b
}

let order = 4,
  reply = 4,
  swing = 0,
  speed = 0,
  pressed = false
function ring(next) {
  if (next === order) return
  order = next
  ding()
  tell(orders[order] + say('，等待機艙回覆', ', waiting for the engine room'))
  later(1300, () => {
    if (order !== next) return
    reply = next
    ding(true)
    tell(orders[order] + say('，機艙已回覆', ', answered by the engine room'))
  })
  mark()
}
const mark = () => [...$('controls').children].forEach((b, i) => b.setAttribute('aria-pressed', i === order))
function knock(times) {
  for (let i = 0; i < times; i++)
    later(i * 900, () => {
      speed = 9
      toll(0.06)
    })
  tell(times === 3 ? say('三聲：正前方有物體', 'Three strokes: something dead ahead') : '')
}

let word = '',
  code = '',
  since = 0,
  gap
function press(down) {
  if (pressed === down) return
  pressed = down
  tone(down)
  clearTimeout(gap)
  const now = performance.now()
  if (down) since = now
  else {
    code += now - since > 190 ? '-' : '.'
    gap = setTimeout(() => {
      word = (word + (letters[code] || '?')).slice(-18)
      code = ''
      tell(word)
    }, 480)
  }
  tell(word + ' ' + code.replaceAll('-', '−').replaceAll('.', '·'))
}
function clear() {
  for (const id of timers) clearTimeout(id)
  timers.clear()
  clearTimeout(gap)
  if (pressed) tone(false)
  pressed = false
  word = code = ''
}
function send(message) {
  clear()
  const unit = 85
  let at = 0
  for (const letter of message) {
    for (const mark of morse[letter] || '') {
      later(at, () => ((pressed = true), tone(true)))
      at += unit * (mark === '-' ? 3 : 1)
      later(at, () => ((pressed = false), tone(false)))
      at += unit
    }
    at += unit * (letter === ' ' ? 4 : 2)
    later(at - unit, () => tell((word += letter)))
  }
}

const exhibits = {
  telegraph: {
    name: say('傳令鐘', 'Order telegraph'),
    note: notes[2],
    scale: 1,
    aim: [0, 1.03, 0],
    eye: [0.55, 0.2, 1.45],
    act: () => ring((order + 1) % 9),
    controls() {
      orders.forEach((name, i) => button(name, () => ring(i)))
      mark()
      tell(orders[order])
    },
    move(ease) {
      parts.OrderLever.rotation.z += (-(order - 4) * step - parts.OrderLever.rotation.z) * ease
      parts.ReplyPointer.rotation.z += (-(reply - 4) * step - parts.ReplyPointer.rotation.z) * ease * 0.6
    },
  },
  bell: {
    name: say('瞭望鐘', 'Lookout bell'),
    note: notes[29],
    scale: 2,
    aim: [0, 0.79, -0.12],
    eye: [1, 0.1, 1.9],
    act: () => knock(1),
    controls() {
      button(say('敲一下', 'Strike once'), () => knock(1))
      button(say('敲三下', 'Strike three times'), () => knock(3))
    },
    move(ease, dt) {
      speed += (-160 * swing - 3.2 * speed) * dt
      swing += speed * dt
      if (Math.abs(swing) > 0.5) speed *= -0.35
      swing = Math.max(-0.5, Math.min(0.5, swing))
      parts.Clapper.rotation.x = swing
    },
  },
  key: {
    name: say('電報鍵', 'Morse key'),
    note: notes[32],
    scale: 6.5,
    aim: [0, 0.2, 0],
    eye: [1.35, 1, 1.7],
    controls() {
      const b = button(say('按住發報', 'Hold to key'), null)
      b.onpointerdown = (e) => {
        b.setPointerCapture(e.pointerId)
        press(true)
      }
      b.onpointerup = b.onpointercancel = b.onblur = () => press(false)
      b.onkeydown = (e) => {
        if (e.key !== ' ' && e.key !== 'Enter') return
        e.preventDefault()
        press(true)
      }
      b.onkeyup = () => press(false)
      for (const text of ['CQD MGY', 'SOS MGY']) button(text, () => send(text))
    },
    move(ease) {
      parts.KeyLever.rotation.x += ((pressed ? 0.028 : -0.012) - parts.KeyLever.rotation.x) * Math.min(1, ease * 3)
    },
  },
}

function setup() {
  renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.shadowMap.enabled = true
  scene = new T.Scene()
  const pmrem = new T.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture
  scene.environmentIntensity = 0.55
  pmrem.dispose()
  const lamp = new T.SpotLight('#ffe2b4', 26, 0, 0.5, 0.7)
  lamp.position.set(1.8, 3.1, 2.4)
  lamp.target.position.set(0, 0.6, 0)
  lamp.castShadow = true
  lamp.shadow.mapSize.set(1024, 1024)
  lamp.shadow.bias = -0.0004
  lamp.shadow.normalBias = 0.004
  const cold = new T.DirectionalLight('#8fc4ff', 1.3)
  cold.position.set(-3, 1.6, -2)
  const floor = new T.Mesh(
    new T.CircleGeometry(1.5, 96),
    new T.MeshStandardMaterial({ color: '#06101a', roughness: 1, envMapIntensity: 0.3 })
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.002
  floor.receiveShadow = true
  scene.add(lamp, lamp.target, cold, floor)
  camera = new T.PerspectiveCamera(30, 1, 0.05, 30)
  orbit = new OrbitControls(camera, canvas)
  Object.assign(orbit, { enableDamping: true, enablePan: false, minDistance: 0.8, maxDistance: 4, maxPolarAngle: 1.56 })
  let start
  const ray = new T.Raycaster()
  const hit = (e) => {
    const { left, top, width, height } = canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2(((e.clientX - left) / width) * 2 - 1, 1 - ((e.clientY - top) / height) * 2), camera)
    return parts && ray.intersectObjects(Object.values(parts)).length > 0
  }
  canvas.addEventListener('pointerdown', (e) => {
    start = [e.clientX, e.clientY]
    if (current === 'key' && hit(e)) press(true)
  })
  for (const type of ['pointerup', 'pointercancel'])
    canvas.addEventListener(type, (e) => {
      if (current === 'key') return press(false)
      if (type === 'pointerup' && start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) < 5 && hit(e))
        exhibits[current].act()
    })
  for (const [id, { name }] of Object.entries(exhibits)) {
    const b = document.createElement('button')
    b.textContent = name
    b.onclick = () => choose(id)
    $('exhibits').append(b)
  }
  $('cabinet').addEventListener('close', () => {
    cancelAnimationFrame(frame)
    clear()
    hush()
  })
}

async function choose(id) {
  clear()
  const exhibit = exhibits[(current = id)]
  if (parts) scene.remove(...scene.children.filter((o) => o.userData.exhibit))
  parts = null
  ;[...$('exhibits').children].forEach((b, i) =>
    b.setAttribute('aria-pressed', Object.keys(exhibits)[i] === id)
  )
  const [source, zh, en] = exhibit.note
  const [title, url] = sources[source]
  const card = $('exhibit')
  card.querySelector('h3').textContent = exhibit.name
  card.querySelector('p').textContent = say(zh, en)
  Object.assign(card.querySelector('a'), { textContent: title, href: url })
  $('controls').replaceChildren()
  tell('')
  exhibit.controls()
  loaded[id] ??= new GLTFLoader().loadAsync(models[id]).catch((e) => {
    delete loaded[id]
    console.warn(e)
  })
  const model = (await loaded[id])?.scene
  if (current !== id) return
  if (!model) return tell(say('模型載入失敗，請再選一次', 'The model did not load. Choose it again.'))
  model.userData.exhibit = true
  model.scale.setScalar(exhibit.scale)
  parts = {}
  model.traverse((o) => {
    if (o.isMesh) o.castShadow = o.receiveShadow = true
    if (o !== model && o.parent === model) parts[o.name] = o
  })
  scene.add(model)
  orbit.target.set(...exhibit.aim)
  camera.position.set(...exhibit.eye).multiplyScalar(canvas.clientWidth > 760 ? 1 : 1.2).add(orbit.target)
  canvas.dataset.ready = id
}

let last = 0
function draw(now) {
  frame = requestAnimationFrame(draw)
  const dt = Math.min(0.03, (now - last) / 1000)
  last = now
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  const size = renderer.getSize(new T.Vector2())
  if (size.x !== w || size.y !== h) {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    // Leave room for the card: beside it on a wide screen, above it on a tall one.
    const wide = w > 760
    camera.fov = wide ? 32 : 32 * Math.min(1.7, Math.max(1, (0.95 * h) / w))
    camera.setViewOffset(w, h, wide ? -w * 0.15 : 0, wide ? 0 : h * 0.2, w, h)
  }
  orbit.update()
  if (parts) exhibits[current].move(1 - Math.exp(-dt * 11), dt)
  renderer.render(scene, camera)
}
export async function show() {
  if (!renderer) setup()
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(draw)
  await choose(current || 'telegraph')
}
