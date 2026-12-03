/**
 * Хуваарийн НЭГ өгөгдлийн эх.
 * Gantt график, 3D төхөөрөмжийн тодрол, "Одоо ажиллаж байна" мөр,
 * τ3-ийн хуримтлагдсан хугацаа — бүгд эндээс тооцогдоно.
 * Тоонууд тайлангийн Хүснэгт 3 ба §4.2-оос (загварын утга).
 */
export type TaskId = 't1' | 't2' | 't3'

export interface TaskSpec {
  id: TaskId
  sym: string
  /** Ажлын бүтэн тайлбар */
  name: string
  /** Богино нэр (статус мөрөнд) */
  short: string
  T: number
  C: number
  D: number
  priority: 'Өндөр' | 'Дунд' | 'Бага'
  requirement: string
  color: string
  soft: string
}

export const TASKS: Record<TaskId, TaskSpec> = {
  t1: {
    id: 't1',
    sym: 'τ1',
    name: 'Усны түвшин шалгаж, насосны зөвшөөрлийг шинэчлэх',
    short: 'Усны түвшин шалгах',
    T: 20,
    C: 2,
    D: 20,
    priority: 'Өндөр',
    requirement: 'Хатуу',
    color: '#c2410c',
    soft: '#fbe3d6',
  },
  t2: {
    id: 't2',
    sym: 'τ2',
    name: 'Насос ба сэнсний хүссэн төлөвийг тооцох',
    short: 'Насос, сэнсний төлөв тооцох',
    T: 100,
    C: 12,
    D: 100,
    priority: 'Дунд',
    requirement: 'Мөчлөг тутмын зорилт',
    color: '#1d5fa8',
    soft: '#dbe7f6',
  },
  t3: {
    id: 't3',
    sym: 'τ3',
    name: 'Операторын дэлгэцийн өгөгдөл бэлтгэх',
    short: 'Дэлгэцийн өгөгдөл бэлтгэх',
    T: 500,
    C: 25,
    D: 500,
    priority: 'Бага',
    requirement: 'Зөөлөн',
    color: '#7442b0',
    soft: '#ebe1f6',
  },
}

export const TASK_ORDER: TaskId[] = ['t1', 't2', 't3']

export interface Interval {
  task: TaskId
  start: number
  end: number
}

/** Даалгаварт заасан интервалууд — яг хэвээр нь. */
export const INTERVALS: readonly Interval[] = [
  { task: 't1', start: 0, end: 2 },
  { task: 't2', start: 2, end: 14 },
  { task: 't3', start: 14, end: 20 },
  { task: 't1', start: 20, end: 22 },
  { task: 't3', start: 22, end: 40 },
  { task: 't1', start: 40, end: 42 },
  { task: 't3', start: 42, end: 43 },
]

export const SIM_END = 43
/** 43 мс загварын хугацааг ~12 секундэд тоглуулна. */
export const PLAYBACK_SECONDS = 12
export const SIM_RATE = SIM_END / PLAYBACK_SECONDS // загварын мс / бодит секунд

/** Ажил бүрийн идэвхжих (бэлэн болох) агшин, 0–43 мс цонхонд. */
export function releasesOf(task: TaskId, horizon = SIM_END): number[] {
  const out: number[] = []
  for (let r = 0; r <= horizon; r += TASKS[task].T) out.push(r)
  return out
}

/** Үйл явдлын агшнууд: интервалын бүх зааг. */
export const EVENT_TIMES: number[] = Array.from(
  new Set(INTERVALS.flatMap((iv) => [iv.start, iv.end])),
).sort((a, b) => a - b)

export interface JobState {
  task: TaskId
  release: number
  executed: number
  remaining: number
  done: boolean
  /** Дууссан агшин (байвал) */
  finish: number | null
}

export interface SimState {
  t: number
  running: TaskId | null
  /** Цонхонд нийт гүйцэтгэсэн хугацаа (ажил тус бүр) */
  executed: Record<TaskId, number>
  /** Тухайн ажлын эхний job-ийн хэсгүүд (жишээ нь τ3: [6, 18, 1]) */
  pieces: Record<TaskId, number[]>
  /** Бэлэн боловч ажиллахгүй хүлээж буй ажлууд */
  waiting: TaskId[]
  jobs: JobState[]
  /** Хамгийн сүүлд болсон үйл явдлын агшин */
  lastEvent: number
  finished: boolean
}

function overlap(a0: number, a1: number, b0: number, b1: number) {
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0))
}

/** Тухайн job-ийн [release, release+T) цонхонд, t хүртэл гүйцэтгэсэн хугацаа */
function executedForJob(task: TaskId, release: number, t: number) {
  const end = Math.min(t, release + TASKS[task].T)
  return INTERVALS.filter((iv) => iv.task === task).reduce(
    (s, iv) => s + overlap(iv.start, iv.end, release, end),
    0,
  )
}

/** Job дуусах агшин (интервалуудаас) */
function finishOfJob(task: TaskId, release: number): number | null {
  const C = TASKS[task].C
  let acc = 0
  for (const iv of INTERVALS) {
    if (iv.task !== task) continue
    const s = Math.max(iv.start, release)
    const e = Math.min(iv.end, release + TASKS[task].T)
    if (e <= s) continue
    if (acc + (e - s) >= C - 1e-9) return s + (C - acc)
    acc += e - s
  }
  return null
}

