// The two film players share a decoder and, for a selected recording, a
// single audio buffer. The video clock is authoritative even across seeks,
// speed changes, mobile suspends and quality changes.
import { edits } from './recording.js'

let context
const samples = new WeakMap()
function decode(file) {
  if (!samples.has(file)) {
    const job = file.arrayBuffer()
      .then((bytes) => context.decodeAudioData(bytes))
      .catch((e) => { samples.delete(file); throw e })
    samples.set(file, job)
  }
  return samples.get(file)
}
const angle = Float32Array.from({ length: 129 }, (_, i) => Math.sin((Math.PI / 2) * i / 128))
const fading = angle.slice().reverse()
function envelope(t, start, end, a, b) {
  if (t < start || t >= end) return 0
  return Math.sin(Math.min(1, (t - start) / a, (end - t) / b) * Math.PI / 2)
}
export function slices(kind) {
  const rows = edits(kind)
  return rows.map(([start, from, length], n) => ({
    start, from, end: start + length,
    attack: n ? rows[n - 1][0] + rows[n - 1][2] - start : Math.min(0.55, length / 2),
    release: rows[n + 1] ? start + length - rows[n + 1][0] : Math.min(0.55, length / 2),
  }))
}
export class LocalMix {
  constructor(video, control = {}) {
    this.clock = control.clock || (() => video.currentTime)
    this.enabled = control.enabled || (() => true)
    const level = control.level || (() => video.muted ? 0 : video.volume)
    this.video = video
    this.sources = []
    this.volume = () => {
      if (this.output) this.output.gain.value = level() * 0.92
    }
    this.stop = () => {
      cancelAnimationFrame(this.raf)
      for (const node of this.sources) {
        try { node.stop() } catch { /* Ended naturally */ }
        node.disconnect()
      }
      this.sources = []
      this.playing = false
    }
    for (const event of ['pause', 'ended', 'waiting', 'seeking', 'emptied', 'error'])
      video.addEventListener(event, this.stop)
    for (const event of ['playing', 'seeked', 'ratechange'])
      video.addEventListener(event, () => this.align())
    video.addEventListener('volumechange', this.volume)
    video.addEventListener('play', () => this.wake())
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stop()
        if (this.kind && !video.paused && !document.pictureInPictureElement) video.pause()
      } else this.align()
    })
  }
  wake() {
    if (this.context && this.context.state !== 'running' && !this.waking) {
      this.waking = this.context.resume().catch(() => {}).finally(() => { this.waking = null })
    }
  }
  unlock() {
    if (!this.context) {
      context ||= new (window.AudioContext || window.webkitAudioContext)()
      this.context = context
      this.output = this.context.createGain()
      this.output.connect(this.context.destination)
    }
    this.wake()
  }
  async prepare(kind, file) {
    this.stop()
    this.kind = file ? kind : null
    if (!file) { this.buffer = this.sourceFile = null; return }
    this.unlock()
    this.volume()
    if (this.buffer && this.sourceFile === file) return
    this.buffer = null
    this.sourceFile = file
    const buffer = await decode(file)
    if (this.sourceFile === file) this.buffer = buffer
  }
  align() {
    const v = this.video, ctx = this.context
    this.stop()
    if (!this.kind || !this.enabled() || !this.buffer || v.paused || v.seeking || v.ended || v.readyState < 2) return
    this.wake()
    const rate = v.playbackRate
    const anchor = this.clock(), clock = ctx.currentTime
    if (rate <= 0) return
    this.volume()
    for (const { start, from, end, attack, release } of slices(this.kind)) {
      const pos = Math.max(anchor, start)
      const offset = from + pos - start
      if (pos >= end || offset >= this.buffer.duration) continue
      const when = clock + (pos - anchor) / rate
      const src = ctx.createBufferSource(), bus = ctx.createGain()
      src.buffer = this.buffer
      src.playbackRate.value = rate
      src.connect(bus)
      bus.connect(this.output)
      const g = bus.gain
      g.setValueAtTime(envelope(pos, start, end, attack, release), when)
      if (pos < start + attack) {
        const dur = (start + attack - pos) / rate
        if (pos === start) g.setValueCurveAtTime(angle, when, dur)
        else g.linearRampToValueAtTime(1, when + dur)
      }
      if (pos <= end - release)
        g.setValueCurveAtTime(fading, clock + (end - release - anchor) / rate, release / rate)
      else g.linearRampToValueAtTime(0, clock + (end - anchor) / rate)
      src.start(when, offset, Math.min(end - pos, this.buffer.duration - offset))
      this.sources.push(src)
    }
    this.playing = true
    const follow = () => {
      if (!this.playing) return
      if (!this.enabled() || v.seeking || v.paused || v.ended) return this.stop()
      const slip = this.clock() - (anchor + (ctx.currentTime - clock) * rate)
      if (Math.abs(slip) > 0.12 && ctx.state === 'running') this.align()
      else this.raf = requestAnimationFrame(follow)
    }
    this.raf = requestAnimationFrame(follow)
  }
}
