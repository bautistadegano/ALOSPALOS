import { useEffect, useRef, type ReactNode } from 'react'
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
