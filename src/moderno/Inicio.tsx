import { useMemo, useState } from 'react'
import * as m from 'motion/react-m'
import { useStore } from '../store'
import { fmtDate, useNav } from '../ui'
import { Escudo, HMark } from '../Brand'
import t1 from '../assets/text1.png'
import t2 from '../assets/text2.png'
import { ImportCard } from '../screens/Import'
import { applyFilter, defaultFilter } from '../filter'
import { sessionPoints } from '../stats'
import { IEdit, IMore, ITrash } from '../icons'
import { SESSION_LABEL, type Session } from '../types'
import { Hoja, Num, Titular, Tramo, useDeslizar } from './piezas'

export const titleOf = (s: Session) => (s.type === 'entrenamiento' ? SESSION_LABEL[s.type] : s.opponent ? `vs. ${s.opponent}` : SESSION_LABEL[s.type])
export const dayOf = (iso: string) => fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
const mask = (src: string, r: number, h: number) => ({ height: h, width: h * r, WebkitMaskImage: `url(${src})`, maskImage: `url(${src})` })

export default function Inicio({ bajo, setBajo }: { bajo: boolean; setBajo: (b: boolean) => void }) {
  const deslizar = useDeslizar((d) => d < 0 !== bajo && setBajo(d < 0))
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
      {all.length > 0 && <Titular label="Tu acierto" p={Math.round((made / all.length) * 100)} made={made} n={all.length} />}
      <div className="m-panel m-home" {...deslizar}>
        <button className="m-grabz" aria-expanded={!bajo} aria-label={bajo ? 'Ver las sesiones' : 'Bajar el panel'} onClick={() => setBajo(!bajo)}>
          <b className="m-grab" />
        </button>
        <div className="m-tit" onClick={() => bajo && setBajo(false)}>
          <h2>Sesiones</h2>
          <small>{rows.length}</small>
        </div>
        <Tramo open={!bajo}>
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
        </Tramo>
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