const EPS = 1e-9

export function simStateAt(tRaw: number): SimState {
  const t = Math.min(Math.max(tRaw, 0), SIM_END)
  const finished = t >= SIM_END - EPS
  const runningIv = finished ? undefined : INTERVALS.find((iv) => iv.start <= t + EPS && t + EPS < iv.end)
  const running = runningIv ? runningIv.task : null

  const executed = { t1: 0, t2: 0, t3: 0 } as Record<TaskId, number>
  const pieces = { t1: [], t2: [], t3: [] } as Record<TaskId, number[]>
  for (const iv of INTERVALS) {
    const d = overlap(iv.start, iv.end, 0, t)
    executed[iv.task] += d
  }
  // эхний job-ийн хэсгүүд (release 0)
  for (const id of TASK_ORDER) {
    for (const iv of INTERVALS) {
      if (iv.task !== id) continue
      const d = overlap(iv.start, iv.end, 0, Math.min(t, TASKS[id].T))
      if (d > EPS) pieces[id].push(round(d))
    }
  }

  const jobs: JobState[] = []
  for (const id of TASK_ORDER) {
    for (const r of releasesOf(id)) {
      if (r > t + EPS) continue
      if (r >= SIM_END) continue
      const ex = executedForJob(id, r, t)
      const remaining = TASKS[id].C - ex
      const fin = finishOfJob(id, r)
      jobs.push({
        task: id,
        release: r,
        executed: round(ex),
        remaining: round(remaining),
        done: remaining <= EPS,
        finish: fin !== null && fin <= t + EPS ? fin : null,
      })
    }
  }
  const waiting = TASK_ORDER.filter(
    (id) => id !== running && jobs.some((j) => j.task === id && !j.done),
  )
  const lastEvent = [...EVENT_TIMES].reverse().find((e) => e <= t + EPS) ?? 0
  return { t, running, executed, pieces, waiting, jobs, lastEvent, finished }
}

/** Ажлын эхний job-ийн хариу хугацаа R (бэлэн болсноос дуусах хүртэл) */
export function responseTime(task: TaskId): number {
  const f = finishOfJob(task, 0)
  if (f === null) throw new Error('job дуусаагүй')
  return f
}

/** Бэлэн боловч ажиллаагүй (хүлээсэн) хэсгүүд — Gantt дээр зураасаар */
export function waitingSegments(task: TaskId): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = []
  for (let i = 0; i < EVENT_TIMES.length - 1; i++) {
    const a = EVENT_TIMES[i]
    const b = EVENT_TIMES[i + 1]
    const mid = (a + b) / 2
    const s = simStateAt(mid)
    if (s.waiting.includes(task)) {
      const last = out[out.length - 1]
      if (last && Math.abs(last.end - a) < EPS) last.end = b
      else out.push({ start: a, end: b })
    }
  }
  return out
}

export function utilization(task: TaskId) {
  return TASKS[task].C / TASKS[task].T
}
export const TOTAL_U = TASK_ORDER.reduce((s, id) => s + utilization(id), 0)
export const RM_BOUND_3 = 3 * (Math.pow(2, 1 / 3) - 1)

export function round(x: number, digits = 6) {
  const k = Math.pow(10, digits)
  return Math.round(x * k) / k
}

/** Агшин бүрийн тайлбар — тоонууд simStateAt-аас */
export function eventCaption(t: number): string {
  const s = simStateAt(t)
  const e = s.lastEvent
  const ex3 = round(s.executed.t3, 3)
  if (s.finished) {
    return `τ3 процессор дээр ${s.pieces.t3.join(' + ')} = ${ex3} мс ажилласан. Эхэлж бэлэн болсноос дуусах хүртэл ${responseTime('t3')} мс өнгөрсөн`
  }
  switch (e) {
    case 0:
      return '0 мс: τ1, τ2, τ3 зэрэг бэлэн. Үе нь хамгийн богино τ1 түрүүлнэ.'
    case 2:
      return `2 мс: τ1 дууслаа (R = ${responseTime('t1')} мс). Дараагийн зэрэгтэй τ2 эхэллээ.`
    case 14:
      return `14 мс: τ2 дууслаа (R = ${responseTime('t2')} мс). Одоо τ3 дэлгэцийн өгөгдөл бэлтгэнэ.`
    case 20:
      return `20 мс: τ1 дахин бэлэн → τ3 түр завсарлаж, τ1 процессорыг авлаа. τ3: ${ex3} / 25 мс. Дэлгэц өмнөх мэдээллээ хадгална.`
    case 22:
      return `22 мс: τ1 дууслаа. τ3 зогссон газраасаа үргэлжилнэ.`
    case 40:
      return `40 мс: τ1 дахин түрүүллээ. τ3: ${ex3} / 25 мс, дэлгэц өмнөх мэдээллээ хадгална.`
    case 42:
      return `42 мс: τ3 үлдсэн ${round(25 - ex3, 3)} мс-ээ гүйцэтгэж байна.`
    default:
      return ''
  }
}
