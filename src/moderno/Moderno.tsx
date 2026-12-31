import { useEffect, useMemo, useRef, useState, type PointerEvent as PE, type ReactNode } from 'react'
import { AnimatePresence, LazyMotion, MotionConfig, animate, domMax, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'
import { uid, useStore } from '../store'
import { useNav, type Route, type Tab } from '../ui'
import { applyFilter, useFilter } from '../filter'
import { kickGeometry } from '../geo'
import { kickPoints, sessionPoints, summarize } from '../stats'
import { IBack, IBall, ICheck, IDown, IEdit, IGear, ILeft, IMap, IPlus, IPost, IRepeat, IRight, ITrash, ITry, IUsers, IZoom } from '../icons'
import { KICK_LABEL, TRY_POINTS, RESULT_LABEL, type Kick, type KickType, type Result } from '../types'
import { windText } from '../screens/SessionForm'
import { CAMS, Scene, lerp, luzDe, type ArcSet, type Cam, type V3 } from './scene'
import { FPS, filmar } from './vuelo'
import { prepararPelota } from './pelota'
import { Hoja, Num, Tramo, Seg, SLIDE, SOFT, SP } from './piezas'
import Inicio, { dayOf, titleOf } from './Inicio'
import Analisis, { type Camara, type Vista3 } from './Analisis'
import './moderno.css'

type Punto = { x: number; y: number }
type Escena = 'inicio' | 'analisis' | 'cargar' | 'otra'
const PAGE = {
  initial: (d: number) => ({ x: `${d * 34}%`, opacity: 0 }),
  animate: { x: '0%', opacity: 1 },
  exit: (d: number) => ({ x: `${d * -34}%`, opacity: 0 }),
}
const TABS: { tab: Tab; label: string; icon: JSX.Element }[] = [
  { tab: 'sesiones', label: 'Sesiones', icon: <IBall /> },
  { tab: 'analisis', label: 'Análisis', icon: <IMap /> },
  { tab: 'jugadores', label: 'Perfil', icon: <IUsers /> },
  { tab: 'ajustes', label: 'Ajustes', icon: <IGear /> },
]
const RES: [Result, string, JSX.Element][] = [
  ['adentro', 'Adentro', <ICheck size={28} />],
  ['izquierda', 'Izquierda', <ILeft />],
  ['corta', 'Corta', <IDown />],
  ['derecha', 'Derecha', <IRight />],
]
const WORD: Record<Result, string> = { adentro: 'Adentro', izquierda: 'A la izquierda', derecha: 'A la derecha', corta: 'Corta', palo: 'Al palo', otro: 'Errada' }
/** Número fijo de 0 a 1 para cada patada: siempre se ve igual */
const azarDe = (id: string) => ([...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 997) / 997
const RETICLE = { type: 'spring', stiffness: 320, damping: 24 } as const

/** Modo moderno: una sola cancha 3D de fondo y los paneles encima.
 *  Las pantallas que no cambian (perfil, ajustes, formularios) llegan en `children`. */
export default function Moderno({ route, tab, setTab, children }: { route: Route; tab: Tab; setTab: (t: Tab) => void; children: ReactNode }) {
  return (
    <LazyMotion features={domMax} strict>
      <MotionConfig reducedMotion="user">
        <Cancha route={route} tab={tab} setTab={setTab}>
          {children}
        </Cancha>
      </MotionConfig>
    </LazyMotion>
  )
}

function Cancha({ route, tab, setTab, children }: { route: Route; tab: Tab; setTab: (t: Tab) => void; children: ReactNode }) {
  const { data, dispatch } = useStore()
  const nav = useNav()
  const { filter, setFilter } = useFilter()
  const rm = useReducedMotion()
  const esc: Escena = route.name === 'session' ? 'cargar' : route.name !== 'tabs' ? 'otra' : tab === 'sesiones' ? 'inicio' : tab === 'analisis' ? 'analisis' : 'otra'

  /* Datos */
  const sid = route.name === 'session' ? route.id : null
  const s = data.sessions.find((x) => x.id === sid)
  const ks = useMemo(() => data.kicks.filter((k) => k.sessionId === sid).sort((a, b) => a.createdAt - b.createdAt), [data.kicks, sid])
  const eks = useMemo(() => applyFilter(data, filter), [data, filter])
  const sum = useMemo(() => summarize(eks, filter.minAttempts, data.settings.pointsInFriendlies), [eks, filter.minAttempts, data.settings.pointsInFriendlies])
  const pitch = s?.pitch ?? data.settings.defaultPitch
  const playerId = s?.demo ? s.playerIds[0] ?? '' : data.settings.meId ?? s?.playerIds[0] ?? ''
  const made = ks.filter((k) => k.result === 'adentro').length
  const pts = s ? sessionPoints(s, ks, data.settings.pointsInFriendlies) : null
  const isMatch = !!s && s.type !== 'entrenamiento'

  // La cinemática la prende y apaga el usuario en Ajustes: no depende de "Reducir movimiento"
  const cine = data.settings.cine !== false
  const mapa = data.settings.zonas === 'mapa'

  /* Análisis */
  const [view, setView] = useState<Vista3>('zonas')
  const [arc, setArc] = useState<ArcSet>('todas')
  const [sel, setSel] = useState<string | null>(null)
  const [cam, setCam] = useState<Camara | null>(null)
  const [frac, setFrac] = useState<'pct' | 'frac'>('pct')
  const [turned, setTurned] = useState(false)

  /* Paneles que se corren para dejar ver la cancha */
  const [bajo, setBajo] = useState(false)
  const [alto, setAlto] = useState<0 | 1 | 2>(1)
  const [arrastra, setArrastra] = useState(false)

  /* Carga de patadas */
  const [pend, setPend] = useState<Punto | null>(null)
  const [type, setType] = useState<KickType>('penal')
  const [tee, setTee] = useState(true)
  const [half, setHalf] = useState<'1' | '2'>('1')
  const [tryOn, setTryOn] = useState(false)
  const [tryX, setTryX] = useState<number | null>(null)
  const [ownTry, setOwnTry] = useState(true)
  const [lupa, setLupa] = useState(false)
  const [zoom, setZoom] = useState<Punto | null>(null)
  const [edit, setEdit] = useState(false)
  const [fix, setFix] = useState<Kick | null>(null)
  const [shot, setShot] = useState<Kick | null>(null)
  const [paso, setPaso] = useState(false)
  const [toast, setToast] = useState<Kick | null>(null)

  // Con la fila de "Try mío" abierta la cancha baja un poco, para no tapar el ingoal
  const camCarga: Cam = tryOn && isMatch ? { ...CAMS.cargar, o: CAMS.cargar.o + 0.07 } : CAMS.cargar

  /* Escena */
  const cv = useRef<HTMLCanvasElement>(null)
  const sc = useRef<Scene>()
  const camRun = useRef<{ stop: () => void }>()
  const runs = useRef<Record<string, { stop: () => void }>>({})
  const skip = useRef<() => void>()
  const go = (to: Cam, o: object = { type: 'spring', stiffness: 60, damping: 17 }) => {
    const e = sc.current!
    const a = e.cam
    e.vy = 0
    camRun.current?.stop()
    camRun.current = animate(0, 1, {
      ...(rm ? { duration: 0 } : o),
      onUpdate: (t) => {
        e.cam = { p: a.p.map((x, i) => lerp(x, to.p[i], t)) as V3, t: a.t.map((x, i) => lerp(x, to.t[i], t)) as V3, f: lerp(a.f, to.f, t), o: lerp(a.o, to.o, t) }
        e.dirty = true
      },
    })
  }
  const val = (k: 'rise' | 'heat' | 'arcs' | 'marks' | 'flash' | 'ret', to: number, o: object = {}) => {
    const e = sc.current!
    runs.current[k]?.stop()
    runs.current[k] = animate(e[k], to, { duration: rm ? 0 : 0.5, ...(rm ? {} : o), onUpdate: (x: number) => ((e[k] = x), (e.dirty = true)) })
  }

  useEffect(() => {
    const e = (sc.current = new Scene(cv.current!))
    e.size()
    const ro = new ResizeObserver(() => e.size())
    ro.observe(cv.current!)
    let id = 0
    const tick = () => {
      if (!dragging.current) e.spin()
      if (e.dirty) {
        e.dirty = false
        e.draw()
      }
      id = requestAnimationFrame(tick)
    }
    tick()
    document.fonts?.ready.then(() => (e.dirty = true))
    e.cam = { ...CAMS.inicio, p: [35, 62, 9], t: [35, 0, 6] }
    const listo = prepararPelota()
    const hora = () => document.hidden || ((e.luz = luzDe(new Date())), (e.dirty = true))
    document.addEventListener('visibilitychange', hora)
    return () => {
      listo()
      document.removeEventListener('visibilitychange', hora)
      cancelAnimationFrame(id)
      ro.disconnect()
      camRun.current?.stop()
      Object.values(runs.current).forEach((r) => r.stop())
    }
  }, [])
  useEffect(() => {
    const e = sc.current!
    e.data = { eks, ks, min: filter.minAttempts }
    e.setPitch(pitch)
    Object.assign(e, { dots: filter.showKicks, arcSet: arc, label: frac, sel, pend, tryX: tryOn ? tryX : null, edit, dirty: true })
  })
  useEffect(() => sc.current!.zones(sum.zones, filter.minAttempts, !!rm), [sum]) // eslint-disable-line react-hooks/exhaustive-deps

  // Al salir de una sesión se limpia lo que quedó a medio marcar
  useEffect(() => {
    setPend(null), setZoom(null), setTryX(null), setTryOn(false), setLupa(false), setEdit(false), setFix(null), setToast(null), setSel(null)
    setHalf(ks.some((k) => k.half === 2) ? '2' : '1')
    if (esc !== 'cargar' && skip.current) skip.current()
    setBajo(false), setAlto(1), setArrastra(false)
  }, [esc, sid]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const e = sc.current!
    if (shot) return
    const z = zoom && { x: e.X(zoom.x), y: zoom.y }
    if (esc === 'analisis') go(view === 'zonas' ? CAMS[mapa ? 'mapa' : 'zonas'] : view === 'arcos' ? CAMS[cam ?? 'arcos'] : CAMS.lejos)
    else if (esc === 'cargar' && z) go({ p: [lerp(z.x, 35, 0.15), z.y + 25, 23], t: [z.x, z.y - 3, 0], f: 1, o: 0.42 })
    else go(esc === 'otra' ? CAMS.lejos : esc === 'cargar' ? camCarga : CAMS[esc], esc === 'cargar' ? { type: 'spring', stiffness: 100, damping: 20 } : undefined)
    e.ball = esc === 'inicio' ? { p: [32, 11, 0.5], r: 0.12 } : null
    e.trail = []
  }, [esc, view, zoom, !shot, tryOn && isMatch, mapa]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    val('marks', esc === 'cargar' ? 1 : 0)
    if (esc === 'analisis' && view === 'zonas' && !mapa) val('rise', 1, { duration: 1.3, delay: 0.25, ease: [0.2, 0.9, 0.3, 1] })
    else val('rise', 0, { duration: 0.25 })
    if (esc === 'analisis' && view === 'zonas' && mapa) val('heat', 1, { duration: 1.1, delay: 0.2, ease: 'easeOut' })
    else val('heat', 0, { duration: 0.25 })
  }, [esc, view, mapa]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (esc === 'analisis' && view === 'arcos') {
      sc.current!.arcs = 0
      val('arcs', 1, { duration: 1.7, delay: 0.3, ease: 'easeInOut' })
    } else val('arcs', 0, { duration: 0.25 })
  }, [esc, view, arc, eks]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setSel(null), [filter, view])
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 4500)
    return () => clearTimeout(t)
  }, [toast])

  // Pantalla prendida mientras se cargan patadas
  useEffect(() => {
    if (esc !== 'cargar') return
    let off = false
    let lock: { release: () => Promise<void> } | null = null
    const n = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    n.wakeLock?.request('screen').then((l) => (off ? void l.release() : (lock = l))).catch(() => {})
    return () => {
      off = true
      lock?.release().catch(() => {})
    }
  }, [esc])

  // Cinemática de la patada. Un toque en cualquier lado la saltea: la patada ya está guardada.
  useEffect(() => {
    const k = shot
    if (!k) return
    const e = sc.current!
    const q = { x: e.X(k.x), y: k.y }
    const film = filmar(q, k.result, pitch.postGap / 2, azarDe(k.id))
    const { cuadros, golpe, llega, marca, piques } = film
    const n = cuadros.length - 1
    let dijo = false
    val('marks', 0, { duration: 0.2 })
    e.hide = k.id
    e.tee = k.tee ? [q.x, q.y, 0.12] : null
    camRun.current?.stop()
    const c0 = e.cam
    const poner = (i: number) => {
      const a = Math.min(n, Math.floor(i))
      const c = cuadros[a]
      const d = cuadros[Math.min(n, a + 1)]
      const f = i - a
      const mid = (x: V3, y: V3) => x.map((v, j) => lerp(v, y[j], f)) as V3
      const w = golpe ? Math.min(1, i / (golpe * 0.85)) : 1
      const z = w * w * (3 - 2 * w)
      const cam: Cam = { p: mid(c.cam.p, d.cam.p), t: mid(c.cam.t, d.cam.t), f: lerp(c.cam.f, d.cam.f, f), o: lerp(c.cam.o, d.cam.o, f) }
      e.cam = z < 1 ? { p: c0.p.map((v, j) => lerp(v, cam.p[j], z)) as V3, t: c0.t.map((v, j) => lerp(v, cam.t[j], z)) as V3, f: lerp(c0.f, cam.f, z), o: lerp(c0.o, cam.o, z) } : cam
      const p = mid(c.p, d.p)
      e.ball = { p, r: lerp(c.r, d.r, f) }
      e.trail = a > golpe ? [...cuadros.slice(Math.max(golpe, a - 34), a + 1).map((x) => x.p), p] : []
      const t = lerp(c.t, d.t, f)
      e.pasto = piques.map((x) => ({ p: x.p, e: (t - x.t) / 0.55 })).filter((x) => x.e > 0 && x.e < 1)
      e.guia = z
      if (a > golpe + 18) e.tee = null
      e.paso = i >= llega ? { p: marca, r: k.result, a: (i - llega) / 14 } : null
      if (i >= llega && !dijo) {
        dijo = true
        setPaso(true)
        if (k.result === 'adentro') {
          e.flash = 1
          val('flash', 0, { duration: 1.1 })
        }
      }
      e.dirty = true
    }
    const a = !cine ? null : animate(0, n, { duration: n / FPS, ease: 'linear', onUpdate: poner })
    if (!cine) poner(llega + 14)
    const stopAll = () => {
      a?.stop()
      clearTimeout(over)
      skip.current = undefined
    }
    const end = () => {
      stopAll()
      Object.assign(e, { ball: null, trail: [], hide: null, tee: null, paso: null, pasto: [], guia: 0 })
      setPaso(false)
      setShot(null)
      setToast(k)
      val('marks', 1, { delay: 0.12 })
    }
    const over = window.setTimeout(end, !cine ? 1200 : (n / FPS + 0.35) * 1000)
    skip.current = end
    return stopAll
  }, [shot?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  function record(result: Result) {
    if (!pend || !s || !playerId) return
    const k: Kick = {
      id: uid(),
      sessionId: s.id,
      playerId,
      kickType: type,
      x: pend.x,
      y: pend.y,
      tryX: tryOn && type === 'conversion' ? tryX ?? undefined : undefined,
      ownTry: tryOn && type === 'conversion' && isMatch ? ownTry : undefined,
      result,
      half: isMatch ? (Number(half) as 1 | 2) : undefined,
      tee: type === 'drop' ? undefined : tee,
      createdAt: Date.now(),
    }
    dispatch({ t: 'addKick', k })
    navigator.vibrate?.(15)
    setPend(null)
    setTryX(null)
    setZoom(null)
    setToast(null)
    setShot(k)
  }
  /** Si el punto queda debajo del panel de resultados, sube la cancha */
  const despejar = (p: Punto) => {
    const e = sc.current!
    const y = e.at([e.X(p.x), p.y, 0])[1]
    const tope = e.H - 350
    if (y > tope) go({ ...e.cam, o: e.cam.o - (y - tope) / e.H }, { type: 'spring', stiffness: 140, damping: 22 })
  }
  const volver = () => {
    setPend(null)
    if (!zoom) go(camCarga)
  }
  const aim = () => {
    sc.current!.ret = 0
    val('ret', 1, RETICLE)
  }
  function sameSpot() {
    const k = [...ks].reverse().find((x) => x.playerId === playerId)
    if (!k) return
    setZoom(null)
    if (k.tryX != null && k.kickType === 'conversion') {
      setType('conversion')
      setTryOn(true)
      setTryX(k.tryX)
      if (k.ownTry != null) setOwnTry(k.ownTry)
    }
    aim()
    setPend({ x: k.x, y: k.y })
    despejar({ x: k.x, y: k.y })
  }

  /* Gestos sobre la cancha: marcar, girar la cámara y acercar */
  const dragging = useRef(false)
  const fingers = useRef(new Map<number, Punto>())
  const start = useRef<Punto & { moved: boolean }>({ x: 0, y: 0, moved: false })
  const orbits = esc === 'analisis' && (view === 'arcos' || view === 'zonas')
  const xy = (e: PE) => {
    const b = cv.current!.getBoundingClientRect()
    return { x: e.clientX - b.left, y: e.clientY - b.top }
  }
  // El try sigue al dedo por la línea y se fija recién al soltar
  const tryDrag = useRef(false)
  const moverTry = (p: Punto) => {
    const e = sc.current!
    e.basis()
    const g = e.ground(p.x, e.at([35, 0, 0])[1])
    if (g) setTryX(Math.max(0, Math.min(pitch.width, g.x + pitch.width / 2 - 35)))
  }
  const place = (p: Punto, first: boolean) => {
    const e = sc.current!
    if (edit) return first ? setFix(e.markHit(p.x, p.y)) : undefined
    if (tryDrag.current && !first) return moverTry(p)
    e.basis()
    // Con el try ya fijado, tocar el ingoal (o apenas abajo de la línea) lo vuelve a agarrar
    if (tryOn && first && (tryX == null || p.y < e.at([35, 0, 0])[1] + 10)) {
      tryDrag.current = dragging.current = true
      setPend(null)
      setArrastra(true)
      return moverTry(p)
    }
    const g = e.ground(p.x, p.y)
    if (!g) return
    const D = Math.min(pitch.length / 2 + 12, 62)
    g.x += pitch.width / 2 - 35
    if (first && (g.x < -5 || g.x > pitch.width + 5 || g.y < -8 || g.y > D + 6)) return
    const q = { x: Math.max(0, Math.min(pitch.width, g.x)), y: Math.max(1, Math.min(D, g.y)) }
    if (lupa && !tryOn && !zoom) {
      if (first) setZoom(q)
      return
    }
    if (tryOn) q.x = tryX!
    if (first) aim()
    dragging.current = true
    setArrastra(true)
    setPend(q)
  }
  const down = (e: PE<HTMLCanvasElement>) => {
    const p = xy(e)
    e.currentTarget.setPointerCapture(e.pointerId)
    fingers.current.set(e.pointerId, p)
    start.current = { ...p, moved: fingers.current.size > 1 }
    if (orbits) {
      camRun.current?.stop()
      sc.current!.grab()
      dragging.current = true
    } else if (esc === 'cargar' && !shot && fingers.current.size === 1) place(p, true)
  }
  const move = (e: PE<HTMLCanvasElement>) => {
    const old = fingers.current.get(e.pointerId)
    if (!old) return
    const p = xy(e)
    const f = fingers.current
    if (orbits) {
      if (Math.hypot(p.x - start.current.x, p.y - start.current.y) > 7 && !start.current.moved) {
        start.current.moved = true
        setCam(null)
        setTurned(true)
        setAlto(0)
      }
      if (f.size === 2) {
        if (!turned) setTurned(true)
        if (alto) setAlto(0)
        const o = [...f].find(([id]) => id !== e.pointerId)![1]
        sc.current!.pinch(Math.hypot(p.x - o.x, p.y - o.y) / Math.max(1, Math.hypot(old.x - o.x, old.y - o.y)))
      } else if (start.current.moved) sc.current!.turn(p.x - old.x, p.y - old.y)
    } else if (dragging.current && !shot) place(p, false)
    f.set(e.pointerId, p)
  }
  const up = (e: PE<HTMLCanvasElement>, cancelled = false) => {
    fingers.current.delete(e.pointerId)
    if (fingers.current.size) return
    dragging.current = false
    tryDrag.current = false
    setArrastra(false)
    if (esc === 'cargar' && sc.current!.pend) despejar(sc.current!.pend)
    if (esc === 'inicio' && !cancelled) setBajo(!bajo)
    if (!orbits) return
    if (rm) sc.current!.vy = 0
    if (!cancelled && !start.current.moved && view === 'zonas') {
      const z = sc.current![mapa ? 'mapaHit' : 'zoneHit'](start.current.x, start.current.y)
      setSel(z === sel ? null : z)
      if (z) setAlto(1)
    } else if (!cancelled && !start.current.moved) {
      setAlto(alto ? 0 : 1)
    }
  }
  const pickCam = (c: Camara) => {
    setCam(c)
    go(CAMS[c])
  }

  const dir = useRef(1)
  const order = { inicio: 0, cargar: 0, analisis: 1, otra: 2 }
  const last = useRef(esc)
  if (last.current !== esc) {
    dir.current = order[esc] >= order[last.current] ? 1 : -1
    last.current = esc
  }
  const layer = { custom: dir.current, variants: PAGE, initial: 'initial', animate: 'animate', exit: 'exit', transition: SLIDE }
  const g = pend && kickGeometry(pend.x, pend.y, pitch)
  const hint = edit
    ? 'Tocá una patada para corregirla'
    : tryOn && !pend && arrastra
      ? 'Soltá para fijar el try'
    : tryOn && tryX == null
      ? 'Deslizá el dedo hasta donde se apoyó el try'
      : lupa && !tryOn && !zoom
        ? 'Tocá la zona para acercarla'
        : pend
          ? 'Arrastrá para ajustar o elegí el resultado'
          : tryOn
            ? 'Tocá la línea para patear, o el ingoal para mover el try'
            : 'Tocá desde dónde se patea'

  return (
    <div className="m-stage" onPointerDownCapture={(e) => { if (shot && skip.current) { e.preventDefault(); e.stopPropagation(); skip.current() } }}>
      <canvas ref={cv} role="img" aria-label="Cancha en 3D" onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e)} onPointerCancel={(e) => up(e, true)} />
      <AnimatePresence custom={dir.current} initial={false}>
        {esc === 'inicio' && (
          <m.section key="inicio" className="m-lay" {...layer}>
            <Inicio bajo={bajo} setBajo={setBajo} />
          </m.section>
        )}
        {esc === 'analisis' && (
          <m.section key="analisis" className="m-lay" {...layer}>
            <Analisis {...{ eks, sum, filter, setFilter, view, setView, arc, setArc, sel, cam, frac, setFrac, alto, setAlto, mapa }} setCam={pickCam} />
          </m.section>
        )}
        {esc === 'otra' && (
          <m.section key={route.name + tab} className="m-lay m-over" {...layer}>
            {children}
          </m.section>
        )}
        {esc === 'cargar' && !s && (
          <m.section key="nada" className="m-lay">
            <div className="m-panel m-empty">
              <h2>Esta sesión ya no existe</h2>
              <button className="m-wide" onClick={nav.back}>Volver</button>
            </div>
          </m.section>
        )}
        {esc === 'cargar' && s && !shot && (
          <m.section key="cargar" className="m-lay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
            <m.div className="m-top" initial={{ y: -30 }} animate={{ y: 0 }} transition={SLIDE}>
              <div className="m-bar">
                <button className="m-ib" aria-label="Volver" onClick={nav.back}>
                  <IBack />
                </button>
                <div>
                  <h2>{titleOf(s)}</h2>
                  <small>
                    {dayOf(s.date)}
                    {pts ? ` · ${pts.made} pts` : ''}
                    {pts && data.settings.showWasted ? ` · ${pts.wasted} perdidos` : ''}
                    {s.windDir != null && (s.windSpeed ?? 0) > 0 && (
                      <span className="m-wind" title={windText(s.windDir)}>
                        <svg width="14" height="14" viewBox="0 0 24 24" style={{ transform: `rotate(${(s.windDir + (isMatch && half === '2' ? 180 : 0)) % 360}deg)` }} aria-hidden="true">
                          <path d="M12 20V5M6 10l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        {s.windSpeed} m/s
                      </span>
                    )}
                  </small>
                </div>
                <p>
                  <b>{ks.length ? <Num v={Math.round((made / ks.length) * 100)} from={Math.round((made / ks.length) * 100)} suffix="%" /> : '–'}</b>
                  <small>
                    {made} de {ks.length}
                  </small>
                </p>
                <button className="m-ib" aria-label="Editar sesión" onClick={() => nav.push({ name: 'sessionForm', id: s.id })}>
                  <IEdit size={20} />
                </button>
              </div>
              <div className="m-row">
                <Seg
                  id="kt"
                  sm
                  label="Tipo de patada"
                  v={type}
                  set={(t) => {
                    setType(t)
                    if (t !== 'conversion') {
                      setTryOn(false)
                      setTryX(null)
                    }
                  }}
                  o={(['penal', 'conversion', 'drop'] as KickType[]).map((t) => [t, KICK_LABEL[t]])}
                />
                {isMatch && <Seg id="hf" sm label="Tiempo" v={half} set={setHalf} o={[['1', '1T'], ['2', '2T']]} />}
              </div>
              <Tramo open={isMatch && tryOn}>
                <Seg id="ow" sm label="Quién apoyó el try" v={ownTry ? 'mio' : 'otro'} set={(v) => setOwnTry(v === 'mio')} o={[['mio', `Try mío${pts ? ` +${TRY_POINTS}` : ''}`], ['otro', 'De un compañero']]} />
              </Tramo>
              <Tramo open={!pend}>
              <div className="m-tools">
                <button
                  aria-pressed={tryOn}
                  onClick={() => {
                    setPend(null), setTryX(null), setZoom(null), setLupa(false), setEdit(false)
                    if (!tryOn) setType('conversion')
                    setTryOn(!tryOn)
                  }}
                >
                  <ITry size={16} /> Try
                </button>
                <button disabled={!ks.length || edit} onClick={sameSpot}>
                  <IRepeat size={16} /> Mismo lugar
                </button>
                <button aria-pressed={lupa} disabled={tryOn || edit} onClick={() => (setLupa(!lupa), setZoom(null))}>
                  <IZoom size={16} /> Lupa
                </button>
                <button aria-pressed={edit} disabled={!ks.length} onClick={() => (setEdit(!edit), setPend(null), setZoom(null))}>
                  <IEdit size={16} /> {edit ? 'Listo' : 'Editar'}
                </button>
                {type !== 'drop' && (
                  <button aria-pressed={tee} onClick={() => setTee(!tee)}>
                    Tee
                  </button>
                )}
              </div>
              </Tramo>
            </m.div>
            <m.div className="m-panel m-load" initial={{ y: 80 }} animate={{ y: 0 }} transition={SOFT}>
              {toast && !pend ? (
                <m.div key={toast.id} className="m-toast" role="status" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
                  <span>
                    {RESULT_LABEL[toast.result]}
                    {pts && kickPoints(toast) ? ` · +${kickPoints(toast)}` : ''}
                  </span>
                  <button onClick={() => (dispatch({ t: 'deleteKick', id: toast.id }), setToast(null))}>Deshacer</button>
                </m.div>
              ) : (
                <p className="m-hint">{hint}</p>
              )}
              <Tramo open={!!pend && !arrastra}>
              <div className="m-read">
                {[
                  [g ? `${g.distance.toFixed(1)} m` : '–', 'distancia'],
                  [g ? `${g.angle.toFixed(0)}°` : '–', 'ángulo'],
                  [g ? `${g.postGap.toFixed(1)}°` : '–', 'apertura'],
                ].map(([a, b]) => (
                  <div key={b}>
                    <strong>{a}</strong>
                    {b}
                  </div>
                ))}
              </div>
              <div className={`m-res${pend ? ' on' : ''}`}>
                {RES.map(([r, t, i]) => (
                  <m.button key={r} whileTap={{ scale: 0.94 }} disabled={!pend} className={r} onClick={() => record(r)}>
                    {i}
                    {t}
                  </m.button>
                ))}
              </div>
              <div className="m-res2">
                <button disabled={!pend} onClick={() => record('palo')}>
                  <IPost size={17} /> Pegó en el palo
                </button>
                <button disabled={!pend} onClick={() => record('otro')}>
                  Otro error
                </button>
              </div>
              <button className="m-link" onClick={volver}>Cancelar</button>
              </Tramo>
            </m.div>
          </m.section>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {shot && paso && (
          <m.div key={shot.id} className={`m-word${WORD[shot.result].length > 9 ? ' lg' : ''}`} initial={{ opacity: 0, scale: 0.7, y: 30 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={SP}>
            {WORD[shot.result]}
            <small>
              {kickGeometry(shot.x, shot.y, pitch).distance.toFixed(0)} metros
              {pts && kickPoints(shot) ? ` · +${kickPoints(shot)}${shot.result === 'adentro' ? '' : ' del try'}` : ''}
            </small>
          </m.div>
        )}
      </AnimatePresence>
      {shot && <span className="m-skip">Tocá para saltear</span>}
      {esc === 'analisis' && view === 'arcos' && alto === 1 && !turned && eks.length > 0 && <span className="m-tip">Arrastrá para girar, pellizcá para acercar</span>}

      <m.nav className="m-tabs" aria-label="Secciones" initial={false} animate={{ y: route.name === 'tabs' ? 0 : 140 }} transition={SOFT}>
        <div>
          {TABS.map((t) => (
            <button key={t.tab} className={tab === t.tab ? 'on' : ''} aria-current={tab === t.tab ? 'page' : undefined} onClick={() => setTab(t.tab)}>
              {tab === t.tab && <m.i layoutId="tab" transition={SP} />}
              <span>
                {t.icon}
                <small>{t.label}</small>
              </span>
            </button>
          ))}
        </div>
        <m.button className="m-new" aria-label="Nueva sesión" whileTap={{ scale: 0.86, rotate: 90 }} onClick={() => nav.push({ name: 'sessionForm' })}>
          <IPlus size={26} />
        </m.button>
      </m.nav>

      <Hoja open={!!fix} close={() => setFix(null)} title="Corregir patada">
        {fix && (
          <>
            <p className="m-mut">
              {KICK_LABEL[fix.kickType]}, {kickGeometry(fix.x, fix.y, pitch).distance.toFixed(0)} metros. Elegí cómo terminó.
            </p>
            <div className="m-chips">
              {(['adentro', 'izquierda', 'derecha', 'corta', 'palo', 'otro'] as Result[]).map((r) => (
                <button key={r} aria-pressed={fix.result === r} onClick={() => (dispatch({ t: 'updateKick', k: { ...fix, result: r } }), setFix(null))}>
                  {RESULT_LABEL[r]}
                </button>
              ))}
            </div>
            <div className="m-chips">
              {(['penal', 'conversion', 'drop'] as KickType[]).map((t) => (
                <button key={t} aria-pressed={fix.kickType === t} onClick={() => (dispatch({ t: 'updateKick', k: { ...fix, kickType: t } }), setFix({ ...fix, kickType: t }))}>
                  {KICK_LABEL[t]}
                </button>
              ))}
            </div>
            {isMatch && fix.kickType === 'conversion' && (
              <div className="m-chips">
                {([[true, 'El try lo hice yo'], [false, 'De un compañero']] as const).map(([v, l]) => (
                  <button key={l} aria-pressed={!!fix.ownTry === v} onClick={() => (dispatch({ t: 'updateKick', k: { ...fix, ownTry: v } }), setFix({ ...fix, ownTry: v }))}>
                    {l}
                  </button>
                ))}
              </div>
            )}
            <button className="m-wide del" onClick={() => (dispatch({ t: 'deleteKick', id: fix.id }), setFix(null))}>
              <ITrash size={18} /> Eliminar patada
            </button>
          </>
        )}
      </Hoja>
    </div>
  )
}
