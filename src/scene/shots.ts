import type { DeviceId } from '../data/devices'
import type { ShotId } from './types'

export interface Shot {
  /** Төвөөс камер руу чиглэсэн чиглэл */
  dir: [number, number, number]
  /** Зүүн талын харагдах хэсэгт багтаах төхөөрөмжүүд */
  fit: DeviceId[]
  fov: number
  /** Нэмэлт зай (метр) */
  pad?: number
}

const WEST: [number, number, number] = [1, 0.5, 0.3]
const EAST_VIEW: [number, number, number] = [1, 0.52, 0.2]
const OUTSIDE: [number, number, number] = [0.6, 0.48, 0.78]

/** Камерын хүрээлэлт: тухайн төхөөрөмжүүдийг самбараас зүүн хэсэгт бүтэн харуулна. */
export const SHOTS: Record<ShotId, Shot> = {
  exterior: { dir: OUTSIDE, fit: ['roof'], fov: 34, pad: 0.1 },
  tankPumpDisplay: { dir: [0.62, 0.42, 0.78], fit: ['tank', 'levelSensor', 'pump', 'display'], fov: 38 },
  controller: { dir: [0.9, 0.28, 0.42], fit: ['controller', 'relay', 'power'], fov: 36, pad: 0.45 },
  tasks: { dir: EAST_VIEW, fit: ['tank', 'levelSensor', 'pump', 'display', 'controller', 'relay'], fov: 36 },
  sim: { dir: EAST_VIEW, fit: ['tank', 'levelSensor', 'pump', 'controller', 'relay', 'display'], fov: 38 },
  tankChain: { dir: WEST, fit: ['tank', 'levelSensor', 'controller', 'relay', 'pump'], fov: 38 },
  network: { dir: WEST, fit: ['modem', 'controller', 'display'], fov: 38 },
  sensor: { dir: [0.7, 0.45, 0.7], fit: ['tank', 'levelSensor', 'display'], fov: 38 },
  power: { dir: WEST, fit: ['power', 'controller', 'relay', 'pump', 'levelSensor'], fov: 38 },
  final: { dir: [0.55, 0.55, 0.75], fit: ['roof'], fov: 32, pad: 0 },
}
