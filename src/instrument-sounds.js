// Every sound in the cabinet is synthesised. Nothing plays before a gesture.
let audio, out
function ready() {
  if (!audio) {
    audio = new AudioContext()
    out = audio.createDynamicsCompressor()
    out.connect(audio.destination)
  }
  audio.resume()
  return audio
}
// Struck metal: inharmonic partials, the high ones dying first.
function strike(base, partials, length, level, delay = 0) {
  const a = ready(),
    at = a.currentTime + delay
  for (const [ratio, gain, decay] of partials) {
    const osc = a.createOscillator(),
      amp = a.createGain()
    osc.frequency.value = base * ratio
    amp.gain.setValueAtTime(0, at)
    amp.gain.linearRampToValueAtTime(level * gain, at + 0.002)
    amp.gain.exponentialRampToValueAtTime(0.0001, at + length * decay)
    osc.connect(amp).connect(out)
    osc.start(at)
    osc.stop(at + length * decay)
  }
}
const bronze = [[0.5, 0.35, 1], [1, 1, 0.75], [1.004, 0.5, 0.7], [1.19, 0.6, 0.5], [1.5, 0.3, 0.4], [2, 0.55, 0.35], [2.74, 0.3, 0.2], [3.76, 0.22, 0.12], [5.1, 0.15, 0.06]]
const gong = [[1, 1, 1], [1.51, 0.4, 0.6], [2.67, 0.5, 0.4], [4.2, 0.25, 0.2]]
export const toll = (delay) => strike(622, bronze, 4.5, 0.2, delay)
export const ding = (reply) => strike(reply ? 1480 : 1190, gong, 0.9, 0.16)
let spark
export function tone(on) {
  const a = ready()
  if (!spark) {
    const osc = a.createOscillator(),
      band = a.createBiquadFilter()
    osc.type = 'square'
    osc.frequency.value = 520
    band.type = 'bandpass'
    band.frequency.value = 1050
    band.Q.value = 1.4
    spark = a.createGain()
    spark.gain.value = 0
    osc.connect(band).connect(spark).connect(out)
    osc.start()
  }
  spark.gain.setTargetAtTime(on ? 0.13 : 0, a.currentTime, 0.004)
}
export const hush = () => audio?.suspend()
