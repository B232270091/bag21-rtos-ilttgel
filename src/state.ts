import { SLIDES } from './data/content'
import { TASK_DEVICES, type DeviceId } from './data/devices'
import { TASKS, TASK_ORDER, round, simStateAt, type TaskId } from './data/schedule'
import type { SceneView, ShotId } from './scene/types'

export type Scenario = 'net' | 'sensor' | 'power'

export interface AppState {
  slide: number
  step: number
  tankEmpty: boolean
  t2Request: boolean
  selectedTask: TaskId | null
  scenario: Scenario | null
  inspect: DeviceId | null
  camNonce: number
  qaOpen: boolean[]
}

export const initialState = (slide = 0): AppState => ({
  slide,
  step: 0,
  tankEmpty: false,
  t2Request: true,
  selectedTask: null,
  scenario: null,
  inspect: null,
  camNonce: 0,
  qaOpen: [false, false, false, false],
})

export type Action =
  | { type: 'goto'; slide: number; fromEnd?: boolean }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'drain' }
  | { type: 'setTank'; empty: boolean }
  | { type: 't2Request'; on: boolean }
  | { type: 'selectTask'; task: TaskId | null }
  | { type: 'scenario'; s: Scenario | null }
  | { type: 'inspect'; d: DeviceId | null }
  | { type: 'step'; step: number }
  | { type: 'qa'; i: number }
  | { type: 'resetSlide' }

const clampSlide = (i: number) => Math.max(0, Math.min(SLIDES.length - 1, i))

export function reducer(s: AppState, a: Action): AppState {
  switch (a.type) {
    case 'goto': {
      const slide = clampSlide(a.slide)
      if (slide === s.slide) return s
      return { ...s, slide, step: a.fromEnd ? SLIDES[slide].steps : 0, inspect: null }
    }
    case 'next': {
      const meta = SLIDES[s.slide]
      if (s.step < meta.steps) return { ...s, step: s.step + 1 }
      return reducer(s, { type: 'goto', slide: s.slide + 1 })
    }
    case 'prev': {
      if (s.step > 0) return { ...s, step: s.step - 1 }
      return reducer(s, { type: 'goto', slide: s.slide - 1, fromEnd: true })
    }
    case 'drain':
      return { ...s, tankEmpty: true }
    case 'setTank':
      return { ...s, tankEmpty: a.empty }
    case 't2Request':
      return { ...s, t2Request: a.on }
    case 'selectTask':
      return { ...s, selectedTask: a.task }
    case 'scenario':
      return { ...s, scenario: a.s }
    case 'inspect':
      return { ...s, inspect: a.d }
    case 'step':
      return { ...s, step: Math.max(0, Math.min(SLIDES[s.slide].steps, a.step)) }
    case 'qa':
      return { ...s, qaOpen: s.qaOpen.map((v, i) => (i === a.i ? !v : v)) }
    case 'resetSlide': {
      const base = { ...s, inspect: null, camNonce: s.camNonce + 1 }
      switch (SLIDES[s.slide].key) {
        case 'intro':
          return { ...base, tankEmpty: false }
        case 'tasks':
          return { ...base, selectedTask: null, t2Request: true }
        case 'math':
          return { ...base, step: 0 }
        case 'tests':
          return { ...base, scenario: null }
        case 'qa':
          return { ...base, qaOpen: base.qaOpen.map(() => false) }
        default:
          return base
      }
    }
  }
}

/** Слайдын самбарын өргөн (1920-ийн хувь) */
export const PANEL: Record<string, number> = {
  intro: 0.5,
  realtime: 0.54,
  freertos: 0.62,
  tasks: 0.55,
  sim: 0.6,
  math: 0.6,
  tests: 0.55,
  summary: 0.52,
  qa: 0.62,
}

const WATER_FULL = 0.78
const WATER_EMPTY = 0.04

/**
 * Апп-ын төлөв + симуляцын агшнаас 3D/2D дүрслэлийн төлөвийг гаргана.
 * Ингэснээр Gantt, тодрол, статус мөр нэг өгөгдлөөс удирдагдана.
 */
