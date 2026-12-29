import type { Result } from '../types'
import { lerp, type Cam, type V3 } from './scene'

/* La cinemática de una patada. Primero se simula la pelota (gravedad, freno del aire, giro y piques)
   y después se filma: a velocidad real, con un momento en cámara lenta cuando llega a los palos.
   El recorrido es ilustrativo: se conocen el lugar y el resultado, no la trayectoria exacta. */
const G = 9.81
const AIRE = 0.011 // freno del aire de una pelota de rugby girando, por metro
const DT = 1 / 240
const PISO = 0.2
const PREVIA = 0.8 // la cámara baja hasta la pelota antes del golpe
export const FPS = 60

export interface Cuadro { p: V3; r: number; cam: Cam; t: number }
export interface Vuelo {
  cuadros: Cuadro[]
  golpe: number // cuadro en que sale la pelota
  llega: number // cuadro en que cruza, pega o pica
  marca: V3 // por dónde pasó
  piques: { p: V3; t: number }[]
}
const suave = (t: number) => { const x = Math.max(0, Math.min(1, t)); return x * x * (3 - 2 * x) }

function paso(p: V3, v: V3) {
  const k = AIRE * Math.hypot(...v)
  v[0] -= k * v[0] * DT
  v[1] -= k * v[1] * DT
  v[2] -= (G + k * v[2]) * DT
  for (let i = 0; i < 3; i++) p[i] += v[i] * DT
}

/** Velocidad de salida para pasar por `to` a los T segundos, con el aire incluido */
function salida(from: V3, to: V3, T: number): V3 {
  const v: V3 = [(to[0] - from[0]) / T, (to[1] - from[1]) / T, (to[2] - from[2]) / T + (G * T) / 2]
  for (let n = 0; n < 9; n++) {
    const p: V3 = [...from]
    const w: V3 = [...v]
    for (let t = 0; t < T; t += DT) paso(p, w)
    for (let i = 0; i < 3; i++) v[i] += (to[i] - p[i]) / T
  }
  return v
}

export function filmar(q: { x: number; y: number }, res: Result, gap: number, azar: number): Vuelo {
  const D = Math.hypot(q.x - 35, q.y)
  const u = [(q.x - 35) / D, q.y / D] // de los palos hacia la patada
  const s = azar * 2 - 1
  const lado = s < 0 ? -1 : 1
  const from: V3 = [q.x, q.y, 0.3]
  const corta = Math.max(3.5, D * 0.24)
  const marca: V3 =
    res === 'adentro' ? [35 + s * gap * 0.5, 0, 5.6 + azar * 1.6]
    : res === 'izquierda' ? [35 - gap - 1.3 - azar * 1.2, 0, 6.2]
    : res === 'derecha' ? [35 + gap + 1.3 + azar * 1.2, 0, 6.2]
    : res === 'palo' ? [35 + lado * gap, 0.15, 6.4]
    : res === 'corta' ? [35 + u[0] * corta, u[1] * corta, PISO]
    : [35 + s * 1.2, 0, 1.5]
  const T = (res === 'otro' ? 0.65 : 0.9) + D * (res === 'otro' ? 0.032 : 0.038)
  const fin = T + (res === 'corta' ? 1.35 : res === 'palo' ? 1.15 : 0.95)

  // Simulación
  const v = salida(from, marca, T)
  const p: V3 = [...from]
  const pos: V3[] = [[...p]]
  let r = 0.22
  let giro = 11.5 // casi dos vueltas por segundo, hacia atrás
  const giros = [r]
  const piques: Vuelo['piques'] = [{ p: [q.x, q.y, 0], t: 0 }]
  let choque = false
  for (let t = DT; t < fin + 0.1; t += DT) {
    paso(p, v)
    if (res === 'palo' && !choque && t >= T) {
      choque = true
      v[1] = Math.abs(v[1]) * 0.42
      v[0] = v[0] * 0.3 + lado * 2.6
      v[2] *= 0.35
      giro = -7
    }
    if (p[2] < PISO && v[2] < 0) {
      // Pique de una pelota ovalada: pierde velocidad y sale un poco para cualquier lado
      p[2] = PISO
      if (v[2] < -1.2) piques.push({ p: [p[0], p[1], 0], t })
      v[2] *= -0.46
      v[0] = v[0] * 0.5 + s * 1.4
      v[1] *= 0.42
      giro = -Math.hypot(v[0], v[1]) * 1.5
    }
    if (p[1] < -21) { p[1] = -21; v[1] *= -0.15 }
    r += giro * DT
    pos.push([...p])
    giros.push(r)
  }
  const en = (t: number): { p: V3; r: number } => {
    const i = Math.max(0, Math.min(pos.length - 2, t / DT))
    const a = Math.floor(i)
    const f = i - a
    return { p: pos[a].map((x, j) => lerp(x, pos[a + 1][j], f)) as V3, r: lerp(giros[a], giros[a + 1], f) }
  }

  // Filmación
  const cuadros: Cuadro[] = []
  const lejos = Math.min(17, D + 4.5)
  let mira: V3 | null = null
  let t = -PREVIA
  let golpe = 0
  let llega = 0
  while (t < fin) {
    const { p: b, r: rr } = en(Math.max(0, t))
    const g = suave((t / T) * 0.94)
    const d = lerp(D + 4.5, lejos, g)
    const x = lerp(u[0], u[0] * 0.72, g)
    const n = Math.hypot(x, u[1])
    const cam: V3 = [35 + (x / n) * d, Math.max(6, (u[1] / n) * d), lerp(1.7, 4.4, g)]
    const w = res === 'corta' ? 0.55 : lerp(0.3, 0.26, g)
    const m: V3 = [lerp(35, b[0], res === 'izquierda' || res === 'derecha' ? 0.45 : w), lerp(0, b[1], w), lerp(5.4, b[2], w)]
    mira = mira ? (mira.map((a, i) => lerp(a, m[i], 0.09)) as V3) : m
    cuadros.push({ p: b, r: rr, t, cam: { p: cam, t: mira, f: lerp(1.25, 1.6, g), o: lerp(0.4, res === 'corta' ? 0.3 : 0.44, g) } })
    if (t < 0) golpe = cuadros.length
    if (t < T) llega = cuadros.length
    const lenta = 0.66 * Math.exp(-(((t - T) / 0.17) ** 2))
    t += (1 - lenta) / FPS
  }
  return { cuadros, golpe, llega, marca, piques }
}
