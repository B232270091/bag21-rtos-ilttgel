import {
  INTERVALS,
  RM_BOUND_3,
  SIM_END,
  TASKS,
  TASK_ORDER,
  TOTAL_U,
  releasesOf,
  responseTime,
  utilization,
  waitingSegments,
  type TaskId,
} from '../data/schedule'

export function TaskChip({ id, big }: { id: TaskId; big?: boolean }) {
  return (
    <span className={'task-chip' + (big ? ' big' : '')} style={{ background: TASKS[id].color }}>
      {TASKS[id].sym}
    </span>
  )
}

/* ------------------------------------------------------------------ Gantt */
const G = { x0: 120, x1: 1050, maxMs: 45, rowH: 82, rowGap: 24, top: 56 }
const gx = (ms: number) => G.x0 + (ms / G.maxMs) * (G.x1 - G.x0)
const rowY = (i: number) => G.top + i * (G.rowH + G.rowGap)

export function Gantt({ t }: { t: number }) {
  const axisY = rowY(3) - G.rowGap / 2 + 8
  const finished = t >= SIM_END - 1e-9
  return (
    <svg className="gantt" viewBox="0 0 1080 460" preserveAspectRatio="xMidYMin meet" role="img" aria-label="Gantt график: эхний 43 мс">
      <defs>
        {TASK_ORDER.map((id) => (
          <pattern key={id} id={`hatch-${id}`} width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="12" height="12" fill={TASKS[id].soft} />
            <line x1="0" y1="0" x2="0" y2="12" stroke={TASKS[id].color} strokeWidth="3" opacity="0.45" />
          </pattern>
        ))}
      </defs>
      {/* Үйл явдлын босоо шугам */}
      {[2, 14, 20, 22, 40, 42, 43].map((e) => (
        <line key={e} x1={gx(e)} x2={gx(e)} y1={G.top - 14} y2={axisY} className={'g-evline' + (e === 20 || e === 40 ? ' strong' : '')} />
      ))}
      {TASK_ORDER.map((id, i) => {
        const y = rowY(i)
        return (
          <g key={id}>
            <rect x={G.x0} y={y} width={G.x1 - G.x0} height={G.rowH} className="g-lane" />
            <text x={14} y={y + G.rowH / 2 - 2} className="g-rowlabel" fill={TASKS[id].color}>
              {TASKS[id].sym}
            </text>
            <text x={16} y={y + G.rowH / 2 + 26} className="g-rowprio">
              {TASKS[id].priority}
            </text>
            {/* хүлээж буй хэсэг */}
            {waitingSegments(id).map((w, k) => {
              const e = Math.min(w.end, t)
              if (e <= w.start) return null
              return <rect key={k} x={gx(w.start)} y={y + 10} width={gx(e) - gx(w.start)} height={G.rowH - 20} fill={`url(#hatch-${id})`} />
            })}
            {/* бэлэн болсон агшин */}
            {releasesOf(id, SIM_END).map((r) => (
              <path key={r} d={`M${gx(r) - 9} ${y - 16} L${gx(r) + 9} ${y - 16} L${gx(r)} ${y - 3} Z`} fill={TASKS[id].color} />
            ))}
          </g>
        )
      })}
      {INTERVALS.map((iv, k) => {
        const i = TASK_ORDER.indexOf(iv.task)
        const e = Math.min(iv.end, t)
        if (e <= iv.start) return null
        const w = gx(e) - gx(iv.start)
        const done = t >= iv.end
        const y = rowY(i)
        return (
          <g key={k}>
            <rect x={gx(iv.start)} y={y + 4} width={w} height={G.rowH - 8} rx={4} fill={TASKS[iv.task].color} />
            {done && w > 54 && (
              <text x={gx(iv.start) + w / 2} y={y + G.rowH / 2 + 9} className="g-bartext">
                {iv.end - iv.start} мс
              </text>
            )}
          </g>
        )
      })}
      {/* Тэнхлэг */}
      <line x1={G.x0} x2={G.x1} y1={axisY} y2={axisY} className="g-axis" />
      {Array.from({ length: 10 }, (_, k) => k * 5).map((ms) => (
        <g key={ms}>
          <line x1={gx(ms)} x2={gx(ms)} y1={axisY} y2={axisY + 10} className="g-axis" />
          <text x={gx(ms)} y={axisY + 36} className="g-tick">
            {ms}
          </text>
        </g>
      ))}
      <g className="g-legend">
        <path d={`M${G.x1 - 452} ${axisY + 66} l16 0 l-8 13 z`} fill="#3d4743" />
        <text x={G.x1 - 430} y={axisY + 80}>бэлэн болсон</text>
        <rect x={G.x1 - 290} y={axisY + 62} width={28} height={20} fill="url(#hatch-t3)" />
        <text x={G.x1 - 254} y={axisY + 80}>хүлээж буй</text>
        <text x={G.x1} y={axisY + 80} textAnchor="end">
          хугацаа, мс
        </text>
      </g>
      {finished && (
        <g>
          <path d={`M${gx(0)} ${axisY + 46} v10 H${gx(43)} v-10`} fill="none" stroke={TASKS.t3.color} strokeWidth="3" />
          <text x={gx(0)} y={axisY + 80} className="g-rlabel" fill={TASKS.t3.color}>
            τ3: R = {responseTime('t3')} мс
          </text>
        </g>
      )}
      {/* Одоогийн агшин */}
      <line x1={gx(t)} x2={gx(t)} y1={G.top - 30} y2={axisY + 4} className="g-playhead" />
      <rect x={gx(t) - 52} y={4} width={104} height={30} rx={15} className="g-playpill" />
      <text x={gx(t)} y={27} className="g-playtext">
        {t.toFixed(1)} мс
      </text>
    </svg>
  )
}

