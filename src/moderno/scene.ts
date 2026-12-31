import { LADO, pelota } from './pelota'
import { animate } from 'motion/react'
import type { Kick, Pitch, Result } from '../types'
import { BANDS, BAND_RANGE, SIDES, SIDE_RANGE, bandOf, sideOf, type Band, type EKick, type Side } from '../geo'
import { pct, type Cell } from '../stats'

/* Cancha en 3D dibujada en un canvas. Todo está en metros: x de lateral a lateral (los palos
   siempre en x = 35), y desde la línea de try, z hacia arriba. Solo se redibuja si algo cambió. */
export interface Vista { eks: EKick[]; ks: Kick[]; min: number }
export const MAX_ARCS = 300
const mix = (a: string, b: string, t: number) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, '0')).join('')
function zoneAt(side: Side, band: Band) {
  const a = { izq_abierta: -50, izquierda: -20, frente: 0, derecha: 20, der_abierta: 50 }[side]
  const r = { '0-20': 14, '20-30': 25, '30-40': 35, '40+': Math.abs(a) > 40 ? 43 : 46 }[band]
  return { x: 35 + r * Math.sin((a * Math.PI) / 180), y: r * Math.cos((a * Math.PI) / 180) }
}
export type V3 = [number, number, number]
export type Cam = { p: V3; t: V3; f: number; o: number }
export const CAMS: Record<string, Cam> = {
  inicio: { p: [27, 48, 2.6], t: [27, 0, 7.6], f: 1.35, o: 0.255 }, // la H a la derecha: a la izquierda va el número
  cargar: { p: [35, 74, 52], t: [35, 25, 0], f: 0.96, o: 0.4 },
  zonas: { p: [6, 84, 66], t: [35, 23, 3], f: 1.12, o: 0.45 },
  mapa: { p: [28, 72, 84], t: [35, 23, 0], f: 1.28, o: 0.465 },
  arcos: { p: [66, 72, 19], t: [35, 12, 4], f: 1.0, o: 0.46 },
  lejos: { p: [35, 95, 30], t: [35, 0, 8], f: 1.2, o: 0.2 },
  palos: { p: [35, -22, 17], t: [35, 17, 2], f: 0.8, o: 0.4 },
  costado: { p: [104, 14, 17], t: [35, 14, 4], f: 1.0, o: 0.4 },
  arriba: { p: [35, 29, 92], t: [35, 24, 0], f: 1.05, o: 0.4 },
  atras: { p: [35, 92, 21], t: [35, 12, 4], f: 1.15, o: 0.4 },
}
// Luz del estadio según la hora, siempre dentro del bordó para que el texto blanco se lea
export type Luz = { cielo: [string, string, string]; pasto: [string, string]; torres: number }
const LUZ: Record<'noche' | 'atardecer' | 'dia', Luz> = {
  noche: { cielo: ['#080506', '#1c0810', '#5a1326'], pasto: ['#380c19', '#4a1020'], torres: 0.8 },
  atardecer: { cielo: ['#14070c', '#3f0f1e', '#96364f'], pasto: ['#451020', '#5a1629'], torres: 0.55 },
  dia: { cielo: ['#240b13', '#4a1a29', '#93495d'], pasto: ['#481423', '#581b2d'], torres: 0.12 },
}
export function luzDe(d: Date): Luz {
  const h = d.getHours() + d.getMinutes() / 60
  return h >= 7.5 && h < 17.5 ? LUZ.dia : (h >= 17.5 && h < 20.5) || (h >= 6 && h < 7.5) ? LUZ.atardecer : LUZ.noche
}
// Colores tomados del logo del club
const BO = '#5e1426', NE = '#000000', BL = '#ffffff'
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const norm = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l] }
export function endOf(r: Result, s: number): V3 {
  if (r === 'adentro') return [35 + s * 1.9, -3, 6 + Math.abs(s) * 2.5]
  if (r === 'izquierda') return [30 - Math.abs(s) * 5, -3, 6]
  if (r === 'derecha') return [40 + Math.abs(s) * 5, -3, 6]
  if (r === 'palo') return [35 + (s < 0 ? -2.8 : 2.8), 0, 6]
  return [35 + s * 4, 4, 0]
}
export const flight = (k: { x: number; y: number }, e: V3, t: number): V3 => { const h = Math.hypot(k.x - 35, k.y) * 0.17; return [lerp(k.x, e[0], t), lerp(k.y, e[1], t), e[2] * t + 4 * h * t * (1 - t)] }
// Franjas de cada palo, desde la base (metros): igual orden que el logo, con el travesaño a 3 m
const SEG: [number, number, string][] = []
{ let z = 0; const add = (h: number, c: string) => { SEG.push([z, z + h, c]); z += h }; add(0.6, BO); add(0.55, BL); add(0.28, NE); add(0.65, BO); add(0.62, BL); add(0.6, NE); for (let i = 0; i < 4; i++) { add(1.02, BO); add(0.95, BL); add(0.42, NE) } add(1.55, BO) }
const TOP = SEG[SEG.length - 1][1]
let sd = 5; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647
// Tribuna en los cuatro lados: se dibuja solo la que se ve desde adentro
const X0 = -48, X1 = 118, Y0 = -26, Y1 = 122
type Stand = { q: V3[]; dots: { p: V3; c: string }[] }
const stand = (n: number, at: (u: number, h: number) => V3): Stand => ({ q: [at(-0.12, 0), at(1.12, 0), at(1.12, 1), at(-0.12, 1)], dots: Array.from({ length: n }, () => { const u = rn(), h = rn(), k = rn(); return { p: at(u, h), c: k < 0.5 ? '#6b1a2c' : k < 0.75 ? '#c9b6bb' : '#2a1218' } }) })
const STANDS: Stand[] = [
  stand(420, (u, h) => [lerp(X0, X1, u), Y0 - h * 12, h * 7 + 0.3 * h]),
  stand(420, (u, h) => [lerp(X0, X1, u), Y1 + h * 12, h * 7]),
  stand(380, (u, h) => [X0 - h * 12, lerp(Y0, Y1, u), h * 7]),
  stand(380, (u, h) => [X1 + h * 12, lerp(Y0, Y1, u), h * 7]),
]
const TOWERS: V3[] = [-22, 6, 64, 92].flatMap((x) => [[x, -40, 25], [x, 136, 25]] as V3[])
type Z = { side: Side; band: Band; n: number; made: number; h: number; p: number; x: number; y: number; sx: number; sy: number; by: number }
export type ArcSet = 'todas' | 'adentro' | 'erradas'
export class Scene {
  cam: Cam = { ...CAMS.inicio }; W = 390; H = 844; dpr = 2; ctx: CanvasRenderingContext2D; glow: HTMLCanvasElement
  luz: Luz = luzDe(new Date()); rise = 0; heat = 0; dots = false; arcs = 0; marks = 0; flash = 0; data: Vista = { eks: [], ks: [], min: 5 }; w = 70; half = 50; gap = 2.8; arcSet: ArcSet = 'todas'; label: 'pct' | 'frac' = 'frac'; sel: string | null = null; hide: string | null = null
  ball: { p: V3; r: number } | null = null; trail: V3[] = []; dirty = true
  /** Cinemática: tee, por dónde pasó la pelota y el pasto que levanta */
  tee: V3 | null = null; paso: { p: V3; r: Result; a: number } | null = null; pasto: { p: V3; e: number }[] = []; guia = 0
  pend: { x: number; y: number } | null = null; tryX: number | null = null; ret = 1; edit = false
  zs = new Map<string, Z>(); zt: { stop: () => void } | null = null
  r: V3 = [1, 0, 0]; u: V3 = [0, 0, 1]; f: V3 = [0, -1, 0]
  constructor(public cv: HTMLCanvasElement) {
    this.ctx = cv.getContext('2d', { alpha: false })!
    const g = (this.glow = document.createElement('canvas')); g.width = g.height = 128; const c = g.getContext('2d')!, q = c.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(255,240,243,.75)'); q.addColorStop(0.25, 'rgba(255,215,225,.2)'); q.addColorStop(1, 'rgba(255,200,215,0)'); c.fillStyle = q; c.fillRect(0, 0, 128, 128)
    for (const side of SIDES) for (const band of BANDS) this.zs.set(`${side}|${band}`, { side, band, n: 0, made: 0, h: 0, p: 0, ...zoneAt(side, band), sx: 0, sy: 0, by: 0 })
  }
  size() { const b = this.cv.getBoundingClientRect(); if (!b.width) return; this.oy = Math.max(0, (this.cv.parentElement?.getBoundingClientRect().top ?? 0) - b.top); this.W = b.width; this.H = b.height; this.dpr = Math.min(2, devicePixelRatio || 1); this.cv.width = b.width * this.dpr; this.cv.height = b.height * this.dpr; this.dirty = true }
  /** Alto de la barra de estado en la app instalada: la escena baja con el texto */
  oy = 0
  get cy() { return this.cam.o * this.H + this.oy * 0.7 }
  get F() { return this.cam.f * Math.min(this.W, 480) * Math.max(0.74, Math.min(1, this.H / 800)) }
  /** Las columnas crecen o bajan hasta el valor nuevo cuando cambia un filtro */
  zones(zones: Map<string, Cell>, min: number, quick: boolean) {
    const from = new Map([...this.zs].map(([k, z]) => [k, { h: z.h, p: z.p }]))
    const to = new Map([...this.zs.keys()].map((k) => { const c = zones.get(k); return [k, { p: c?.n ? pct(c) : 0, h: !c?.n ? 0 : c.n < min ? 0.25 : Math.max(0.4, pct(c) * 15) }] }))
    for (const [k, z] of this.zs) { const c = zones.get(k); z.n = c?.n ?? 0; z.made = c?.made ?? 0 }
    this.zt?.stop(); this.zt = animate(0, 1, { ...(quick ? { duration: 0 } : { type: 'spring', stiffness: 130, damping: 17 }), onUpdate: (t: number) => { for (const [k, z] of this.zs) { z.h = Math.max(0, lerp(from.get(k)!.h, to.get(k)!.h, t)); z.p = Math.max(0, Math.min(1, lerp(from.get(k)!.p, to.get(k)!.p, t))) } this.dirty = true } })
  }
  setPitch(p: Pitch) { this.w = p.width; this.half = p.length / 2; this.gap = p.postGap / 2 }
  /** De metros desde el lateral a la x de la escena */
  X(x: number) { return x - this.w / 2 + 35 }