export function computeView(s: AppState, simT: number): SceneView & { camNonce: number } {
  const key = SLIDES[s.slide].key
  const panel = PANEL[key] ?? 0.55
  const highlights: SceneView['highlights'] = {}
  const labels: SceneView['labels'] = {}
  let shot: ShotId = 'exterior'
  let pumpOn = !s.tankEmpty
  let display: SceneView['display'] = { title: 'Хэвийн', line: 'Усны түвшин хангалттай', tone: 'ok' }
  let sensorDisconnected = false
  let networkDown = false
  let fanOn = false
  const empty = s.tankEmpty
  const lvlText = empty ? 'Ус дууссан' : 'Ус хангалттай'
  const C1 = TASKS.t1.color
  const C3 = TASKS.t3.color

  switch (key) {
    case 'intro': {
      shot = 'exterior'
      pumpOn = true // τ1 хараахан ажиллаагүй: насос ажилласаар
      display = { title: 'Шинэчилж байна…', line: 'Өдрийн график', tone: 'busy' }
      labels.levelSensor = `Төлөв: ${lvlText}`
      labels.pump = empty ? 'Ажилласаар байна ⚠' : 'Ажиллаж байна'
      labels.display = 'Шинэчлэгдэж байна'
      if (empty) {
        highlights.levelSensor = '#d93a2b'
        highlights.tank = '#d93a2b'
      }
      break
    }
    case 'realtime': {
      shot = 'tankPumpDisplay'
      display = { title: 'Шинэчилж байна…', line: 'Нэг мөчлөг хоцорч болно', tone: 'busy' }
      highlights.pump = C1
      highlights.relay = C1
      highlights.display = C3
      labels.tank = lvlText
      labels.pump = 'Хатуу шаардлага'
      labels.display = 'Зөөлөн шаардлага'
      break
    }
    case 'freertos': {
      shot = 'controller'
      highlights.controller = '#1f7a4d'
      labels.controller = 'FreeRTOS · нэг цөм'
      labels.relay = true
      labels.power = true
      break
    }
    case 'tasks': {
      shot = 'tasks'
      pumpOn = s.t2Request && !empty
      fanOn = false
      const show = s.selectedTask ? [s.selectedTask] : TASK_ORDER
      for (const id of show) for (const d of TASK_DEVICES[id]) highlights[d] = TASKS[id].color
      labels.levelSensor = 'τ1'
      labels.relay = 'τ1 · зөвшөөрөл'
      labels.pump = `τ2 · гаралт: ${pumpOn ? 'АСААЛТТАЙ' : 'УНТАРСАН'}`
      labels.display = 'τ3'
      labels.controller = true
      if (s.selectedTask) {
        for (const d of Object.keys(labels) as DeviceId[]) {
          if (d === 'controller') continue
          if (!TASK_DEVICES[s.selectedTask].includes(d) && !(d === 'pump' && s.selectedTask === 't1')) delete labels[d]
        }
        if (s.selectedTask === 't1') highlights.pump = undefined
      }
      highlights.controller = s.selectedTask ? TASKS[s.selectedTask].color : undefined
      display = { title: 'Төлөв', line: `Насос: ${pumpOn ? 'асаалттай' : 'унтарсан'}`, tone: pumpOn ? 'ok' : 'alarm' }
      break
    }
    case 'sim': {
      shot = 'sim'
      const st = simStateAt(simT)
      const run = st.running
      if (run) {
        for (const d of TASK_DEVICES[run]) highlights[d] = TASKS[run].color
        highlights.controller = TASKS[run].color
      }
      labels.controller = run ? `CPU: ${TASKS[run].sym}` : 'CPU: сул'
      const t1Done = st.jobs.some((j) => j.task === 't1' && j.release === 0 && j.done)
      pumpOn = empty ? !t1Done : true
      labels.levelSensor = `τ1 · ${lvlText}`
      labels.pump = `τ2 · насос ${pumpOn ? 'асаалттай' : 'зогссон'}`
      const ex3 = round(st.executed.t3, 1)
      if (run === 't3') {
        display = { title: 'Шинэчилж байна', line: `τ3: ${ex3} / 25 мс`, tone: 'busy' }
        labels.display = `τ3 ажиллаж байна · ${ex3} / 25 мс`
      } else if (st.finished) {
        display = { title: 'Шинэчлэгдсэн', line: empty ? 'Ус дууссан · насос зогссон' : 'Бүх утга шинэ', tone: 'ok' }
        labels.display = 'τ3 дууссан · 25 / 25 мс'
      } else if (ex3 > 0) {
        display = { title: 'Өмнөх мэдээлэл', line: `τ3 завсарласан (${ex3} / 25 мс)`, tone: 'stale' }
        labels.display = 'Өмнөх мэдээллээ хадгалж байна'
      } else {
        display = { title: 'Өмнөх мэдээлэл', line: 'τ3 бэлэн, хүлээж байна', tone: 'stale' }
        labels.display = 'τ3 хүлээж байна'
      }
      break
    }
    case 'math': {
      shot = 'tasks'
      if (s.step >= 1) {
        for (const id of TASK_ORDER) for (const d of TASK_DEVICES[id]) highlights[d] = TASKS[id].color
        labels.levelSensor = 'τ1 · 10%'
        labels.pump = 'τ2 · 12%'
        labels.display = 'τ3 · 5%'
      }
      if (s.step >= 3) {
        labels.levelSensor = 'τ1 · R = 2 мс'
        labels.pump = 'τ2 · R = 14 мс'
        labels.display = 'τ3 · R = 43 мс'
      }
      labels.controller = 'Нэг цөм'
      pumpOn = !empty
      break
    }
    case 'tests': {
      switch (s.scenario) {
        case 'net':
          shot = 'network'
          networkDown = true
          highlights.modem = '#d93a2b'
          highlights.controller = '#1f7a4d'
          highlights.display = C3
          labels.modem = 'Интернэт тасарсан'
          labels.controller = 'Дотооддоо үргэлжилнэ'
          labels.display = 'Сүүлийн хүчинтэй уншилт'
          display = { title: 'Сүлжээгүй', line: 'Сүүлийн хүчинтэй уншилт, цагийн тэмдэгтэй', tone: 'stale' }
          break
        case 'sensor':
          shot = 'sensor'
          sensorDisconnected = true
          highlights.levelSensor = '#d93a2b'
          highlights.display = C3
          labels.levelSensor = 'Салгасан'
          labels.display = 'Хуучирсан сорьц: алдаа'
          display = { title: 'Мэдрэгч: алдаа', line: 'Сорьц хуучирсан', tone: 'alarm' }
          break
        case 'power':
          shot = 'power'
          highlights.power = '#c58a00'
          highlights.pump = C1
          highlights.levelSensor = C1
          labels.power = 'Тэжээл сэргэв'
          labels.pump = 'Унтарсан хэвээр'
          labels.levelSensor = 'Хүчинтэй сорьц хүлээнэ'
          pumpOn = false
          display = { title: 'Тэжээл сэргэв', line: 'Зөвшөөрөл тогтоогүй · насос унтарсан', tone: 'stale' }
          break
        default:
          shot = 'tankChain'
          highlights.tank = C1
          highlights.levelSensor = C1
          highlights.controller = C1
          highlights.relay = C1
          highlights.pump = C1
          labels.tank = '① түвшин өөрчлөгдөнө'
          labels.controller = '② унших · ③ команд'
          labels.pump = '④ реле салж насос зогсоно'
          pumpOn = !empty
      }
      break
    }
    case 'summary': {
      shot = 'final'
      highlights.levelSensor = C1
      highlights.relay = C1
      highlights.display = C3
      labels.levelSensor = 'τ1 түрүүлнэ · 2 мс'
      labels.display = 'τ3 · 43 мс'
      pumpOn = !empty
      display = { title: 'Шинэчлэгдсэн', line: empty ? 'Ус дууссан · насос зогссон' : 'Хэвийн', tone: 'ok' }
      break
    }
    case 'qa': {
      shot = 'exterior'
      break
    }
  }

  if (s.inspect && !labels[s.inspect]) labels[s.inspect] = true

  // undefined утгуудыг цэвэрлэнэ
  for (const k of Object.keys(highlights) as DeviceId[]) if (!highlights[k]) delete highlights[k]

  return {
    shot,
    panel,
    highlights,
    labels,
    waterLevel: empty ? WATER_EMPTY : WATER_FULL,
    waterAlarm: empty,
    sensorDisconnected,
    pumpOn,
    fanOn,
    networkDown,
    display,
    camNonce: s.camNonce,
  }
}
