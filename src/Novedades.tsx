import { useState } from 'react'
import { useStore } from './store'
import type { Settings } from './types'
import clasico from './assets/modo-clasico.jpg'
import moderno from './assets/modo-moderno.jpg'

type Modo = NonNullable<Settings['mode']>
const MODOS: { m: Modo; name: string; text: string; img: string }[] = [
  { m: 'moderno', name: 'Moderno', text: 'Estadio en 3D', img: moderno },
  { m: 'clasico', name: 'Clásico', text: 'La app de siempre', img: clasico },
]

/** Las dos opciones con su foto. Se usa en las novedades y en Ajustes. */
export function ModePicker({ value, onChange }: { value: Modo; onChange: (m: Modo) => void }) {
  return (
    <div className="modes" role="radiogroup" aria-label="Modo de la app">
      {MODOS.map((o) => (
        <button key={o.m} type="button" role="radio" aria-checked={value === o.m} className={value === o.m ? 'on' : ''} onClick={() => onChange(o.m)}>
          <img src={o.img} alt="" />
          <strong>{o.name}</strong>
          <span>{o.text}</span>
        </button>
      ))}
    </div>
  )
}

/** Resumen de la actualización: sale una vez al entrar y pide elegir el modo */
export function Novedades({ onClose }: { onClose: () => void }) {
  const { data, dispatch } = useStore()
  const [mode, setMode] = useState<Modo>(data.settings.mode ?? 'moderno')
  return (
    <div className="tut-overlay news" role="dialog" aria-label="Novedades">
      <div className="tut-card">
        <h2>Llegó el modo moderno</h2>
        <ul className="news-list">
          <li>Marcás la patada en una cancha 3D y ves volar la pelota con física real. Con un toque la salteás.</li>
          <li>Mirás tus trayectorias desde cualquier ángulo, girando la cancha con el dedo.</li>
          <li>Bajás los paneles para ver la cancha entera, con los filtros y el mapa de calor de siempre.</li>
        </ul>
        <h3>¿Con cuál querés usar la app?</h3>
        <ModePicker value={mode} onChange={setMode} />
        <button
          className="btn-primary wide"
          onClick={() => {
            dispatch({ t: 'settings', s: { mode } })
            onClose()
          }}
        >
          Usar el modo {mode === 'moderno' ? 'moderno' : 'clásico'}
        </button>
        <p className="news-foot">Tus patadas son las mismas en los dos. Lo cambiás cuando quieras en Ajustes.</p>
      </div>
    </div>
  )
}
