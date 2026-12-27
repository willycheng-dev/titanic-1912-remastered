import { zstd } from '../src/models.json'
import { unzipRoom } from './squeeze.js'
import { gunzipSync } from 'three/examples/jsm/libs/fflate.module.js'
const revision = __BELL_VERSIONS__
export const versioned = (key) => key + (revision[key] ? '?v=' + revision[key] : '')
const transport = (key) => 'bell/' + key
export const path = (key) => versioned(transport(key))
export const known = (key) => !!revision[transport(key)]
export const weights = { loading: new Map(), loaded: new Map() }
const packets = __PACKETS__
const matches = async (url, bytes) => {
  if (!globalThis.crypto?.subtle) return true
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  const key = Array.from(h.subarray(0, 12), (b) => b.toString(16).padStart(2, '0')).join('')
  return url.endsWith('/' + key + '.bin')
}
async function download([url, size]) {
  for (let pass = 0; pass < 3; pass++) {
    const cancel = new AbortController(),
      timer = setTimeout(() => cancel.abort(), pass ? 11000 : 7500)
    try {
      const endpoint = pass > 1 ? url + '?retry=' + pass : url
      const r = await fetch(endpoint, { signal: cancel.signal, cache: pass ? 'reload' : 'default' })
      if (!r.ok) throw Error(url + ' (' + r.status + ')')
      const data = new Uint8Array(await r.arrayBuffer())
      if (!size) return data
      if (data.length !== size || data[0] !== 82 || data[1] !== 77 || data[2] !== 83 || data[3] !== 53)
        throw Error('模型分段不完整 ' + url)
      if (!(await matches(url, data))) throw Error('模型資料校驗失敗 ' + url)
      return data.subarray(4)
    } catch (e) {
      if (pass === 2) throw e
    } finally {
      clearTimeout(timer)
    }
  }
}
export async function binary(url, compressed = false) {
  const file = url.split('?')[0],
    list = packets[file] || [[url, 0]]
  const size = list.reduce((n, x) => n + x[1], 0)
  weights.loading.set(url, size)
  try {
    const parts = []
    let next = 0
    async function worker() {
      while (next < list.length) {
        const i = next++
        parts[i] = await download(list[i])
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, list.length) }, worker))
    let data
    if (compressed && zstd[file]) {
      data = await unzipRoom(parts, zstd[file])
    } else if (compressed && parts[0][0] === 31) {
      const payload = new Blob(parts)
      if (typeof DecompressionStream === 'function' && payload.stream) {
        try {
          data = await new Response(
            payload.stream().pipeThrough(new DecompressionStream('gzip'))
          ).arrayBuffer()
        } catch {}
      }
      if (!data) data = gunzipSync(new Uint8Array(await payload.arrayBuffer())).buffer
    } else data = await new Blob(parts).arrayBuffer()
    weights.loaded.set(url, { size, unpacked: data.byteLength })
    return data
  } finally {
    weights.loading.delete(url)
  }
}
export const object = async (key) => binary(path(key), key.endsWith('.gz'))
export async function decoded(url) {
  for (let pass = 0; pass < 2; pass++) {
    const img = new Image()
    try {
      await new Promise((ok, bad) => {
        const timeout = setTimeout(() => bad(Error('材質逾時 ' + url)), 5500)
        img.onload = () => {
          clearTimeout(timeout)
          ok()
        }
        img.onerror = () => {
          clearTimeout(timeout)
          bad(Error('材質下載失敗 ' + url))
        }
        img.src = url + (pass ? (url.includes('?') ? '&' : '?') + 'retry=1' : '')
      })
      if (!img.width) throw Error(url)
      weights.loaded.set(url, { unpacked: img.width * img.height * 4 })
      return img
    } catch (e) {
      if (pass) throw e
    }
  }
}
export async function kernel() {
  const { instance } = await WebAssembly.instantiate(await object('core.wasm'), {})
  instance.exports._initialize()
  return instance.exports
}
export const block = (engine, pointer, bytes) => new Uint8Array(engine.memory.buffer, pointer, bytes)
export const arr = (engine, pointer, count) => new Float32Array(engine.memory.buffer, pointer, count)
export const read = (engine, pointer, count) => Array.from(arr(engine, pointer, count))
