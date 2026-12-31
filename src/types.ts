export type SessionType = 'entrenamiento' | 'amistoso' | 'partido'
export type KickType = 'conversion' | 'penal' | 'drop'
export type Result = 'adentro' | 'derecha' | 'izquierda' | 'corta' | 'palo' | 'otro'
export type Foot = 'derecho' | 'izquierdo' | 'ambos'
export type Weather = 'despejado' | 'parcial' | 'nublado' | 'lluvia' | 'tormenta' | 'niebla'

export interface Pitch {
  length: number // largo total de juego (m)
  width: number // ancho (m)
  postGap: number // distancia entre palos (m)
}

export interface Player {
  id: string
  /** Nombre de usuario único (para amigos y desafíos) */
  username?: string
  name: string
  foot: Foot
  height?: number
  weight?: number
  dob?: string
  number?: number
  position?: string
  demo?: boolean
}

export interface Session {
  id: string
  type: SessionType
  date: string // ISO
  place: string
  temp?: number
  weather?: Weather
  windSpeed?: number // m/s
  /** Dirección hacia donde sopla, relativa a los palos que se atacan en el 1er tiempo.
   *  0 = a favor (sopla hacia los palos), 90 = de izquierda a derecha, 180 = en contra, 270 = de derecha a izquierda. */
  windDir?: number | null
  windNote?: string
  opponent?: string
  note?: string
  pitch: Pitch
  playerIds: string[]
  demo?: boolean
  /** Clave de importación (para no cargar dos veces lo mismo) */
  importKey?: string
  createdAt: number
}

export interface Kick {
  id: string
  sessionId: string
  playerId: string
  kickType: KickType
  x: number // metros desde el lateral izquierdo (mirando a los palos)
  y: number // metros desde la línea de try
  tryX?: number // si se cargó con modo try
  /** El pateador también apoyó el try: suma sus 5 puntos. Sin valor = no se cargó (patadas viejas) */
  ownTry?: boolean
  result: Result
  half?: 1 | 2
  tee?: boolean
  /** Patada reconstruida desde el resumen de otra app (posición aproximada) */
  approx?: boolean
  createdAt: number
}

export interface Settings {
  theme: 'system' | 'light' | 'dark'
  showWasted: boolean
  pointsInFriendlies: boolean
  defaultPitch: Pitch
  lastPlayerId?: string
  /** El usuario de esta cuenta (cada cuenta es un pateador) */
  meId?: string
  /** Diseño elegido. Sin valor = todavía no eligió (se le muestran las novedades) */
  mode?: 'clasico' | 'moderno'
  /** Cinemática de la patada en el modo moderno. Sin valor = prendida */
  cine?: boolean
  /** Cómo se ven las zonas en el modo moderno. Sin valor = barras */
  zonas?: 'barras' | 'mapa'
  v?: number
}

export interface Data {
  version: 1
  players: Player[]
  sessions: Session[]
  kicks: Kick[]
  settings: Settings
}

export const SESSION_LABEL: Record<SessionType, string> = {
  entrenamiento: 'Entrenamiento',
  amistoso: 'Amistoso',
  partido: 'Partido',
}
export const KICK_LABEL: Record<KickType, string> = { conversion: 'Conversión', penal: 'Penal', drop: 'Drop' }
export const RESULT_LABEL: Record<Result, string> = {
  adentro: 'Adentro',
  derecha: 'Derecha',
  izquierda: 'Izquierda',
  corta: 'Corta',
  palo: 'Palo',
  otro: 'Otro',
}
export const WEATHER_LABEL: Record<Weather, string> = {
  despejado: 'Despejado',
  parcial: 'Parcial',
  nublado: 'Nublado',
  lluvia: 'Lluvia',
  tormenta: 'Tormenta',
  niebla: 'Niebla',
}
export const FOOT_LABEL: Record<Foot, string> = { derecho: 'Derecho', izquierdo: 'Izquierdo', ambos: 'Ambos' }
export const POINTS: Record<KickType, number> = { conversion: 2, penal: 3, drop: 3 }
export const TRY_POINTS = 5