  /* Girar la cámara con el dedo alrededor de la cancha */
  orb = { yaw: 0, pit: 0.5, d: 80, t: [35, 14, 4] as V3, on: false }; vy = 0
  grab() { const d = sub(this.cam.p, this.cam.t), l = Math.hypot(...d); this.orb = { yaw: Math.atan2(d[0], d[1]), pit: Math.asin(d[2] / l), d: l, t: [...this.cam.t], on: true }; this.vy = 0 }
  turn(dx: number, dy: number) { this.vy = -dx * 0.0075; this.orb.yaw += this.vy; this.orb.pit = Math.max(0.09, Math.min(1.4, this.orb.pit + dy * 0.006)); this.orbit() }
  pinch(k: number) { this.orb.d = Math.max(26, Math.min(105, this.orb.d / k)); this.orbit() }
  spin() { if (Math.abs(this.vy) < 0.0006) return false; this.orb.yaw += this.vy; this.vy *= 0.94; this.orbit(); return true }
  orbit() {
    const { yaw, pit, d, t } = this.orb, h = d * Math.cos(pit), sx = Math.sin(yaw) * h, sy = Math.cos(yaw) * h
    // la cámara no sale del estadio: se acerca lo justo para quedar adentro
    let k = 1; if (sx > 0) k = Math.min(k, (X1 - 4 - t[0]) / sx); else if (sx < 0) k = Math.min(k, (X0 + 4 - t[0]) / sx); if (sy > 0) k = Math.min(k, (Y1 - 4 - t[1]) / sy); else if (sy < 0) k = Math.min(k, (Y0 + 4 - t[1]) / sy)
    this.cam = { ...this.cam, p: [t[0] + sx * k, t[1] + sy * k, Math.max(2, t[2] + d * Math.sin(pit))], t }; this.dirty = true
  }
  basis() { this.f = norm(sub(this.cam.t, this.cam.p)); this.r = norm(cross([0, 0, 1], this.f)); this.u = cross(this.f, this.r) }
  view(p: V3): V3 { const d = sub(p, this.cam.p); return [dot(d, this.r), dot(d, this.u), dot(d, this.f)] }
  scr(v: V3): [number, number] { return [this.W / 2 + (this.F * v[0]) / v[2], this.cy - (this.F * v[1]) / v[2]] }
  at(p: V3) { return this.scr(this.view(p)) }
  ground(sx: number, sy: number) { this.basis(); const a = (sx - this.W / 2) / this.F, b = (this.cy - sy) / this.F; const d = [0, 1, 2].map((i) => this.f[i] + this.r[i] * a + this.u[i] * b) as V3; if (d[2] >= 0) return null; const t = -this.cam.p[2] / d[2]; return { x: this.cam.p[0] + d[0] * t, y: this.cam.p[1] + d[1] * t } }
  zoneHit(x: number, y: number) { let best: Z | null = null, bd = 1e9; for (const z of this.zs.values()) { if (!z.n || Math.abs(x - z.sx) > 24 || y < z.sy - 16 || y > z.by + 14) continue; const d = -z.y + Math.abs(x - z.sx) * 0.1; if (d < bd) { bd = d; best = z } } return best ? `${best.side}|${best.band}` : null }
  markHit(x: number, y: number) { let b: Kick | null = null, bd = 24; for (const k of this.data.ks) { const [a, c] = this.at([this.X(k.x), k.y, 0]), d = Math.hypot(a - x, c - y); if (d < bd) { bd = d; b = k } } return b }
  poly(ps: V3[], fill?: string, stroke?: string, w = 1) {
    const vs = ps.map((p) => this.view(p)), N = 0.5, o: V3[] = []
    vs.forEach((a, i) => { const b = vs[(i + 1) % vs.length]; if (a[2] > N) o.push(a); if (a[2] > N !== b[2] > N) { const t = (N - a[2]) / (b[2] - a[2]); o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), N]) } })
    if (o.length < 3) return
    const c = this.ctx; c.beginPath(); o.forEach((v, i) => { const [x, y] = this.scr(v); i ? c.lineTo(x, y) : c.moveTo(x, y) }); c.closePath()
    if (fill) { c.fillStyle = fill; c.fill() } if (stroke) { c.strokeStyle = stroke; c.lineWidth = w; c.stroke() }
  }
  line(a: V3, b: V3, col: string, w: number, cap: CanvasLineCap = 'butt') {
    let p = this.view(a), q = this.view(b); const N = 0.5
    if (p[2] < N && q[2] < N) return
    if (p[2] < N || q[2] < N) { const t = (N - p[2]) / (q[2] - p[2]); const k: V3 = [lerp(p[0], q[0], t), lerp(p[1], q[1], t), N]; p[2] < N ? (p = k) : (q = k) }
    const c = this.ctx, [x1, y1] = this.scr(p), [x2, y2] = this.scr(q)
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = col; c.lineCap = cap; c.lineWidth = Math.max(0.8, Math.min(14, (w * this.F) / ((p[2] + q[2]) / 2))); c.stroke()
  }
  /** La H del club: bordó, negro y blanco, con un filo claro para que el negro se vea de noche */
  posts() {
    const c = this.ctx, v = this.view([35, 0, 3]); if (v[2] < 1) return
    const m = this.F / v[2], minW = Math.max(1, 3.4 / m / 0.42), rim = 1.3 / m // nunca más finos que 3,4 px
    const wd = (z: number) => lerp(0.27, 0.17, z / TOP) * minW
    const R = [this.r[0], this.r[1], 0] as V3, q = (x: number, a: number, b: number, e: number): V3[] => [[x - R[0] * (wd(a) + e), -R[1] * (wd(a) + e), a], [x + R[0] * (wd(a) + e), R[1] * (wd(a) + e), a], [x + R[0] * (wd(b) + e), R[1] * (wd(b) + e), b], [x - R[0] * (wd(b) + e), -R[1] * (wd(b) + e), b]]
    const bar = 0.2 * Math.min(minW, 3), rimC = 'rgba(255,236,240,.85)'
    for (const x of [(35 - this.gap), (35 + this.gap)]) this.poly(q(x, 0, TOP + rim, rim), rimC)
    this.poly([[(35 - this.gap), 0, 3 - bar * 1.5 - rim], [(35 + this.gap), 0, 3 - bar * 1.5 - rim], [(35 + this.gap), 0, 3 + bar * 1.5 + rim], [(35 - this.gap), 0, 3 + bar * 1.5 + rim]], rimC)
    ;[BL, NE, BO].forEach((col, i) => { const a = 3 + (i - 1.5) * bar; this.poly([[(35 - this.gap), 0, a], [(35 + this.gap), 0, a], [(35 + this.gap), 0, a + bar], [(35 - this.gap), 0, a + bar]], col) })
    for (const x of [(35 - this.gap), (35 + this.gap)]) for (const [a, b, col] of SEG) this.poly(q(x, a, b, 0), col)
    c.globalAlpha = 1
  }
  draw() {
    const c = this.ctx, { W, H } = this; this.basis(); c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    const l = Math.hypot(this.f[0], this.f[1]) || 1, hz = this.at([this.cam.p[0] + (this.f[0] / l) * 500, this.cam.p[1] + (this.f[1] / l) * 500, 0])[1]
    const g = c.createLinearGradient(0, Math.min(0, hz - 400), 0, Math.max(40, hz)); this.luz.cielo.forEach((k, i) => g.addColorStop([0, 0.6, 1][i], k))
    c.fillStyle = g; c.fillRect(0, 0, W, H)
    const sc = c.createLinearGradient(0, this.oy, 0, 230 + this.oy); sc.addColorStop(0, 'rgba(18,6,10,.62)'); sc.addColorStop(0.55, 'rgba(18,6,10,.45)'); sc.addColorStop(1, 'rgba(18,6,10,0)'); c.fillStyle = sc; c.fillRect(0, 0, W, 230 + this.oy)
    for (const st of STANDS) {
      if (st.q.every((p) => this.view(p)[2] < 1)) continue
      this.poly(st.q, '#14080c')
      for (const k of st.dots) { const v = this.view(k.p); if (v[2] < 1) continue; const [sx, sy] = this.scr(v); if (sx < 0 || sx > W || sy < 0 || sy > H) continue; c.fillStyle = k.c; const z = Math.min(5, (this.F * 0.42) / v[2]); c.fillRect(sx, sy, z, z) }
    }
    // Los focos no se dibujan donde va el texto de arriba
    for (const t of TOWERS) { const v = this.view(t); if (v[2] < 8) continue; const [sx, sy] = this.scr(v), R = 60 + this.flash * 90, ver = this.guia > 0 ? 1 : Math.max(0, Math.min(1, ((sy - this.oy) / H - 0.19) / 0.05)); if (!ver) continue; c.globalAlpha = ver; this.line([t[0], t[1], 0], [t[0], t[1], 24], '#241016', 0.5); c.globalAlpha = ver * Math.min(1, this.luz.torres + this.flash); c.drawImage(this.glow, sx - R, sy - R, 2 * R, 2 * R); c.globalAlpha = ver; c.fillStyle = '#fff'; for (let i = -2; i < 3; i++) c.fillRect(sx + i * 5 - 1.5, sy - 2, 3.5, 3.5); c.globalAlpha = 1 }
    this.poly([[X0, Y0, 0], [X1, Y0, 0], [X1, Y1, 0], [X0, Y1, 0]], '#16070c')
    const a = 35 - this.w / 2, b = 35 + this.w / 2, h = this.half, end = 2 * h
    for (let y = -6, i = 0; y < end; y += 7, i++) this.poly([[a, y, 0], [b, y, 0], [b, Math.min(end, y + 7), 0], [a, Math.min(end, y + 7), 0]], this.luz.pasto[i % 2])
    if (this.heat > 0) this.pintarZonas()
    const L = 'rgba(255,255,255,.62)', D = 'rgba(255,255,255,.3)'
    for (const y of [-6, 0, 22, h, end - 22, end]) this.line([a, y, 0], [b, y, 0], L, 0.22)
    for (const x of [a, b]) this.line([x, -6, 0], [x, end, 0], L, 0.22)
    for (const y of [5, h - 10]) for (let x = a; x < b; x += 3) this.line([x, y, 0], [x + 1.5, y, 0], D, 0.18)
    for (const x of [a + 5, a + 15, b - 15, b - 5]) for (let y = 5; y < h + 10; y += 3) this.line([x, y, 0], [x, y + 1.5, 0], D, 0.18)
    if (this.flash > 0) this.poly([[(35 - this.gap), 0, 3], [(35 + this.gap), 0, 3], [(35 + this.gap), 0, TOP], [(35 - this.gap), 0, TOP]], `rgba(255,255,255,${this.flash * 0.45})`)
    const atras = !!this.ball && this.ball.p[1] < -0.05 // ya pasó: los palos la tapan
    if (this.tee) { const [x, y, z] = this.tee; this.poly([[x - 0.17, y, 0], [x + 0.17, y, 0], [x + 0.09, y, z], [x - 0.09, y, z]], '#e9e3e4') }
    if (this.guia > 0) for (const k of [-1, 1]) this.line([35 + k * this.gap, 0, TOP], [35 + k * this.gap, 0, TOP + 14], `rgba(255,255,255,${0.16 * this.guia})`, 0.08)
    if (atras) this.pelotaYEstela()
    const behind = this.cam.p[1] < 0 // desde atrás de los palos, la H va por delante de todo
    if (!behind) this.posts()
    if (this.heat > 0) this.rotularZonas()
    if (this.arcs > 0) this.drawArcs()
    if (this.rise > 0) this.drawZones()
    if (behind) this.posts()
    if (this.marks > 0) this.drawMarks()
    if (!atras) this.pelotaYEstela()
    if (this.paso) this.drawPaso(this.paso)
    const v = c.createLinearGradient(0, H * 0.45, 0, H); v.addColorStop(0, 'rgba(8,5,6,0)'); v.addColorStop(1, 'rgba(8,5,6,.92)'); c.fillStyle = v; c.fillRect(0, H * 0.45, W, H)
  }
  drawArcs() {
    const c = this.ctx, all = this.data.eks.slice(-MAX_ARCS), n = all.length
    all.forEach((k, i) => {
      if (this.arcSet !== 'todas' && (this.arcSet === 'adentro') !== k.good) return
      const pr = Math.max(0, Math.min(1, this.arcs * 1.8 - (i / n) * 0.8)); if (pr <= 0) return
      const e = endOf(k.result, (((i + 1) * 0.618) % 1) * 2 - 1), q = { x: 35 + k.dx, y: k.y }, col = k.good ? 'rgba(255,255,255,.62)' : 'rgba(255,120,152,.9)'
      c.beginPath(); let on = false
      for (let j = 0; j <= 14; j++) { const v = this.view(flight(q, e, (j / 14) * pr)); if (v[2] < 1) continue; const [x, y] = this.scr(v); on ? c.lineTo(x, y) : c.moveTo(x, y); on = true }
      c.strokeStyle = col; c.lineWidth = 1.25; c.lineJoin = 'round'; c.stroke()
      const v = this.view([q.x, q.y, 0]); if (v[2] > 1) { const [x, y] = this.scr(v); c.fillStyle = k.good ? '#fff' : '#ff7898'; c.beginPath(); c.arc(x, y, 2.6, 0, 7); c.fill() }
    })
  }
  /** Mismo color en las barras y en el mapa: bordó si entran pocas, blanco si entran todas */
  tono(z: Z) { return z.n < this.data.min ? '#2a1218' : z.p < 0.5 ? mix('#5a1428', '#b2355a', z.p / 0.5) : mix('#b2355a', '#ffffff', (z.p - 0.5) / 0.5) }
  /** Hasta dónde llega el mapa, en metros desde la línea de try */
  get fondo() { return Math.min(this.half + 12, 62) }
  /** Borde de una zona sobre el pasto, recortado a la cancha */
  sector(side: Side, band: Band, t: number): V3[] {
    const [a1, a2] = SIDE_RANGE[side], [r1, r] = BAND_RANGE[band], r2 = lerp(r1, Math.min(r, 80), t), N = 14
    const P = (i: number, r: number): V3 => { const g = (lerp(a1, a2, i / N) * Math.PI) / 180; return [35 + r * Math.sin(g), r * Math.cos(g), 0] }
    let ps: V3[] = []
    for (let i = 0; i <= N; i++) ps.push(P(i, r2))
    if (r1) for (let i = N; i >= 0; i--) ps.push(P(i, r1)); else ps.push([35, 0, 0])
    for (const [j, lim, s] of [[0, 35 - this.w / 2, 1], [0, 35 + this.w / 2, -1], [1, this.fondo, -1]] as const) {
      const o: V3[] = [], d = (p: V3) => (p[j] - lim) * s
      ps.forEach((p, i) => { const q = ps[(i + 1) % ps.length], x = d(p), y = d(q); if (x >= 0) o.push(p); if (x >= 0 !== y >= 0) { const k = x / (x - y); o.push([lerp(p[0], q[0], k), lerp(p[1], q[1], k), 0]) } })
      ps = o
    }
    return ps
  }
  /** Mapa de calor pintado en el pasto: se abre desde los palos */
  pintarZonas() {
    const c = this.ctx, t = this.heat
    for (const z of this.zs.values()) {
      if (!z.n) continue
      const off = this.sel && this.sel !== `${z.side}|${z.band}`, ps = this.sector(z.side, z.band, Math.max(0, Math.min(1, t * 2 - BANDS.indexOf(z.band) * 0.33)))
      if (ps.length < 3) continue
      c.globalAlpha = 0.94; this.poly(ps, off ? mix(this.tono(z), '#1a060c', 0.55) : this.tono(z)); c.globalAlpha = 1
    }
    c.lineJoin = 'round'
    for (const side of SIDES) for (const band of BANDS) this.poly(this.sector(side, band, 1), undefined, `rgba(20,6,11,${0.9 * t})`, 2.4)
    if (this.sel) { const [s, b] = this.sel.split('|') as [Side, Band]; this.poly(this.sector(s, b, 1), undefined, '#fff', 2.5) }
  }
  rotularZonas() {
    const c = this.ctx, k = Math.max(0, Math.min(1, this.heat * 2 - 1))
    if (this.dots) for (const e of this.data.eks) {
      const [x, y] = this.at([35 + e.dx, e.y, 0]); c.globalAlpha = k; c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fillStyle = e.good ? '#fff' : '#12060a'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = e.good ? '#12060a' : '#ffabc0'; c.stroke()
    }
    c.font = "700 15px 'Barlow Condensed'"; c.textAlign = 'center'; c.lineJoin = 'round'
    for (const z of this.zs.values()) {
      if (!z.n) continue
      const few = z.n < this.data.min, off = this.sel && this.sel !== `${z.side}|${z.band}`, [x, y] = this.at(z.band === '40+' && z.side.endsWith('abierta') ? [35 + (z.side === 'izq_abierta' ? -29 : 29), 39, 0] : [z.x, z.y, 0]), s = this.label === 'pct' ? Math.round((z.made / z.n) * 100) + '%' : `${z.made}/${z.n}`, osc = !few && !off && z.p > 0.58
      c.globalAlpha = k * (few || off ? 0.75 : 1); if (this.dots) { c.lineWidth = 4; c.strokeStyle = osc ? '#fff' : '#1a060c'; c.strokeText(s, x, y + 5) } c.fillStyle = osc ? '#1f060c' : '#fff'; c.fillText(s, x, y + 5)
    }
    c.globalAlpha = 1
  }
  /** Zona del mapa que está bajo el dedo */
  mapaHit(sx: number, sy: number) {
    const g = this.ground(sx, sy); if (!g || g.y < 0 || g.y > this.fondo || Math.abs(g.x - 35) > this.w / 2) return null
    const id = `${sideOf((Math.atan2(g.x - 35, Math.max(g.y, 0.01)) * 180) / Math.PI)}|${bandOf(Math.hypot(g.x - 35, g.y))}`
    return this.zs.get(id)?.n ? id : null
  }
  drawZones() {
    const c = this.ctx, min = this.data.min, a = 3.1
    const zs = [...this.zs.values()].filter((z) => z.n || z.h > 0.02).sort((p, q) => dot([q.x, q.y, 0], this.f) - dot([p.x, p.y, 0], this.f))
    const lab: (() => void)[] = []
    zs.forEach((z, i) => {
      const few = z.n < min, t = Math.max(0, Math.min(1.12, this.rise * 1.6 - i * 0.035)), h = z.h * t, key = `${z.side}|${z.band}`, off = this.sel && this.sel !== key, { x, y } = z
      let top = this.tono(z)
      if (off) top = mix(top, '#1a060c', 0.55)
      const L = this.cam.p[0] < x ? x - a : x + a
      this.poly([[L, y - a, 0], [L, y + a, 0], [L, y + a, h], [L, y - a, h]], mix(top, '#1a060c', 0.5))
      const N = this.cam.p[1] < y ? y - a : y + a
      this.poly([[x - a, N, 0], [x + a, N, 0], [x + a, N, h], [x - a, N, h]], mix(top, '#1a060c', 0.28))
      this.poly([[x - a, y - a, h], [x + a, y - a, h], [x + a, y + a, h], [x - a, y + a, h]], top, this.sel === key ? '#fff' : undefined, 2)
      const [sx, sy] = this.at([x, y, h]); z.sx = sx; z.sy = sy; z.by = this.at([x, y + a, 0])[1]
      if (z.n) lab.push(() => { c.globalAlpha = Math.max(0, Math.min(1, t * 2 - 1)) * (few || off ? 0.65 : 1); c.fillStyle = !few && !off && z.p > 0.58 ? '#1f060c' : '#fff'; c.fillText(this.label === 'pct' ? Math.round((z.made / z.n) * 100) + '%' : `${z.made}/${z.n}`, sx, sy + 4); c.globalAlpha = 1 })
      c.font = "700 13.5px 'Barlow Condensed'"; c.textAlign = 'center'; lab.pop()?.()
    })
  }
  drawMarks() {
    const c = this.ctx; c.globalAlpha = this.marks
    for (const k of this.data.ks) {
      if (this.hide === k.id) continue
      const [x, y] = this.at([this.X(k.x), k.y, 0]); c.beginPath(); c.arc(x, y, 5.5, 0, 7)
      if (k.result === 'adentro') { c.fillStyle = '#fff'; c.fill() } else { c.fillStyle = '#0c0608'; c.fill(); c.strokeStyle = '#ffabc0'; c.lineWidth = 2; c.stroke(); c.beginPath(); c.moveTo(x - 2.2, y - 2.2); c.lineTo(x + 2.2, y + 2.2); c.moveTo(x + 2.2, y - 2.2); c.lineTo(x - 2.2, y + 2.2); c.stroke() }
      if (this.edit) { c.setLineDash([3, 3]); c.strokeStyle = '#fff'; c.lineWidth = 1.3; c.beginPath(); c.arc(x, y, 11, 0, 7); c.stroke(); c.setLineDash([]) }
    }
    if (this.tryX != null) { const tx = this.X(this.tryX); this.line([tx, 0, 0], [tx, 62, 0], '#fff', 0.3); const [x, y] = this.at([tx, 0, 0]); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(x, y, 8, 5, 0, 0, 7); c.fill() }
    const q = this.pend
    if (q) { // el círculo se cierra sobre el punto y la línea sale hacia los palos
      const qx = this.X(q.x), t = this.ret, [x, y] = this.at([qx, q.y, 0]), k = Math.max(0, Math.min(1, t))
      this.poly([[qx, q.y, 0], [(35 - this.gap), 0, 3], [(35 + this.gap), 0, 3]], `rgba(255,255,255,${0.22 * k})`)
      this.line([qx, q.y, 0], [lerp(qx, 35, k), lerp(q.y, 0, k), 3 * k], '#fff', 0.24)
      c.strokeStyle = '#fff'; c.lineWidth = 2.6; c.globalAlpha = this.marks * k; c.beginPath(); c.arc(x, y, Math.max(6, lerp(46, 15, t)), 0, 7); c.stroke(); c.globalAlpha = this.marks; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill()
    }
    c.globalAlpha = 1
  }
  pelotaYEstela() {
    const c = this.ctx
    for (const { p, e } of this.pasto) for (let i = 0; i < 9; i++) {
      const a = i * 2.4, k = 1 - (1 - e) ** 2, [x, y] = this.at([p[0] + Math.cos(a) * k * (0.5 + (i % 3) * 0.35), p[1] + Math.sin(a) * k * 0.7, Math.max(0, (0.5 + (i % 4) * 0.35) * 4 * e * (1 - e))])
      c.fillStyle = `rgba(214,170,182,${0.75 * (1 - e)})`; c.beginPath(); c.arc(x, y, 1.2 + (i % 3) * 0.7, 0, 7); c.fill()
    }
    const n = this.trail.length
    for (let i = 1; i < n; i++) this.line(this.trail[i - 1], this.trail[i], `rgba(255,255,255,${(i / n) ** 2 * 0.42})`, 0.26 * (i / n))
    if (this.ball) this.drawBall(this.ball)
  }
  /** Deja marcado por dónde pasó, pegó o picó, y cuánto le faltó */
  drawPaso({ p, r, a }: { p: V3; r: Result; a: number }) {
    const c = this.ctx, bien = r === 'adentro', col = bien ? '#fff' : '#ff6f93', v = this.view(p); if (v[2] < 1 || a <= 0) return
    const [x, y] = this.scr(v), R = lerp(46, 17, Math.min(1, a))
    c.globalAlpha = Math.min(1, a * 1.4); c.strokeStyle = col; c.lineWidth = 3
    const suelo = r === 'corta', to: V3 | null = suelo ? [p[0], 0, 0] : r === 'izquierda' ? [35 - this.gap, 0, p[2]] : r === 'derecha' ? [35 + this.gap, 0, p[2]] : r === 'otro' ? [p[0], 0, 3] : null
    if (to) { const [tx, ty] = this.at(to); c.setLineDash([7, 6]); c.lineWidth = 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(lerp(x, tx, Math.min(1, a)), lerp(y, ty, Math.min(1, a))); c.stroke(); c.setLineDash([]); c.lineWidth = 3 }
    c.beginPath(); c.ellipse(x, y, R, suelo ? R * 0.42 : R, 0, 0, 7); c.stroke(); c.globalAlpha = 1
  }
  drawBall(b: { p: V3; r: number }) {
    const c = this.ctx, v = this.view(b.p); if (v[2] < 0.5) return
    const [x, y] = this.scr(v), z = Math.max(15, Math.min(80, (this.F * 0.5) / v[2])), s = this.view([b.p[0], b.p[1], 0])
    if (s[2] > 0.5) { const [gx, gy] = this.scr(s); const alto = Math.max(0, b.p[2]), sz = z * (0.75 + alto * 0.05); c.fillStyle = `rgba(0,0,0,${Math.max(0.16, 0.55 - alto * 0.04)})`; c.beginPath(); c.ellipse(gx, gy, sz, sz * 0.24, 0, 0, 7); c.fill() }
    c.imageSmoothingQuality = 'high'; const k = z * LADO; c.drawImage(pelota(b.r), x - k / 2, y - k / 2, k, k)
  }
}
