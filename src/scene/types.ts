import type { DeviceId } from '../data/devices'

export type ShotId =
  | 'exterior'
  | 'tankPumpDisplay'
  | 'controller'
  | 'tasks'
  | 'sim'
  | 'tankChain'
  | 'network'
  | 'sensor'
  | 'power'
  | 'final'

export interface DisplayScreen {
  title: string
  line: string
  tone: 'ok' | 'busy' | 'stale' | 'alarm'
}

/** 3D болон 2D дүрслэлийн аль аль нь яг энэ төлөвөөс зурна. */
export interface SceneView {
  shot: ShotId
  /** Слайдын самбарын өргөн (0–1): 3D төвийг зүүн хэсэгт шилжүүлнэ */
  panel: number
  /** Тодруулах төхөөрөмж → өнгө */
  highlights: Partial<Record<DeviceId, string>>
  /** Шошго харуулах төхөөрөмж ба нэмэлт төлөв мөр */
  labels: Partial<Record<DeviceId, string | true>>
  waterLevel: number
  waterAlarm: boolean
  sensorDisconnected: boolean
  pumpOn: boolean
  fanOn: boolean
  networkDown: boolean
  display: DisplayScreen
  /** R товч: камерын ойртолтыг дахин тоглуулна */
  camNonce?: number
}

export type DeviceClick = (d: DeviceId) => void
