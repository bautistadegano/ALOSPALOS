import { useEffect, useRef, type ReactNode, type TouchEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, animate, useReducedMotion } from 'motion/react'
import * as m from 'motion/react-m'

export const SP = { type: 'spring', stiffness: 320, damping: 30 } as const
export const SOFT = { type: 'spring', stiffness: 170, damping: 24 } as const
export const SLIDE = { type: 'spring', stiffness: 260, damping: 30 } as const

/** Número que cuenta hasta su valor */
export function Num({ v, suffix = '', from }: { v: number; suffix?: string; from?: number }) {
  const ref = useRef<HTMLSpanElement>(null)
  const last = useRef(from ?? 0)
  const rm = useReducedMotion()
  useEffect(() => {
    const c = animate(last.current, v, {
      duration: rm ? 0 : 0.9,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (x) => {
        last.current = x
        if (ref.current) ref.current.textContent = Math.round(x) + suffix
      },
    })
    return () => c.stop()
  }, [v]) // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref}>{Math.round(last.current) + suffix}</span>
}

/** Selector con la píldora que se desliza */
export function Seg<T extends string>({ id, label, v, set, o, sm }: { id: string; label: string; v: T | null; set: (v: T) => void; o: [T, ReactNode][]; sm?: boolean }) {
  return (
    <div className={`m-seg${sm ? ' sm' : ''}`} role="radiogroup" aria-label={label}>
      {o.map(([k, l]) => (
        <button key={k} role="radio" aria-checked={v === k} className={v === k ? 'on' : ''} onClick={() => set(k)}>
          {v === k && <m.i layoutId={id} transition={SP} />}
          <span>{l}</span>
        </button>
      ))}
    </div>
  )
}

/** Hoja de abajo: se cierra tocando afuera o arrastrándola */
export function Hoja({ open, close, title, children }: { open: boolean; close: () => void; title: string; children: ReactNode }) {
  // Va directo sobre la pantalla, por encima de las pestañas
  const host = document.querySelector('.m-stage')
  if (!host) return null
  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div className="m-veil" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <m.div className="m-sheet" role="dialog" aria-label={title} initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={SLIDE} onClick={(e) => e.stopPropagation()}>
            <m.div className="m-sheet-top" onPanEnd={(_, i) => (i.offset.y > 60 || i.velocity.y > 500) && close()}>
              <b className="m-grab" />
              <h2>{title}</h2>
            </m.div>
            {children}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    host,
  )
}

export function Bars({ t, r }: { t: string; r: [string, number, string][] }) {
  return (
    <div className="m-bars">
      <h3>{t}</h3>
      {r.map(([l, p, v], i) => (
        <div key={l}>
          <span>{l}</span>
          <span className="m-tr">
            <m.i initial={{ scaleX: 0 }} animate={{ scaleX: p }} transition={{ ...SOFT, delay: i * 0.05 }} />
          </span>
          <b>{v}</b>
        </div>
      ))}
    </div>
  )
}

/** Lo que está escondido tampoco recibe toques ni foco */
export function useInerte(si: boolean) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => void ref.current?.toggleAttribute('inert', si), [si])
  return ref
}

/** Parte de un panel que se pliega: cerrada no ocupa lugar ni recibe toques */
export function Tramo({ open, children }: { open: boolean; children: ReactNode }) {
  const ref = useInerte(!open)
  return (
    <m.div className="m-tramo" ref={ref} initial={false} animate={{ height: open ? 'auto' : 0, opacity: open ? 1 : 0 }} transition={SLIDE}>
      {children}
    </m.div>
  )
}

/** Deslizar un panel con el dedo. Hacia abajo solo cuenta si la lista de adentro ya está arriba de todo. */
export function useDeslizar(alMover: (dir: 1 | -1) => void) {
  const t = useRef<{ x: number; y: number; libre: boolean } | null>(null)
  return {
    onTouchStart: (e: TouchEvent) => {
      const l = (e.target as Element).closest('.m-scroll, .m-list')
      t.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, libre: !l || l.scrollTop <= 0 }
    },
    onTouchEnd: (e: TouchEvent) => {
      const a = t.current
      t.current = null
      if (!a) return
      const dx = e.changedTouches[0].clientX - a.x
      const dy = e.changedTouches[0].clientY - a.y
      if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx)) return
      if (dy < 0) alMover(1)
      else if (a.libre) alMover(-1)
    },
  }
}

/** El número que importa, grande y directo sobre la cancha */
export function Titular({ p, made, n, label }: { p: number; made: number; n: number; label: string }) {
  return (
    <div className="m-hero">
      <span className="l">{label}</span>
      <strong>
        <Num v={p} />
        <i>%</i>
      </strong>
      <span className="d">
        {made} de {n} patadas
      </span>
    </div>
  )
}
