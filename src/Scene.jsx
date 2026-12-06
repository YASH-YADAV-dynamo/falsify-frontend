import { useEffect, useRef } from 'react'
import * as THREE from 'three'

// ---- the data: an OHLCV series whose in-sample part trends up and whose sealed holdout falls ----
const N = 64 // candles
const SEAL = 51 // newest 20% sits behind the sealed wall
const K = 12 // forecast steps past the last candle
const STEP = 0.3 // world units per candle
const VOL_H = 1.1 // volume pane height
const BASE = 1.5 // price pane starts above the volume pane
const PRICE_H = 7.6 // price pane height

const GREEN = new THREE.Color('#39ff88')
const RED = new THREE.Color('#ff6b86')
const SUN = new THREE.Color('#f5ff3d')
const SEALED = new THREE.Color('#1b2822')
const BG = 0x07090b
// per-face brightness (+x, -x, top, bottom, front, back) so boxes read as solid without lights
const SHADE = [0.6, 0.6, 1, 0.35, 0.82, 0.82]
// entry / exit candle pairs the backtested strategy took
const TRADES = [[3, 8], [12, 18], [22, 29], [33, 38], [42, 48], [52, 55], [58, 62]]

function rng(seed) {
  let s = seed
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

function makeCandles() {
  const r = rng(11)
  const gauss = () => (r() + r() + r() - 1.5) * 1.15
  let p = 100
  return Array.from({ length: N }, (_, i) => {
    const drift = i < SEAL ? 0.55 : -1.2
    const o = p + gauss() * 0.2
    const c = o + drift + gauss() * 1.6
    const h = Math.max(o, c) + Math.abs(gauss()) * 0.9 + 0.1
    const l = Math.min(o, c) - Math.abs(gauss()) * 0.9 - 0.1
    const v = 0.3 + Math.min(0.5, Math.abs(c - o) * 0.18) + r() * 0.2
    p = c
    return { o, h, l, c, v }
  })
}

const CS = makeCandles()
const pctOf = (a, b) => `${b >= a ? '+' : '−'}${Math.abs((b / a - 1) * 100).toFixed(1)}%`
/** The numbers the chart shows, so the page copy can quote them. */
export const STATS = { backtest: pctOf(CS[0].o, CS[SEAL - 1].c), holdout: pctOf(CS[SEAL].o, CS[N - 1].c) }

const clamp01 = (x) => Math.min(1, Math.max(0, x))
const smooth = (x) => x * x * (3 - 2 * x)

/** Critically damped spring toward a target with a speed cap: no overshoot, no jitter. */
function smoothDamp(current, target, state, smoothTime, maxSpeed, dt) {
  const omega = 2 / smoothTime
  const x = omega * dt
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x)
  const maxChange = maxSpeed * smoothTime
  const change = Math.max(-maxChange, Math.min(maxChange, current - target))
  const temp = (state.v + omega * change) * dt
  state.v = (state.v - omega * temp) * exp
  let out = current - change + (change + temp) * exp
  if (target - current > 0 === out > target) {
    out = target
    state.v = 0
  }
  return out
}

