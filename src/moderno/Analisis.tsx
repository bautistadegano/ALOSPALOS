import { useState } from 'react'
import * as m from 'motion/react-m'
import { useStore } from '../store'
import { fmtDate, useNav } from '../ui'
import { activeFilterCount, defaultFilter, PERIOD_LABEL, SCOPE_LABEL, type Filter, type Period, type Scope } from '../filter'
import { BANDS, BAND_LABEL, SIDES, SIDE_LABEL, WIND_REL_LABEL, bandOf, kickGeometry, sideOf, type Band, type EKick, type Side, type WindRel } from '../geo'
import { fmtPct, pct, weekly, type Cell, type Summary } from '../stats'
import { IChevron, IFile, IFilter } from '../icons'
import { KICK_LABEL, SESSION_LABEL, type KickType, type SessionType } from '../types'
import { Bars, Hoja, Num, Seg, SLIDE, SP, Titular, Tramo, useDeslizar, useInerte } from './piezas'
import PitchView from '../components/Pitch'
import { MAX_ARCS, type ArcSet } from './scene'

export type Vista3 = 'zonas' | 'arcos' | 'tabla' | 'tiempo'
export type Camara = 'atras' | 'palos' | 'costado' | 'arriba'

interface Props {
  eks: EKick[]
  sum: Summary
  filter: Filter
  setFilter: (f: Filter) => void
  view: Vista3
  setView: (v: Vista3) => void
  arc: ArcSet
  setArc: (a: ArcSet) => void
  sel: string | null
  cam: Camara | null
  setCam: (c: Camara) => void
  frac: 'pct' | 'frac'
  setFrac: (f: 'pct' | 'frac') => void
  /** 0 = despejado, 1 = lo justo, 2 = todos los datos */
  mapa: boolean
  setSel: (z: string | null) => void
  alto: 0 | 1 | 2
  setAlto: (a: 0 | 1 | 2) => void
}

