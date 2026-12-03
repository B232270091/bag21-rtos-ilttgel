import type { TaskId } from './schedule'

export type DeviceId =
  | 'roof'
  | 'crops'
  | 'tank'
  | 'levelSensor'
  | 'pump'
  | 'pipe'
  | 'fan'
  | 'tempSensor'
  | 'controller'
  | 'relay'
  | 'power'
  | 'display'
  | 'modem'

export const DEVICES: Record<DeviceId, { name: string }> = {
  roof: { name: 'Тунгалаг дээвэр' },
  crops: { name: 'Ногооны мөр' },
  tank: { name: 'Усны сав' },
  levelSensor: { name: 'Түвшний мэдрэгч' },
  pump: { name: 'Насос' },
  pipe: { name: 'Усалгааны хоолой' },
  fan: { name: 'Сэнс' },
  tempSensor: { name: 'Температурын мэдрэгч' },
  controller: { name: 'Контроллер (1 цөм)' },
  relay: { name: 'Реле' },
  power: { name: 'Тэжээлийн блок' },
  display: { name: 'Операторын дэлгэц' },
  modem: { name: 'Сүлжээний модем' },
}

/** Ажил бүрийн холбогдох төхөөрөмж (3D тодрол) */
export const TASK_DEVICES: Record<TaskId, DeviceId[]> = {
  t1: ['tank', 'levelSensor', 'relay'],
  t2: ['pump', 'fan', 'tempSensor', 'pipe'],
  t3: ['display'],
}

/** Төхөөрөмж дээр дарахад тодрох ажил */
export function taskOfDevice(d: DeviceId): TaskId | null {
  for (const id of ['t1', 't2', 't3'] as TaskId[]) if (TASK_DEVICES[id].includes(d)) return id
  return null
}