/* ------------------------------------------------------- T / C / D шугам */
export function TcdTimeline() {
  const X = (ms: number) => 40 + ms * 20
  const c1 = TASKS.t1.color
  const axisY = 140
  return (
    <svg className="tcd" viewBox="0 0 1000 300" role="img" aria-label="T, C, D-ийн хугацааны шугам (τ1 жишээ)">
      {/* T — дээд талд */}
      <path d={`M${X(0)} 66 v-14 H${X(20)} v14`} fill="none" stroke="#1f4d36" strokeWidth="3" />
      <text x={X(0)} y={36} className="tcd-lab" fill="#1f4d36">
        T = 20 мс · давтагдах үе
      </text>
      <text x={X(46)} y={36} className="tcd-small" textAnchor="end">
        ▼ идэвхжих агшин · жишээ: τ1
      </text>
      {[0, 20, 40].map((r) => (
        <g key={r}>
          <line x1={X(r)} x2={X(r)} y1={74} y2={axisY} stroke="#1e2422" strokeWidth="3" />
          <path d={`M${X(r) - 9} 74 L${X(r) + 9} 74 L${X(r)} 90 Z`} fill="#1e2422" />
          <rect x={X(r)} y={96} width={2 * 20} height={44} fill={c1} rx={3} />
        </g>
      ))}
      <line x1={X(0)} x2={X(46)} y1={axisY} y2={axisY} stroke="#1e2422" strokeWidth="3" />
      {[10, 20, 30, 40].map((ms) => (
        <text key={ms} x={X(ms)} y={axisY + 28} className="tcd-tick" textAnchor="middle">
          {ms}
        </text>
      ))}
      <text x={X(46)} y={axisY + 28} className="tcd-tick" textAnchor="end">
        мс
      </text>
      {/* C — блокоос доош */}
      <path d={`M${X(1)} ${axisY} V${axisY + 50} H${X(5)}`} fill="none" stroke={c1} strokeWidth="3" />
      <text x={X(5) + 10} y={axisY + 58} className="tcd-lab" fill={c1}>
        C = 2 мс · процессор эзлэх хугацааны төсөв
      </text>
      {/* D — хамгийн доор */}
      <path d={`M${X(0)} ${axisY + 82} v14 H${X(20)} v-14`} fill="none" stroke="#a3261b" strokeWidth="3" strokeDasharray="8 6" />
      <text x={X(0)} y={axisY + 140} className="tcd-lab" fill="#a3261b">
        D = 20 мс · идэвхжсэнээс хойш дуусах эцсийн хугацаа
      </text>
    </svg>
  )
}

/* --------------------------------------------------- Ачааллын баар (U) */
export function UtilBar({ showBound }: { showBound: boolean }) {
  const x0 = 30
  const x1 = 970
  const X = (f: number) => x0 + f * (x1 - x0)
  let acc = 0
  return (
    <svg className="util" viewBox="0 0 1000 190" role="img" aria-label="Тооцоот ачаалал ба RM босго">
      <rect x={x0} y={56} width={x1 - x0} height={58} rx={6} fill="#e3e7e0" />
      {TASK_ORDER.map((id) => {
        const u = utilization(id)
        const x = X(acc)
        acc += u
        return (
          <g key={id}>
            <rect x={x} y={56} width={X(acc) - x} height={58} fill={TASKS[id].color} />
            <text x={x + (X(acc) - x) / 2} y={94} className="u-seg">
              {TASKS[id].sym}
            </text>
          </g>
        )
      })}
      <text x={X(TOTAL_U) + 14} y={96} className="u-total">
        U = {Math.round(TOTAL_U * 100)}%
      </text>
      {[0, 0.25, 0.5, 0.75, 1].map((f) => (
        <text key={f} x={X(f)} y={146} className="u-tick" textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>
          {f * 100}%
        </text>
      ))}
      {showBound && (
        <g className="u-bound">
          <line x1={X(RM_BOUND_3)} x2={X(RM_BOUND_3)} y1={30} y2={124} stroke="#1f4d36" strokeWidth="4" strokeDasharray="10 7" />
          <text x={X(RM_BOUND_3) - 10} y={24} className="u-boundlab" textAnchor="end">
            RM хүрэлцээтэй босго ≈ {(RM_BOUND_3 * 100).toFixed(2)}%
          </text>
          <text x={X(RM_BOUND_3)} y={180} className="u-boundnote" textAnchor="middle">
            шалгуурын босго — процессорын хязгаар биш
          </text>
        </g>
      )}
    </svg>
  )
}

/* --------------------------------------------- R ≤ D харьцуулах мөрүүд */
export function ResponseRows() {
  return (
    <div className="resp-rows">
      {TASK_ORDER.map((id) => (
        <div className="resp-row" key={id}>
          <TaskChip id={id} />
          <span className="resp-eq">
            R = <b>{responseTime(id)}</b> ≤ D = {TASKS[id].D} мс
          </span>
          <span className="resp-ok">✓ багтана</span>
        </div>
      ))}
    </div>
  )
}
