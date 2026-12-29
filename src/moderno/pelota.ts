/** La pelota: blanca, con las franjas verde y azul y las letras negras de las Gilbert de la URBA.
 *  Es un elipsoide de verdad, dibujado una sola vez por posición y guardado, así el vuelo no pesa. */
const N = 48 // posiciones de una vuelta completa
const R = 132 // medio largo de cada dibujo, en píxeles
const S = R * 2 + 4
const B = 0.61 // ancho sobre largo
const VERDE = [38, 222, 62]
const AZUL = [24, 27, 66]
const BLANCO = [246, 246, 243]
const PW = 512
const PH = 256
const frames: (HTMLCanvasElement | undefined)[] = []
let paneles: Uint8ClampedArray[] | null = null

/** Lo impreso en cada gajo: x va a lo largo de la pelota, y a lo ancho */
function panel(marca: boolean) {
  const c = document.createElement('canvas')
  c.width = PW
  c.height = PH
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.lineCap = 'round'
  if (marca) {
    g.fillStyle = g.strokeStyle = '#111'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = "900 100px Superclarendon, Rockwell, 'Roboto Slab', Georgia, serif"
    g.fillText('GILBERT', PW / 2, 148, 350)
    g.lineWidth = 7
    for (const s of [-1, 1]) {
      g.beginPath()
      g.moveTo(PW / 2 + s * 44, 44)
      g.quadraticCurveTo(PW / 2 - s * 24, 68, PW / 2 + s * 44, 92)
      g.stroke()
    }
    g.lineWidth = 6
    g.beginPath()
    g.moveTo(96, 204)
    g.quadraticCurveTo(PW / 2, 220, PW - 96, 204)
    g.stroke()
  } else {
    g.strokeStyle = '#a5a9ad'
    for (const s of [-1, 1])
      for (const [w, k] of [[9, 0], [5, 20]]) {
        g.lineWidth = w
        g.beginPath()
        g.moveTo(PW / 2 + s * 70, 74 + k)
        g.quadraticCurveTo(PW / 2 + s * (200 - k), 78 + k, PW / 2 + s * (176 - k), 160)
        g.stroke()
      }
  }
  return g.getImageData(0, 0, PW, PH).data
}

/** Color del punto: t a lo largo (-1 a 1), a es el ángulo alrededor */
function color(t: number, a: number, rad: number): number[] {
  const q = Math.PI / 2
  const u = a / q + 0.5
  const i = Math.floor(u)
  const f = u - i // 0 a 1 dentro del gajo
  const lat = (f - 0.5) * q * rad
  const d = (0.5 - Math.abs(f - 0.5)) * q * rad // distancia a la costura
  const marca = (((i % 4) + 4) % 4) % 2 === 0
  const tip = Math.abs(t)
  if (d < 0.008) return [20, 24, 40]
  const borde = 0.075 + 0.05 * tip * tip
  if (tip > 0.95 || d < borde) {
    // Cerca de las puntas el verde y el azul se mezclan en cortes
    const corte = tip > 0.6 && Math.sin(t * 46 + (f < 0.5 ? 1 : -1) * d * 26) > 0.35
    return marca !== corte ? VERDE : AZUL
  }
  const x = Math.round((t * 0.5 + 0.5) * PW)
  const y = Math.round((lat / 0.96 + 0.5) * PH)
  if (x < 0 || y < 0 || x >= PW || y >= PH) return BLANCO
  const p = paneles![marca ? 0 : 1]
  const o = (y * PW + x) * 4
  const k = p[o + 3] / 255
  return k ? BLANCO.map((b, j) => b + (p[o + j] - b) * k) : BLANCO
}

function dibujar(n: number) {
  const c = document.createElement('canvas')
  c.width = c.height = S
  const g = c.getContext('2d')!
  const im = g.createImageData(S, S)
  paneles ??= [panel(true), panel(false)]
  // Ejes de la pelota: el largo (l) da la vuelta hacia adelante, apenas inclinado
  const th = (n / N) * Math.PI * 2
  const [ci, si, ct, st] = [Math.cos(0.42), Math.sin(0.42), Math.cos(th), Math.sin(th)]
  const l = [si, ci * ct, ci * st]
  const m = [ci, -si * ct, -si * st]
  const k = [0, -st, ct] // hacia quien mira
  // x² + y² + z² - (1 - 1/B²)... con el largo en 1 y el ancho en B
  const e = 1 / (B * B) - 1
  for (let py = 0; py < S; py++)
    for (let px = 0; px < S; px++) {
      const x = (px - S / 2 + 0.5) / R
      const y = -(py - S / 2 + 0.5) / R
      // |p|²/B² - e (p·l)² = 1, se busca z
      const pl = x * l[0] + y * l[1]
      const A = 1 / (B * B) - e * l[2] * l[2]
      const H = -e * pl * l[2]
      const C = (x * x + y * y) / (B * B) - e * pl * pl - 1
      const D = H * H - A * C
      if (D <= 0) continue
      const z = (-H + Math.sqrt(D)) / A
      const t = pl + z * l[2]
      const pm = x * m[0] + y * m[1] + z * m[2]
      const pk = y * k[1] + z * k[2]
      const col = color(Math.max(-1, Math.min(1, t)), Math.atan2(pm, pk), Math.hypot(pm, pk))
      const nx = x / (B * B) - e * t * l[0]
      const ny = y / (B * B) - e * t * l[1]
      const nz = z / (B * B) - e * t * l[2]
      const nl = Math.hypot(nx, ny, nz)
      const luz = 0.5 + 0.56 * Math.max(0, (-0.42 * nx + 0.66 * ny + 0.62 * nz) / nl)
      const o = (py * S + px) * 4
      for (let j = 0; j < 3; j++) im.data[o + j] = col[j] * luz
      im.data[o + 3] = Math.min(1, (nz / nl) * 7) * 255
    }
  g.putImageData(im, 0, 0)
  return c
}

/** Dibujo de la pelota para un giro dado, en radianes */
export function pelota(r: number) {
  const n = ((Math.round((r / (Math.PI * 2)) * N) % N) + N) % N
  return (frames[n] ??= dibujar(n))
}
export const LADO = S / R

/** Prepara todas las posiciones de a una, sin trabar la pantalla */
export function prepararPelota() {
  let n = 0
  let id = 0
  const paso = () => {
    if (n >= N) return
    frames[n] ??= dibujar(n)
    n++
    id = window.setTimeout(paso, 24)
  }
  id = window.setTimeout(paso, 600)
  return () => clearTimeout(id)
}