// One framing per section, in page order. span / nspan: candle range the camera frames (desktop / phone).
// r / nr: where on screen that range goes, as [centre x, centre y, half width, half height] in clip space,
// leaving room for the text of that section. az, el: orbit angles. The rest drive the story.
const RIGHT = [0.47, -0.02, 0.48, 0.74]
const TOP = [0, 0.44, 0.94, 0.4]
const END = [0.42, 0, 0.5, 0.78]
// Keyframes of one continuous camera move: it flies left to right along the chart, closing in step by step
// (az only ever increases, the framed range only ever narrows until the holdout), then cranes up and back.
const VIEWS = [
  // hero: the whole chart, filling the screen above the bottom strip
  { span: [0, N - 1], nspan: [N - 30, N - 1], vol: 1, r: [0, 0.08, 0.96, 0.74], nr: [0, 0.12, 0.94, 0.56], az: -0.5, el: 0.26, zoom: 0.94, wall: 0.6, reveal: 0, trades: 0, band: 0, dim: 0, spin: 1 },
  // 1 into the climb, where the trades are
  { span: [SEAL - 30, SEAL + 1], nspan: [SEAL - 16, SEAL + 1], r: RIGHT, nr: TOP, az: -0.36, el: 0.19, zoom: 1, wall: 0.5, reveal: 0, trades: 1, band: 0, dim: 0, spin: 0 },
  // 2 up to the sealed wall
  { span: [SEAL - 7, SEAL + 8], nspan: [SEAL - 5, SEAL + 6], r: RIGHT, nr: TOP, az: -0.18, el: 0.14, zoom: 1, wall: 1, reveal: 0, trades: 0, band: 0, dim: 0, spin: 0 },
  // 3 through it: the holdout fails
  { span: [SEAL - 3, N - 1], nspan: [SEAL - 2, N - 1], r: RIGHT, nr: TOP, az: 0.02, el: 0.11, zoom: 1, wall: 0.7, reveal: 1, trades: 0, band: 0, dim: 0, spin: 0 },
  // 4 past the last close, into the forecast fan
  { span: [N - 7, N - 1 + K], nspan: [N - 5, N - 1 + K], r: RIGHT, nr: TOP, az: 0.26, el: 0.17, zoom: 1, wall: 0.2, reveal: 1, trades: 0, band: 1, dim: 0, spin: 0 },
  // 5 ease back just enough to hold the whole story: the peak, the wall, the drop, the fan
  { span: [SEAL - 16, N - 1 + K], nspan: [N - 16, N - 1 + K], r: END, nr: TOP, az: 0.4, el: 0.2, zoom: 1, wall: 0.6, reveal: 1, trades: 0, band: 1, dim: 0.12, spin: 1 },
  // 6 setup: keep turning the same way, a little quieter
  { span: [SEAL - 20, N - 1 + K], nspan: [N - 18, N - 1 + K], r: END, nr: TOP, az: 0.52, el: 0.26, zoom: 1, wall: 0.5, reveal: 1, trades: 0, band: 1, dim: 0.3, spin: 1 },
]

function viewAt(p) {
  const i = Math.min(VIEWS.length - 2, Math.floor(p))
  // half linear, half eased: the camera never stops while you scroll, but settles gently on each section
  const x = clamp01(p - i)
  const f = 0.45 * x + 0.55 * smooth(x)
  const a = VIEWS[i]
  const b = VIEWS[i + 1]
  const out = {}
  for (const k of Object.keys(a)) if (typeof a[k] === 'number') out[k] = a[k] + (b[k] - a[k]) * f
  out.dist = a.dist * (b.dist / a.dist) ** f // zoom at an even rate
  return out
}

function shadedBox(w, d) {
  const g = new THREE.BoxGeometry(w, 1, d)
  const col = []
  for (const s of SHADE) for (let v = 0; v < 4; v++) col.push(s, s, s)
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  return g
}

function label(text, color) {
  const cv = document.createElement('canvas')
  cv.width = 512
  cv.height = 96
  const g = cv.getContext('2d')
  g.font = '600 46px ui-monospace, "Geist Mono", Consolas, monospace'
  g.fillStyle = color
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 256, 48)
  const tex = new THREE.CanvasTexture(cv)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  // constant size on screen, so labels stay readable however close the camera gets
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false, sizeAttenuation: false }))
  sp.scale.set(0.112, 0.021, 1)
  return sp
}

