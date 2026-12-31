import { useMemo, useState } from 'react'
import { useStore } from './store'
import { useAuth } from './auth'
import { pendingChanges } from './cloud'
import { AddGlyph, ShareGlyph, isIOS, isStandalone } from './Guide'
import icono from './assets/icono-nuevo.png'

const KEY = 'alospalos:icono-v1'
const LINK = 'https://alospalos.vercel.app'

/** En iPhone el ícono queda fijo al instalar: solo quien la tenía de antes necesita reinstalarla.
 *  Se mira al abrir, antes de que la app guarde nada: una instalación nueva todavía no tiene datos. */
let pendiente = false
try {
  if (isIOS && isStandalone() && localStorage.getItem(KEY) !== '1') {
    pendiente = localStorage.getItem('alospalos:v1') !== null
    if (!pendiente) localStorage.setItem(KEY, '1')
  }
} catch {
  /* sin storage no se avisa */
}
export const iconoPendiente = () => pendiente
export const puedeCambiarIcono = isIOS && isStandalone()

/** Anuncio del ícono nuevo, con los pasos para cambiarlo sin perder patadas */
export function IconoNuevo({ onClose }: { onClose: () => void }) {
  const { data } = useStore()
  const auth = useAuth()
  const [copied, setCopied] = useState(false)
  const uid = auth.user?.id
  // sync y lastSync entran porque lo guardado se anota fuera de React
  const faltan = useMemo(() => (uid ? pendingChanges(uid, data) : 0), [uid, data, auth.sync, auth.lastSync])
  const close = () => {
    pendiente = false
    try {
      localStorage.setItem(KEY, '1')
    } catch {
      /* nada */
    }
    onClose()
  }
  return (
    <div className="tut-overlay news" role="dialog" aria-label="Ícono nuevo">
      <div className="tut-card">
        <img className="icono-nuevo" src={icono} alt="" />
        <h2>La app tiene ícono nuevo</h2>
        <p>Para verlo en tu inicio, agregala de nuevo y después borrá la vieja. Es opcional: con el ícono de antes anda igual.</p>
        {faltan > 0 ? (
          <div className="install-warn" role="status">
            <strong>Todavía no la borres.</strong> Hay cambios que no se guardaron en tu cuenta.{' '}
            {auth.sync === 'syncing' ? 'Guardando…' : 'Conectate a internet y tocá Guardar ahora.'}
            {auth.sync !== 'syncing' && (
              <button className="btn-secondary wide" onClick={auth.syncNow}>
                Guardar ahora
              </button>
            )}
          </div>
        ) : (
          <p className="install-warn" role="status">
            Tus patadas ya están guardadas en tu cuenta.
          </p>
        )}
        <ol className="install-steps">
          <li>
            Abrí <strong>alospalos.vercel.app</strong> en <strong>Safari</strong>
          </li>
          <li>
            Tocá{' '}
            <span className="ios-key">
              <ShareGlyph /> Compartir
            </span>
            y{' '}
            <span className="ios-key">
              <AddGlyph /> Agregar a inicio
            </span>
          </li>
          <li>Abrila desde el ícono nuevo, entrá con tu cuenta y fijate que estén tus patadas.</li>
          <li>Recién ahí, borrá la del ícono viejo.</li>
        </ol>
        <button
          className="btn-secondary wide"
          onClick={() => {
            navigator.clipboard?.writeText(LINK).then(
              () => setCopied(true),
              () => {},
            )
          }}
        >
          {copied ? 'Link copiado' : 'Copiar el link para Safari'}
        </button>
        <button className="btn-primary wide" onClick={close}>
          Entendido
        </button>
        <p className="news-foot">Estos pasos quedan en Ajustes, en Ayuda.</p>
      </div>
    </div>
  )
}
