import { describe, expect, it } from 'vitest'
import {
  EVENT_TIMES,
  INTERVALS,
  RM_BOUND_3,
  SIM_END,
  TASKS,
  TASK_ORDER,
  TOTAL_U,
  eventCaption,
  responseTime,
  simStateAt,
  waitingSegments,
  type TaskId,
} from './schedule'

/** Бие даасан RM симулятор (1 мс алхам): өгсөн интервалтай таарч буйг шалгана. */
function rmSimulate(horizon: number) {
  const byPrio = [...TASK_ORDER].sort((a, b) => TASKS[a].T - TASKS[b].T)
  const remaining: Record<TaskId, number> = { t1: 0, t2: 0, t3: 0 }
  const out: { task: TaskId; start: number; end: number }[] = []
  for (let t = 0; t < horizon; t++) {
    for (const id of TASK_ORDER) if (t % TASKS[id].T === 0) remaining[id] += TASKS[id].C
    const run = byPrio.find((id) => remaining[id] > 0)
    if (!run) continue
    remaining[run]--
    const last = out[out.length - 1]
    if (last && last.task === run && last.end === t) last.end = t + 1
    else out.push({ task: run, start: t, end: t + 1 })
  }
  return out
}

describe('хуваарийн өгөгдөл', () => {
  it('Rate Monotonic симуляц даалгаврын интервалтай яг таарна', () => {
    expect(rmSimulate(SIM_END)).toEqual(INTERVALS)
  })

  it('нэг агшинд зөвхөн нэг ажил', () => {
    for (let i = 1; i < INTERVALS.length; i++) {
      expect(INTERVALS[i].start).toBe(INTERVALS[i - 1].end)
    }
  })

  it('20 ба 40 мс-д τ1 түрүүлж, τ3 хүлээнэ', () => {
    for (const t of [20, 20.5, 40, 41.9]) {
      const s = simStateAt(t)
      expect(s.running).toBe('t1')
      expect(s.waiting).toContain('t3')
    }
    expect(simStateAt(19.99).running).toBe('t3')
    expect(simStateAt(22).running).toBe('t3')
  })

  it('43 мс-д τ3 яг 25 мс ажиллаж дууссан', () => {
    const s = simStateAt(43)
    expect(s.finished).toBe(true)
    expect(s.running).toBeNull()
    expect(s.executed.t3).toBe(25)
    expect(s.pieces.t3).toEqual([6, 18, 1])
    expect(s.executed.t1).toBe(6)
    expect(s.executed.t2).toBe(12)
    expect(eventCaption(43)).toBe(
      'τ3 процессор дээр 6 + 18 + 1 = 25 мс ажилласан. Эхэлж бэлэн болсноос дуусах хүртэл 43 мс өнгөрсөн',
    )
  })

  it('хариу хугацаа 2 / 14 / 43 мс, бүгд D-ээс бага', () => {
    expect(responseTime('t1')).toBe(2)
    expect(responseTime('t2')).toBe(14)
    expect(responseTime('t3')).toBe(43)
    for (const id of TASK_ORDER) expect(responseTime(id)).toBeLessThanOrEqual(TASKS[id].D)
  })

  it('ачаалал 27%, RM босго ≈ 77.98%', () => {
    expect(TOTAL_U).toBeCloseTo(0.27, 10)
    expect((RM_BOUND_3 * 100).toFixed(2)).toBe('77.98')
  })

  it('0 мс-д дахин эхлүүлсэн төлөв цэвэр', () => {
    const s = simStateAt(0)
    expect(s.running).toBe('t1')
    expect(s.executed).toEqual({ t1: 0, t2: 0, t3: 0 })
    expect(s.waiting).toEqual(['t2', 't3'])
  })

  it('үйл явдлын агшнууд ба хүлээлтийн хэсгүүд', () => {
    expect(EVENT_TIMES).toEqual([0, 2, 14, 20, 22, 40, 42, 43])
    expect(waitingSegments('t3')).toEqual([
      { start: 0, end: 14 },
      { start: 20, end: 22 },
      { start: 40, end: 42 },
    ])
    expect(waitingSegments('t2')).toEqual([{ start: 0, end: 2 }])
  })
})