export default function Analisis({ eks, sum, filter: f, setFilter, view, setView, arc, setArc, sel, cam, setCam, frac, setFrac, alto, setAlto, mapa, setSel }: Props) {
  const nav = useNav()
  const { data, dispatch } = useStore()
  const plano = mapa && view === 'zonas'
  const pitch = data.settings.defaultPitch
  const set = (p: Partial<Filter>) => setFilter({ ...f, ...p })
  const [sheet, setSheet] = useState(false)
  const lleno = view === 'tabla' || view === 'tiempo'
  const more = alto === 2 && !lleno
  const mover = (d: 1 | -1) => {
    const a = d > 0 ? (lleno && alto === 1 ? 1 : alto + 1) : alto - (lleno && alto === 2 ? 2 : 1)
    setAlto(Math.max(0, Math.min(2, a)) as 0 | 1 | 2)
  }
  const deslizar = useDeslizar(mover)
  const arriba = useInerte(!alto)
  const n = activeFilterCount(f)
  const val = (c?: Cell) => (!c?.n ? '–' : frac === 'pct' ? fmtPct(c) : `${c.made}/${c.n}`)
  const z = sel ? sum.zones.get(sel) : null
  const [zs, zb] = (sel ?? '|').split('|') as [Side, Band]
  const L = sum.leftHalf
  const R = sum.rightHalf
  const diff = pct(L) - pct(R)
  const hard = L.n < 3 || R.n < 3 ? 'Faltan patadas' : Math.abs(diff) < 0.03 ? 'Parejo' : diff < 0 ? 'Izquierda' : 'Derecha'
  const miss = ([['izquierda', 'Izquierda'], ['derecha', 'Derecha'], ['corta', 'Corta'], ['palo', 'Palo'], ['otro', 'Otro']] as const).filter(([k]) => sum.misses[k])
  const rows = (o: [string, Cell | undefined][]) => o.filter((x): x is [string, Cell] => !!x[1]?.n).map(([l, c]) => [l, pct(c), val(c)] as [string, number, string])
  const has = sum.total.n > 0

  return (
    <>
      <m.div className="m-top an" initial={false} animate={{ y: alto ? 0 : -150, opacity: alto ? 1 : 0 }} transition={SLIDE} ref={arriba}>
        <div className="m-row">
          <Seg id="sc" label="Qué patadas" v={f.scope} set={(scope) => set({ scope, kickTypes: [] })} o={(['piso', 'drop', 'todas'] as Scope[]).map((s) => [s, SCOPE_LABEL[s]])} />
          <button className="m-round" aria-label="Informe PDF / Excel" onClick={() => nav.push({ name: 'report' })}>
            <IFile />
          </button>
        </div>
        <div className="m-row">
          <button className="m-chip" aria-pressed={n > 0} onClick={() => setSheet(true)}>
            <IFilter size={16} /> Filtros{n ? ` (${n})` : ''}
          </button>
          <button className="m-chip" aria-pressed={!!f.day || f.period !== 'all'} onClick={() => setSheet(true)}>
            {f.day ? fmtDate(f.day + 'T12:00', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '') : PERIOD_LABEL[f.period]}
          </button>
          <Seg id="lb" sm label="Mostrar porcentaje o aciertos" v={frac} set={setFrac} o={[['pct', '%'], ['frac', '8/9']]} />
        </div>
      </m.div>

      <m.div className={`m-an-hero fila${alto ? '' : ' solo'}`} initial={false} animate={{ opacity: has && !more && !lleno && !plano ? 1 : 0 }}>
        <Titular label={f.scope === 'drop' ? 'Acierto en drops' : 'Tu acierto'} p={Math.round(pct(sum.total) * 100)} made={sum.total.made} n={sum.total.n} />
      </m.div>
      {plano && has && (
        <m.div className={`m-heat${alto ? '' : ' solo'}`} initial={{ opacity: 0 }} animate={{ opacity: more ? 0 : 1 }}>
          <p>
            <b>{fmtPct(sum.total)}</b> {sum.total.made} de {sum.total.n} patadas
            <button className="m-chip" aria-pressed={f.showKicks} onClick={() => set({ showKicks: !f.showKicks })}>Patadas</button>
          </p>
          <PitchView
            pitch={pitch}
            compact
            zones={sum.zones}
            minAttempts={f.minAttempts}
            showMarks={f.showKicks}
            labelMode={frac}
            marks={eks.map((k) => ({ id: k.kick.id, x: pitch.width / 2 + k.dx, y: k.y, result: k.result }))}
            onTap={(x, y) => {
              const g = kickGeometry(x, Math.max(0.5, y), pitch)
              const id = `${sideOf(g.signedAngle)}|${bandOf(g.distance)}`
              setSel(id === sel || !sum.zones.get(id)?.n ? null : id)
              if (!alto) setAlto(1)
            }}
          />
          <div className="m-ley">
            {([['bad', '0–25%'], ['low', '25–50%'], ['mid', '50–75%'], ['good', '75–100%']] as const).map(([c, l]) => (
              <span key={c}><i style={{ background: `var(--z-${c})` }} />{l}</span>
            ))}
          </div>
        </m.div>
      )}
      <div className="m-panel m-an" {...deslizar}>
        <button className="m-grabz" aria-expanded={alto > 0} aria-label={alto === 0 ? 'Subir el panel' : alto === 1 && !lleno ? 'Ver todos los datos' : 'Bajar el panel'} onClick={() => (alto === 0 ? setAlto(1) : alto === 1 && !lleno ? setAlto(2) : setAlto(lleno ? 0 : 1))}>
          <b className="m-grab" />
        </button>
        {alto === 0 && (
          <button className="m-tit" onClick={() => setAlto(1)}>
            <h2>{{ zonas: 'Zonas', arcos: 'Trayectorias', tabla: 'Tabla', tiempo: 'Evolución' }[view]}</h2>
            <small>Ver opciones</small>
          </button>
        )}
        <Tramo open={!has || (alto > 0 && (more || lleno))}>
        {has ? (
          <div className="m-tot">
            <strong>
              <Num v={Math.round(pct(sum.total) * 100)} suffix="%" />
            </strong>
            <p>
              {sum.total.made} adentro
              <br />
              de {sum.total.n} patadas
            </p>
            {sum.pointsKicks > 0 && (
              <p className="r">
                <b>
                  <Num v={sum.pointsMade} />
                </b>
                pts en partidos{sum.tries ? ` (${sum.tries}\u00a0${sum.tries === 1 ? 'try' : 'tries'})` : ''}{data.settings.showWasted ? `, ${sum.pointsWasted} perdidos` : ''}
              </p>
            )}
          </div>
        ) : (
          <p className="m-mut">No hay patadas con estos filtros.</p>
        )}
        </Tramo>
        <Tramo open={alto > 0}>
          <div className="m-vw">
            <Seg id="vw" sm label="Vista" v={view} set={setView} o={[['zonas', 'Zonas'], ['arcos', 'Trayectorias'], ['tabla', 'Tabla'], ['tiempo', 'Evolución']]} />
          </div>
          {view === 'zonas' && has && (
            <div className="m-vw">
              <Seg id="zo" sm label="Cómo ver las zonas" v={mapa ? 'mapa' : 'barras'} set={(zonas) => dispatch({ t: 'settings', s: { zonas } })} o={[['barras', 'Barras 3D'], ['mapa', 'Mapa de calor']]} />
            </div>
          )}
          {view === 'arcos' && has && (
            <div className="m-vw">
              <Seg id="ar" sm label="Qué trayectorias" v={arc} set={setArc} o={[['todas', 'Todas'], ['adentro', <><u />Adentro</>], ['erradas', <><u className="b" />Erradas</>]]} />
            </div>
          )}
        </Tramo>
        <Tramo open={alto > 0 && has && (more || lleno || (view === 'zonas' && !!z))}>
        <div className="m-scroll" key={view}>
          {view === 'arcos' && has && (
            <>
              <Seg id="cm" sm label="Desde dónde mirar" v={cam} set={setCam} o={[['atras', 'Pateador'], ['palos', 'Palos'], ['costado', 'Costado'], ['arriba', 'Arriba']]} />
              {more && (
                <p className="m-mut">
                  El recorrido es ilustrativo: la app guarda desde dónde pateás y cómo termina.{eks.length > MAX_ARCS ? ` Se dibujan las últimas ${MAX_ARCS}.` : ''}
                </p>
              )}
            </>
          )}
          {view === 'zonas' && has && (z ? (
            <div className="m-pair one">
              <div>
                <small>{SIDE_LABEL[zs]}, {BAND_LABEL[zb]}</small>
                <strong>
                  {fmtPct(z)} <i>{z.made} de {z.n}{z.n < f.minAttempts ? ', todavía pocas' : ''}</i>
                </strong>
              </div>
            </div>
          ) : (
            <div className="m-pair">
              <div>
                <small>Mejor zona</small>
                <strong>{sum.best ? `${SIDE_LABEL[sum.best.side]}, ${BAND_LABEL[sum.best.band]}` : 'Faltan patadas'}</strong>
              </div>
              <div>
                <small>La que más cuesta</small>
                <strong>{sum.worst ? `${SIDE_LABEL[sum.worst.side]}, ${BAND_LABEL[sum.worst.band]}` : 'Faltan patadas'}</strong>
              </div>
            </div>
          ))}
          {view === 'tabla' && has && <Tabla sum={sum} min={f.minAttempts} val={val} />}
          {view === 'tiempo' && <Evolucion w={weekly(eks)} />}
          {has && (more || lleno) && (
            <div className="m-details">
              <div className="m-pair">
                <div>
                  <small>Lado que más cuesta</small>
                  <strong>{hard}</strong>
                  <small>Izq. {fmtPct(L)} · Der. {fmtPct(R)}</small>
                </div>
                <button onClick={() => nav.push({ name: 'misses' })}>
                  <small>
                    Cuando erra <IChevron size={13} />
                  </small>
                  <strong>{!sum.missCount ? 'Sin errores' : sum.bias.dir === 'parejo' ? 'Parejo' : `Se va a la ${sum.bias.dir}`}</strong>
                  <small>Ver por lado</small>
                </button>
              </div>
              {sum.missCount > 0 && <Bars t="Hacia dónde se van las erradas" r={miss.map(([k, l]) => [l, sum.misses[k] / sum.missCount, String(sum.misses[k])])} />}
              <Bars t="Por distancia" r={rows(BANDS.map((b) => [BAND_LABEL[b], sum.byBand.get(b)]))} />
              {f.scope !== 'drop' && <Bars t="Por tipo" r={rows((['conversion', 'penal', 'drop'] as KickType[]).map((t) => [KICK_LABEL[t], sum.byType.get(t)]))} />}
              <Bars t="Con viento" r={rows((['favor', 'contra', 'cruzado', 'sin'] as WindRel[]).map((t) => [WIND_REL_LABEL[t], sum.byWind.get(t)]))} />
              {f.scope !== 'drop' && <Bars t="Tee" r={rows([['Con tee', sum.byTee.tee], ['Sin tee', sum.byTee.sin]])} />}
            </div>
          )}
        </div>
        </Tramo>
      </div>

      <Hoja open={sheet} close={() => setSheet(false)} title="Filtros">
        <Filtros f={f} set={set} n={eks.length} close={() => setSheet(false)} />
      </Hoja>
    </>
  )
}

