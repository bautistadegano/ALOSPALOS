import { useMemo, useState } from 'react'
import * as m from 'motion/react-m'
import { useStore } from '../store'
import { fmtDate, useNav } from '../ui'
import { Escudo, HMark } from '../Brand'
import t1 from '../assets/text1.png'
import t2 from '../assets/text2.png'
import { ImportCard } from '../screens/Import'
import { applyFilter, defaultFilter } from '../filter'
import { pct, sessionPoints, weekly } from '../stats'
import { IEdit, IMore, ITrash } from '../icons'
import { SESSION_LABEL, type Session } from '../types'
import { Hoja, Num } from './piezas'

export const titleOf = (s: Session) => (s.type === 'entrenamiento' ? SESSION_LABEL[s.type] : s.opponent ? `vs. ${s.opponent}` : SESSION_LABEL[s.type])
export const dayOf = (iso: string) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
const mask = (src: string, r: number, h: number) => ({ height: h, width: h * r, WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` })

export default function Inicio() {
  const { data, dispatch } = useStore()
  const nav = useNav()
  const [menu, setMenu] = useState<string | null>(null)
  const [sure, setSure] = useState(false)
  const all = useMemo(() => applyFilter(data, { ...defaultFilter, scope: 'todas' }), [data])
  const rows = useMemo(() => {
    const by = new Map<string, { n: number; made: number; ks: typeof data.kicks }>()
    for (const k of data.kicks) {
      const c = by.get(k.sessionId) ?? { n: 0, made: 0, ks: [] }
      c.n++
      if (k.result === 'adentro') c.made++
      c.ks.push(k)
      by.set(k.sessionId, c)
    }
    return [...data.sessions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((s) => {
        const c = by.get(s.id) ?? { n: 0, made: 0, ks: [] }
        return { s, n: c.n, made: c.made, p: c.n ? c.made / c.n : 0, pts: sessionPoints(s, c.ks, data.settings.pointsInFriendlies) }
      })
  }, [data])
  const made = all.filter((k) => k.good).length
  const w = weekly(all)
  const sel = rows.find((r) => r.s.id === menu)
  const demo = data.sessions.some((s) => s.demo)

  return (
    <>
      <header className="m-head">
        <HMark size={42} />
        <div>
          <h1 className="sr-only">A los Palos · Club Los Molinos</h1>
          <span className="wm" style={mask(t1, 6.857, 17)} />
          <span className="wm" style={mask(t2, 12.36, 8.5)} />
        </div>
        <Escudo size={38} />
      </header>
      <div className="m-panel m-home">
        {all.length > 0 && (
          <div className="m-tot">
            <strong>
              <Num v={Math.round((made / all.length) * 100)} suffix="%" />
            </strong>
            <p>
              {made} adentro
              <br />
              de {all.length} patadas
            </p>
            <Linea w={w} />
          </div>
        )}
        <div className="m-list">
          {demo && (
            <div className="m-demo">
              <p>Hay datos de ejemplo cargados.</p>
              <button onClick={() => dispatch({ t: 'clearDemo' })}>Borrarlos</button>
            </div>
          )}
          {!rows.length && (
            <div className="m-empty">
              <h2>Todavía no hay sesiones</h2>
              <p>Tocá el + para arrancar un entrenamiento o un partido.</p>
            </div>
          )}
          {!data.sessions.some((s) => !s.demo) && !demo && <ImportCard />}
          {rows.map((x, i) => (
            <div key={x.s.id} className="m-item">
              <m.button className="m-open" whileTap={{ scale: 0.98 }} onClick={() => nav.push({ name: 'session', id: x.s.id })}>
                <span>
                  <em>{titleOf(x.s)}</em>
                  <small>
                    {dayOf(x.s.date)}
                    {x.pts ? ` · ${x.pts.made} pts` : ''}
                    {x.pts && data.settings.showWasted && x.pts.wasted ? ` · −${x.pts.wasted}` : ''}
                  </small>
                </span>
                <span className="m-pr">
                  <b>{x.n ? <Num v={Math.round(x.p * 100)} suffix="%" /> : '–'}</b>
                  <small>{x.n ? `${x.made} de ${x.n}` : 'sin patadas'}</small>
                </span>
                <span className="m-tr">
                  <m.i initial={{ scaleX: 0 }} animate={{ scaleX: x.p }} transition={{ type: 'spring', stiffness: 80, damping: 17, delay: 0.2 + Math.min(i, 8) * 0.09 }} />
                </span>
              </m.button>
              <button className="m-more" aria-label={`Opciones de ${titleOf(x.s)}`} onClick={() => (setSure(false), setMenu(x.s.id))}>
                <IMore />
              </button>
            </div>
          ))}
        </div>
      </div>
      <Hoja open={!!sel} close={() => setMenu(null)} title={sel ? `${titleOf(sel.s)}, ${dayOf(sel.s.date)}` : ''}>
        {sel && (
          <>
            <button className="m-wide" onClick={() => (setMenu(null), nav.push({ name: 'sessionForm', id: sel.s.id }))}>
              <IEdit size={18} /> Editar datos
            </button>
            {sure ? (
              <div className="m-sure">
                <p>¿Eliminar la sesión y sus {sel.n} patadas?</p>
                <button onClick={() => setSure(false)}>Cancelar</button>
                <button className="del" onClick={() => (setMenu(null), dispatch({ t: 'deleteSession', id: sel.s.id }))}>
                  Eliminar
                </button>
              </div>
            ) : (
              <button className="m-wide del" onClick={() => setSure(true)}>
                <ITrash size={18} /> Eliminar sesión
              </button>
            )}
          </>
        )}
      </Hoja>
    </>
  )
}

function Linea({ w }: { w: ReturnType<typeof weekly> }) {
  if (w.length < 2) return null
  const x = (i: number) => 6 + (i * 84) / (w.length - 1)
  const y = (p: number) => 40 - p * 36
  return (
    <svg width="96" height="44" role="img" aria-label="Acierto por semana">
      <m.path d={w.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(pct(p.cell))}`).join('')} fill="none" stroke="#fff" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.9, delay: 0.3 }} />
      <circle cx={x(w.length - 1)} cy={y(pct(w[w.length - 1].cell))} r={4} fill="#fff" />
    </svg>
  )
}