function start(canvas, dimEl) {
  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  } catch {
    return () => {}
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  renderer.setClearColor(BG, 1)
  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(BG, 10, 40)
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 300)
  const disposables = []
  const keep = (o) => (disposables.push(o), o)

  // ---- data -> world ----
  const cs = CS
  const last = cs[N - 1].c
  const fan = Array.from({ length: K + 1 }, (_, k) => ({ p50: last - 0.15 * k, p90: 0.95 * Math.sqrt(k), p99: 1.6 * Math.sqrt(k) }))
  const lo = Math.min(...cs.map((d) => d.l))
  const hi = Math.max(...cs.map((d) => d.h))
  const yOf = (p) => BASE + ((p - lo) / (hi - lo)) * PRICE_H
  const xOf = (i) => (i - (N - 1 + K) / 2) * STEP

  // ---- candles: body (open..close), wick (low..high), volume ----
  const bodyGeo = keep(shadedBox(STEP * 0.62, STEP * 0.62))
  const wickGeo = keep(shadedBox(0.05, 0.05))
  const volGeo = keep(shadedBox(STEP * 0.62, STEP * 0.62))
  const mat = keep(new THREE.MeshBasicMaterial({ vertexColors: true }))
  const bodies = new THREE.InstancedMesh(bodyGeo, mat, N)
  const wicks = new THREE.InstancedMesh(wickGeo, mat, N)
  const vols = new THREE.InstancedMesh(volGeo, mat, N)
  scene.add(bodies, wicks, vols)
  const colors = cs.map((d) => (d.c >= d.o ? GREEN : RED))
  const m = new THREE.Matrix4()
  const c = new THREE.Color()
  const setCandle = (i, g) => {
    const d = cs[i]
    const x = xOf(i)
    const yo = yOf(d.o)
    const yc = yOf(d.c)
    const mid = (yo + yc) / 2
    bodies.setMatrixAt(i, m.makeScale(1, Math.max(0.035, Math.abs(yc - yo)) * g, 1).setPosition(x, mid, 0))
    const yh = yOf(d.h)
    const yl = yOf(d.l)
    wicks.setMatrixAt(i, m.makeScale(1, Math.max(0.001, (yh - yl) * g), 1).setPosition(x, mid + ((yh + yl) / 2 - mid) * g, 0))
    const vh = Math.max(0.001, d.v * VOL_H * g)
    vols.setMatrixAt(i, m.makeScale(1, vh, 1).setPosition(x, vh / 2, 0))
  }
  const grow = (t) => {
    for (let i = 0; i < N; i++) setCandle(i, reduced ? 1 : smooth(clamp01((t - 0.15 - i * 0.018) / 0.5)))
    bodies.instanceMatrix.needsUpdate = wicks.instanceMatrix.needsUpdate = vols.instanceMatrix.needsUpdate = true
  }
  const paint = (reveal) => {
    for (let i = 0; i < N; i++) {
      c.copy(colors[i])
      if (i >= SEAL) c.copy(SEALED).lerp(colors[i], clamp01(reveal * 1.6 - ((i - SEAL) / (N - SEAL)) * 0.6))
      bodies.setColorAt(i, c)
      wicks.setColorAt(i, c.multiplyScalar(0.85))
      vols.setColorAt(i, c.multiplyScalar(0.38))
    }
    bodies.instanceColor.needsUpdate = wicks.instanceColor.needsUpdate = vols.instanceColor.needsUpdate = true
  }
  grow(0)
  paint(0)

  // ---- trade markers: entries below the low pointing up, exits above the high pointing down ----
  const coneGeo = keep(new THREE.ConeGeometry(0.1, 0.2, 3))
  const markMat = keep(new THREE.MeshBasicMaterial({ color: SUN, transparent: true }))
  const marks = new THREE.InstancedMesh(coneGeo, markMat, TRADES.length * 2)
  scene.add(marks)
  const q = new THREE.Quaternion()
  const flip = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI)
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  const setMarks = (k) => {
    TRADES.forEach(([a, b], j) => {
      const s = reduced ? k : smooth(clamp01(k * 1.8 - j * 0.11))
      scl.setScalar(Math.max(0.001, s))
      marks.setMatrixAt(2 * j, m.compose(pos.set(xOf(a), yOf(cs[a].l) - 0.22, 0), q.identity(), scl))
      marks.setMatrixAt(2 * j + 1, m.compose(pos.set(xOf(b), yOf(cs[b].h) + 0.22, 0), flip, scl))
    })
    marks.instanceMatrix.needsUpdate = true
  }
  setMarks(0)

  // ---- price gridlines behind the candles, and the floor ----
  const top = Math.max(...cs.map((d) => yOf(d.h)))
  const gl = []
  for (let k = 0; k <= 5; k++) {
    const y = BASE + (PRICE_H * k) / 5
    gl.push(xOf(-1), y, -0.7, xOf(N + K), y, -0.7)
  }
  gl.push(xOf(-1), VOL_H + 0.18, -0.7, xOf(N + K), VOL_H + 0.18, -0.7)
  const gridGeo = keep(new THREE.BufferGeometry())
  gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(gl, 3))
  const gridMat = keep(new THREE.LineBasicMaterial({ color: 0x1d332a, transparent: true, opacity: 0.8 }))
  scene.add(new THREE.LineSegments(gridGeo, gridMat))
  const floor = new THREE.GridHelper(150, 250, 0x1f3a2c, 0x122019)
  floor.material.transparent = true
  floor.material.opacity = 0.6
  floor.position.y = -0.01
  scene.add(floor)
  keep(floor.geometry)
  keep(floor.material)

  // ---- sealed wall and the sealed zone on the floor ----
  const wallH = top + 0.35
  const wallMat = keep(new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false }))
  const edgeMat = keep(new THREE.LineBasicMaterial({ color: GREEN, transparent: true, opacity: 0.7 }))
  const wallGeo = keep(new THREE.PlaneGeometry(2, wallH))
  const wall = new THREE.Group()
  for (const o of [new THREE.Mesh(wallGeo, wallMat), new THREE.LineSegments(keep(new THREE.EdgesGeometry(wallGeo)), edgeMat)]) {
    o.rotation.y = Math.PI / 2
    o.position.y = wallH / 2
    wall.add(o)
  }
  wall.position.x = xOf(SEAL - 0.5)
  scene.add(wall)
  const zoneMat = keep(new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0.06, depthWrite: false }))
  const zone = new THREE.Mesh(keep(new THREE.PlaneGeometry((N - SEAL) * STEP, 2)), zoneMat)
  zone.rotation.x = -Math.PI / 2
  zone.position.set((xOf(SEAL - 0.5) + xOf(N - 0.5)) / 2, 0.004, 0)
  scene.add(zone)

  // ---- forecast fan: p99 and p90 bands and the p50 line, growing out of the last close ----
  const fanGroup = new THREE.Group()
  fanGroup.position.x = xOf(N - 1)
  scene.add(fanGroup)
  const strip = (w, z) => {
    const pts = []
    fan.forEach((f, k) => pts.push(k * STEP, yOf(f.p50 - f[w]), z, k * STEP, yOf(f.p50 + f[w]), z))
    const g = keep(new THREE.BufferGeometry())
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    const idx = []
    for (let k = 0; k < K; k++) idx.push(2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 1, 2 * k + 3, 2 * k + 2)
    g.setIndex(idx)
    return g
  }
  const p99Mat = keep(new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }))
  const p90Mat = keep(new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }))
  const p50Mat = keep(new THREE.LineBasicMaterial({ color: GREEN, transparent: true, opacity: 0 }))
  const p50Geo = keep(new THREE.BufferGeometry().setFromPoints(fan.map((f, k) => new THREE.Vector3(k * STEP, yOf(f.p50), 0.05))))
  fanGroup.add(new THREE.Mesh(strip('p99', -0.02), p99Mat), new THREE.Mesh(strip('p90', 0.0), p90Mat), new THREE.Line(p50Geo, p50Mat))

  // ---- labels carry the numbers the data actually gives ----
  const inTop = Math.max(...cs.slice(0, SEAL).map((d) => yOf(d.h)))
  const lblIn = label(`backtest ${STATS.backtest}`, '#b4beb9')
  lblIn.position.set(xOf(SEAL * 0.55), inTop + 0.55, 0)
  const lblSealed = label('sealed 20%', '#39ff88')
  const lblFail = label(`holdout ${STATS.holdout}`, '#ff6b86')
  for (const l of [lblSealed, lblFail]) l.position.set(xOf((SEAL + N - 1) / 2), wallH + 0.45, 0)
  const lblFan = label('p50 · p90 · p99', '#39ff88')
  lblFan.position.set(xOf(N - 1 + K * 0.6), yOf(fan[K].p50 + fan[K].p99) + 0.35, 0)
  scene.add(lblIn, lblSealed, lblFail, lblFan)
  for (const l of [lblIn, lblSealed, lblFail, lblFan]) keep(l.material.map), keep(l.material)

  // ---- per-column vertical extent, used to frame any candle range ----
  const colLo = (i, vol) => (i < N ? (vol ? 0 : yOf(cs[i].l) - 0.35) : Math.max(0, yOf(fan[Math.min(K, i - N + 1)].p50 - fan[Math.min(K, i - N + 1)].p99)))
  const colHi = (i) => (i < N ? yOf(cs[i].h) : yOf(fan[Math.min(K, i - N + 1)].p50 + fan[Math.min(K, i - N + 1)].p99))

  // ---- camera framing: solve the distance that fits each view's range into its part of the screen ----
  let w = 1
  let h = 1
  let narrow = false
  const look = new THREE.Vector3()
  const tmp = new THREE.Vector3()
  const camAt = (lx, ly, lz, d, az, el) => {
    look.set(lx, ly, lz)
    cam.position.set(lx + d * Math.sin(az) * Math.cos(el), ly + d * Math.sin(el), lz + d * Math.cos(az) * Math.cos(el))
    cam.lookAt(look)
    cam.updateMatrixWorld()
  }
  let offset = () => {}
  const fit = () => {
    w = innerWidth
    h = innerHeight
    narrow = w < 820
    renderer.setPixelRatio(Math.min(devicePixelRatio, narrow ? 1.75 : 2))
    renderer.setSize(w, h)
    cam.aspect = w / h
    cam.fov = narrow ? 34 : 30
    offset = (cx, cy) => cam.setViewOffset(w, h, (-cx * w) / 2, (cy * h) / 2, w, h)
    VIEWS.forEach((v) => {
      const [a, b] = narrow ? v.nspan : v.span
      ;[v.cx, v.cy, v.hx, v.hy] = narrow ? v.nr : v.r
      offset(v.cx, v.cy)
      let y0 = Infinity
      let y1 = -Infinity
      for (let i = Math.floor(a); i <= Math.ceil(b); i++) (y0 = Math.min(y0, colLo(i, v.vol))), (y1 = Math.max(y1, colHi(i)))
      y1 += 0.8 // room for the labels
      const x0 = xOf(a) - STEP
      const x1 = xOf(b) + STEP
      const corners = []
      for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [-0.7, 0.7]) corners.push(new THREE.Vector3(x, y, z))
      v.lx = (x0 + x1) / 2
      v.ly = (y0 + y1) / 2
      v.lz = 0
      let d = 40
      for (let k = 0; k < 16; k++) {
        camAt(v.lx, v.ly, v.lz, d, v.az, v.el)
        let need = 0
        for (const p of corners) {
          tmp.copy(p).project(cam)
          need = Math.max(need, Math.abs(tmp.x - v.cx) / v.hx, Math.abs(tmp.y - v.cy) / v.hy)
        }
        d *= Math.min(2, Math.max(0.5, need))
      }
      v.dist = d * v.zoom
    })
  }
  addEventListener('resize', fit)
  fit()

  // ---- scroll position -> fractional view index ----
  let target = 0
  const onScroll = () => {
    const secs = [...document.querySelectorAll('section')]
    const mid = scrollY + innerHeight / 2
    let p = 0
    secs.forEach((s, i) => {
      const top = s.offsetTop
      const next = secs[i + 1] ? secs[i + 1].offsetTop : top + s.offsetHeight
      if (mid >= top) p = i + clamp01((mid - top) / Math.max(1, next - top)) - 0.5
    })
    target = Math.min(VIEWS.length - 1, Math.max(0, p))
  }
  addEventListener('scroll', onScroll, { passive: true })
  onScroll()

  const tilt = { x: 0, y: 0 }
  const onMove = (e) => {
    if (e.pointerType !== 'mouse') return
    tilt.x = (e.clientX / innerWidth) * 2 - 1
    tilt.y = (e.clientY / innerHeight) * 2 - 1
  }
  addEventListener('pointermove', onMove)

  const clock = new THREE.Clock()
  let cur = target
  const curVel = { v: 0 }
  const tiltNow = { x: 0, y: 0 }
  let shown = -1
  let marked = -1
  let grown = false
  let raf = 0

  const frame = () => {
    const dt = Math.min(clock.getDelta(), 1 / 30)
    const t = clock.elapsedTime
    cur = reduced ? target : smoothDamp(cur, target, curVel, 0.28, 6, dt)
    const v = viewAt(cur)
    const k = 1 - Math.exp(-dt * 3)
    tiltNow.x += (tilt.x - tiltNow.x) * k
    tiltNow.y += (tilt.y - tiltNow.y) * k
    const sway = reduced ? 0 : Math.sin(t * 0.22) * (0.02 + 0.06 * v.spin)
    offset(v.cx, v.cy)
    // opening shot: start back and low, glide in while the candles grow
    const o = reduced ? 0 : 1 - smooth(clamp01((t - 0.1) / 2.6))
    camAt(v.lx, v.ly, v.lz, v.dist * (1 + 0.55 * o), v.az - 0.3 * o + tiltNow.x * 0.05 + sway, v.el + 0.12 * o - tiltNow.y * 0.025)
    scene.fog.near = v.dist * 0.85
    scene.fog.far = v.dist * 2.6

    if (!grown) {
      grow(t)
      grown = reduced || t > 2.2
    }
    if (Math.abs(v.reveal - shown) > 0.002) paint((shown = v.reveal))
    if (Math.abs(v.trades - marked) > 0.002) setMarks((marked = v.trades))
    markMat.opacity = Math.min(1, v.trades * 1.5)
    marks.visible = v.trades > 0.01

    wallMat.opacity = 0.03 + 0.12 * v.wall
    edgeMat.opacity = 0.25 + 0.65 * v.wall
    zoneMat.opacity = 0.09 * (1 - v.reveal)
    wall.position.y = reduced ? 0 : Math.sin(t * 0.9) * 0.04

    fanGroup.scale.x = Math.max(0.001, v.band)
    fanGroup.visible = v.band > 0.01
    p99Mat.opacity = 0.12 * v.band
    p90Mat.opacity = 0.26 * v.band
    p50Mat.opacity = 0.95 * v.band

    lblSealed.material.opacity = 1 - v.reveal
    lblFail.material.opacity = v.reveal
    lblFan.material.opacity = clamp01(v.band * 2 - 1)

    if (dimEl) dimEl.style.opacity = v.dim.toFixed(3)
    renderer.render(scene, cam)
    raf = requestAnimationFrame(frame)
  }
  frame()

  return () => {
    cancelAnimationFrame(raf)
    removeEventListener('scroll', onScroll)
    removeEventListener('resize', fit)
    removeEventListener('pointermove', onMove)
    for (const d of disposables) d.dispose()
    renderer.dispose()
  }
}

/** Fixed 3D backdrop: an OHLCV candlestick chart, a sealed holdout wall and a forecast fan. The camera reframes per section. */
export default function Scene() {
  const ref = useRef(null)
  const dim = useRef(null)
  useEffect(() => start(ref.current, dim.current), [])
  return (
    <>
      <canvas id="scene" ref={ref} aria-hidden="true" />
      <div id="dim" ref={dim} aria-hidden="true" />
    </>
  )
}