function Tabla({ sum, min, val }: { sum: Summary; min: number; val: (c?: Cell) => string }) {
  return (
    <table className="m-table">
      <thead>
        <tr>
          <th />
          {SIDES.map((s) => (
            <th key={s}>{SIDE_LABEL[s]}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {BANDS.map((b) => (
          <tr key={b}>
            <th>{BAND_LABEL[b]}</th>
            {SIDES.map((s) => {
              const c = sum.zones.get(`${s}|${b}`)
              const p = c && c.n >= min ? pct(c) : -1
              return (
                <td key={s} className={p < 0 ? '' : p > 0.7 ? 'hi' : p > 0.5 ? 'mid' : 'lo'}>
                  {val(c)}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Evolucion({ w }: { w: ReturnType<typeof weekly> }) {
  if (!w.length) return null
  const X = (i: number) => (w.length === 1 ? 170 : 34 + (i * 276) / (w.length - 1))
  const Y = (p: number) => 118 - p * 92
  const d = w.map((p, i) => `${i ? 'L' : 'M'}${X(i)} ${Y(pct(p.cell))}`).join('')
  const step = Math.ceil(w.length / 6)
  return (
    <svg className="m-trend" viewBox="0 0 340 146" role="img" aria-label="Acierto por semana">
      {[0, 0.5, 1].map((g) => (
        <g key={g}>
          <path d={`M28 ${Y(g)}H330`} stroke="rgba(255,255,255,.16)" />
          <text x="22" y={Y(g) + 4} textAnchor="end">{g * 100}</text>
        </g>
      ))}
      <m.path key={d + 'a'} d={`${d}L${X(w.length - 1)} 118L${X(0)} 118Z`} fill="#fff" initial={{ opacity: 0 }} animate={{ opacity: 0.12 }} transition={{ delay: 0.5 }} />
      <m.path key={d} d={d} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8 }} />
      {w.map((p, i) => (
        <g key={p.t}>
          <m.circle cx={X(i)} cy={Y(pct(p.cell))} fill="#fff" initial={{ r: 0 }} animate={{ r: w.length > 12 ? 3 : 5 }} transition={{ ...SP, delay: 0.15 + Math.min(i, 8) * 0.1 }} />
          {(w.length - 1 - i) % step === 0 && (
            <>
              <text className="v" x={X(i)} y={Y(pct(p.cell)) - 11} textAnchor="middle">{fmtPct(p.cell)}</text>
              <text x={X(i)} y="138" textAnchor="middle">{new Date(p.t).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' })}</text>
            </>
          )}
        </g>
      ))}
    </svg>
  )
}

const toggle = <T,>(a: T[], x: T) => (a.includes(x) ? a.filter((y) => y !== x) : [...a, x])
const localDay = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function Filtros({ f, set, n, close }: { f: Filter; set: (p: Partial<Filter>) => void; n: number; close: () => void }) {
  const { data } = useStore()
  const withKicks = new Set(data.kicks.map((k) => k.sessionId))
  const days = [...new Set(data.sessions.filter((s) => withKicks.has(s.id)).map((s) => localDay(s.date)))].sort().reverse()
  const recent = days.slice(0, 6)
  return (
    <div className="m-filters">
      <h3>Período</h3>
      <div className="m-chips">
        {(Object.keys(PERIOD_LABEL) as Period[]).map((p) => (
          <button key={p} aria-pressed={!f.day && f.period === p} onClick={() => set({ period: p, day: undefined })}>
            {PERIOD_LABEL[p]}
          </button>
        ))}
      </div>
      {f.period === 'custom' && !f.day && (
        <div className="m-dates">
          <label>
            Desde
            <input id="mf-from" type="date" value={f.from ?? ''} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label>
            Hasta
            <input id="mf-to" type="date" value={f.to ?? ''} onChange={(e) => set({ to: e.target.value })} />
          </label>
        </div>
      )}
      <h3>Un día</h3>
      <div className="m-chips">
        {recent.map((d) => (
          <button key={d} aria-pressed={f.day === d} onClick={() => set({ day: f.day === d ? undefined : d, period: 'all' })}>
            {fmtDate(d + 'T12:00', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')}
          </button>
        ))}
        {days.length > recent.length && (
          <select id="mf-day" aria-label="Elegir otro día" value={f.day && !recent.includes(f.day) ? f.day : ''} onChange={(e) => set({ day: e.target.value || undefined, period: 'all' })}>
            <option value="">Otro día</option>
            {days.slice(6).map((d) => (
              <option key={d} value={d}>
                {fmtDate(d + 'T12:00', { day: 'numeric', month: 'short', year: 'numeric' })}
              </option>
            ))}
          </select>
        )}
      </div>
      <h3>Tipo de sesión</h3>
      <div className="m-chips">
        {(Object.keys(SESSION_LABEL) as SessionType[]).map((t) => (
          <button key={t} aria-pressed={f.sessionTypes.includes(t)} onClick={() => set({ sessionTypes: toggle(f.sessionTypes, t) })}>
            {SESSION_LABEL[t]}
          </button>
        ))}
      </div>
      {f.scope !== 'drop' && (
        <>
          <h3>Tipo de patada</h3>
          <div className="m-chips">
            {((f.scope === 'piso' ? ['conversion', 'penal'] : ['conversion', 'penal', 'drop']) as KickType[]).map((t) => (
              <button key={t} aria-pressed={f.kickTypes.includes(t)} onClick={() => set({ kickTypes: toggle(f.kickTypes, t) })}>
                {KICK_LABEL[t]}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="m-step">
        <h3>Mínimo de patadas por zona</h3>
        <button aria-label="Menos" onClick={() => set({ minAttempts: Math.max(1, f.minAttempts - 1) })}>−</button>
        <b>{f.minAttempts}</b>
        <button aria-label="Más" onClick={() => set({ minAttempts: Math.min(30, f.minAttempts + 1) })}>+</button>
      </div>
      <div className="m-acts">
        <button onClick={() => set({ ...defaultFilter, day: undefined, scope: f.scope, showKicks: f.showKicks, zoneLabel: f.zoneLabel })}>Restablecer</button>
        <button className="ok" onClick={close}>
          Ver {n} {n === 1 ? 'patada' : 'patadas'}
        </button>
      </div>
    </div>
  )
}
