import type { Dispatch } from 'react'
import { Gantt, ResponseRows, TaskChip, TcdTimeline, UtilBar } from '../components/Charts'
import { QA, TEAM } from '../data/content'
import { DEVICES } from '../data/devices'
import { RM_BOUND_3, SIM_END, TASKS, TASK_ORDER, eventCaption, round, simStateAt, type TaskId } from '../data/schedule'
import type { Action, AppState, Scenario } from '../state'
import type { SimApi } from '../useSim'

export interface SlideProps {
  s: AppState
  dispatch: Dispatch<Action>
  sim: SimApi
  openSource: (id: number) => void
}

const Cite = ({ n, onOpen }: { n: number; onOpen: (n: number) => void }) => (
  <button className="cite" onClick={() => onOpen(n)} title="Эх сурвалж нээх">
    [{n}]
  </button>
)

/* 1 ---------------------------------------------------------------- */
export function IntroSlide({ s, dispatch }: SlideProps) {
  return (
    <div className="slide intro">
      <div className="kicker">{TEAM.course} · Бие даалтын ажлын хамгаалалт</div>
      <h1 className="title-xl">{TEAM.topic}</h1>
      <div className="subtitle">{TEAM.subtitle}</div>
      <div className="team">
        <div className="team-name">{TEAM.team}</div>
        <ul className="members">
          {TEAM.members.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </div>
      <div className="question-card">
        <div className="q-mark">Асуулт</div>
        Дэлгэц шинэчлэгдэж байхад усны сав хоосорвол аль ажлыг түрүүлж хийх вэ?
      </div>
      <div className="row gap">
        <button className="btn primary big" onClick={() => dispatch({ type: 'drain' })} disabled={s.tankEmpty}>
          💧 Сав хоосруулах
        </button>
        <div className={'sensor-chip ' + (s.tankEmpty ? 'bad' : 'good')} aria-live="polite">
          Түвшний мэдрэгч: <b>{s.tankEmpty ? 'Ус дууссан' : 'Ус хангалттай'}</b>
        </div>
      </div>
    </div>
  )
}

/* 2 ---------------------------------------------------------------- */
export function RealtimeSlide() {
  return (
    <div className="slide">
      <h1>Бодит цагийн систем гэж юу вэ?</h1>
      <p className="lead">Зөв утгыг <b>зөв агшинд</b> гаргах ёстой систем.</p>
      <div className="two-cards">
        <div className="card hard">
          <div className="card-tag">Хатуу шаардлага</div>
          <div className="card-main">Насосны зөвшөөрлийг хугацаанд нь цуцлах</div>
          <div className="card-sub">Хоцорвол шаардлага биелээгүй</div>
        </div>
        <div className="card soft">
          <div className="card-tag">Зөөлөн шаардлага</div>
          <div className="card-main">Дэлгэц нэг мөчлөгөөр хоцрох</div>
          <div className="card-sub">Чанар буурна, дараагийн шинэчлэлтээр үргэлжилнэ</div>
        </div>
      </div>
      <TcdTimeline />
    </div>
  )
}

/* 3 ---------------------------------------------------------------- */
const COMPARE: { row: string; cells: [string, string, string] }[] = [
  {
    row: 'Тохирох төхөөрөмж',
    cells: ['Бага нөөцтэй микроконтроллер', 'Олон төрлийн самбар, мэдрэгчтэй суулгагдсан төхөөрөмж', 'Linux ажиллуулах нөөцтэй нэг хавтант компьютер'],
  },
  {
    row: 'Хуваарьлалтын онцлог',
    cells: ['Нэг цөмд тогтмол зэрэгтэй түрүүлэн гүйцэтгэл', 'Зэрэгт суурилсан; cooperative ба preemptive урсгал', 'RT бодлого, жишээ нь SCHED_FIFO'],
  },
  {
    row: 'Манай хүлэмжид хэрэглэх боломж',
    cells: ['Гурван ажилтай үндсэн контроллерт энгийн', 'Олон самбар, утасгүй зангилаа нэмэх үед давуу', 'Камер, өгөгдлийн сан, хяналтын гарцад тохиромжтой'],
  },
]

export function FreertosSlide({ openSource }: SlideProps) {
  return (
    <div className="slide">
      <h1>Яагаад FreeRTOS сонгосон бэ?</h1>
      <table className="compare">
        <thead>
          <tr>
            <th />
            <th className="pick">FreeRTOS ✓</th>
            <th>Zephyr</th>
            <th>Linux + PREEMPT_RT</th>
          </tr>
        </thead>
        <tbody>
          {COMPARE.map((r) => (
            <tr key={r.row}>
              <th scope="row">{r.row}</th>
              {r.cells.map((c, i) => (
                <td key={i} className={i === 0 ? 'pick' : ''}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="callout">
        Нэг цөмтэй, цөөн утастай мэдрэгч бүхий нэг бүсийн контроллерт Linux-ийн бүрэн орчин хэрэггүй тул <b>FreeRTOS</b>-ийн тогтмол
        зэрэгтэй түрүүлэн гүйцэтгэлийг сонгов.
      </div>
      <div className="footnote">
        PREEMPT_RT нь 2024 оны 11-р сард Linux 6.12-ын үндсэн цөмд нэгдсэн <Cite n={5} onOpen={openSource} />. Харьцуулалт: <Cite n={2} onOpen={openSource} />
        <Cite n={4} onOpen={openSource} />
        <Cite n={6} onOpen={openSource} />
      </div>
    </div>
  )
}

/* 4 ---------------------------------------------------------------- */
export function TasksSlide({ s, dispatch }: SlideProps) {
  const permission = !s.tankEmpty
  const out = s.t2Request && permission
  return (
    <div className="slide">
      <h1>Нэг контроллерийн гурван ажил</h1>
      <table className="tasks">
        <thead>
          <tr>
            <th>Ажил</th>
            <th className="num">T, мс</th>
            <th className="num">C, мс</th>
            <th className="num">D, мс</th>
            <th>Зэрэг</th>
          </tr>
        </thead>
        <tbody>
          {TASK_ORDER.map((id) => (
            <tr
              key={id}
              className={'task-row' + (s.selectedTask === id ? ' sel' : '') + (s.selectedTask && s.selectedTask !== id ? ' dim' : '')}
              style={{ ['--tc' as string]: TASKS[id].color, ['--ts' as string]: TASKS[id].soft }}
              onClick={() => dispatch({ type: 'selectTask', task: s.selectedTask === id ? null : id })}
            >
              <td>
                <TaskChip id={id} /> {TASKS[id].name}
              </td>
              <td className="num">{TASKS[id].T}</td>
              <td className="num">{TASKS[id].C}</td>
              <td className="num">{TASKS[id].D}</td>
              <td>{TASKS[id].priority}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="hint">3D загварын төхөөрөмж эсвэл мөр дээр дарж ажлыг тодруулна.</div>

      <div className="gate">
        <button className={'gate-in ' + (s.t2Request ? 'on' : 'off')} onClick={() => dispatch({ type: 't2Request', on: !s.t2Request })}>
          <TaskChip id="t2" /> хүсэлт
          <b>{s.t2Request ? 'Асаах' : 'Унтраах'}</b>
        </button>
        <div className="gate-op">БА</div>
        <button className={'gate-in ' + (permission ? 'on' : 'off')} onClick={() => dispatch({ type: 'setTank', empty: !s.tankEmpty })}>
          <TaskChip id="t1" /> зөвшөөрөл
          <b>{permission ? 'Олгосон' : 'Цуцалсан'}</b>
          <small>Усны түвшин: {s.tankEmpty ? 'хоосон' : 'хэвийн'}</small>
        </button>
        <div className="gate-op">→</div>
        <div className={'gate-out ' + (out ? 'on' : 'off')} aria-live="polite">
          Насосны эцсийн гаралт
          <b>{out ? 'АСААЛТТАЙ' : 'УНТАРСАН'}</b>
        </div>
      </div>
    </div>
  )
}

/* 5 ---------------------------------------------------------------- */
export function SimSlide({ sim }: SlideProps) {
  const st = simStateAt(sim.t)
  const run = st.running
  const ex3 = round(st.executed.t3, 1)
  return (
    <div className="slide sim">
      <h1>Нэг цөмийн эхний 43 мс</h1>
      <div className="now-line" aria-live="polite" style={{ ['--tc' as string]: run ? TASKS[run].color : '#5b6660' }}>
        <span className="now-label">Одоо ажиллаж байна:</span>
        {run ? (
          <>
            <TaskChip id={run} big /> <span className="now-name">{TASKS[run].short}</span>
          </>
        ) : (
          <span className="now-name">{st.finished ? 'Гурван ажил бүгд дууссан' : '—'}</span>
        )}
        <span className="now-time">t = {sim.t.toFixed(1)} мс</span>
      </div>
      <Gantt t={sim.t} />
      <div className="sim-bottom">
        <div className={'caption' + (st.finished ? ' final' : '')}>{eventCaption(sim.t)}</div>
        <div className="acc">
          <div className="acc-head">
            <TaskChip id="t3" /> процессор дээр ажилласан
          </div>
          <div className="acc-val">
            <b>{ex3}</b> / 25 мс
          </div>
          <div className="acc-bar">
            <div style={{ width: `${(ex3 / 25) * 100}%` }} />
          </div>
          <div className="acc-pieces">{st.pieces.t3.length ? st.pieces.t3.join(' + ') : '0'}</div>
        </div>
      </div>
      <div className="sim-controls">
        <button className="btn primary" onClick={sim.play} disabled={sim.playing}>
          ▶ Тоглуулах
        </button>
        <button className="btn" onClick={sim.pause} disabled={!sim.playing}>
          ⏸ Түр зогсоох
        </button>
        <button className="btn" onClick={sim.nextEvent} disabled={sim.t >= SIM_END}>
          ⏭ Дараагийн үйл явдал
        </button>
        <button className="btn" onClick={sim.reset}>
          ↺ Дахин эхлэх
        </button>
      </div>
    </div>
  )
}

/* 6 ---------------------------------------------------------------- */
export function MathSlide({ s, dispatch }: SlideProps) {
  const step = s.step
  return (
    <div className="slide math">
      <h1>Гурван ажил хугацаандаа багтах уу?</h1>
      <div className={'mstep' + (step >= 1 ? ' shown' : '')}>
        <span className="mnum">①</span>
        <div>
          <div className="formula">
            U = 2/20 + 12/100 + 25/500 = 10% + 12% + 5% = <b>27%</b>
          </div>
        </div>
      </div>
      <div className={'mstep' + (step >= 2 ? ' shown' : '')}>
        <span className="mnum">②</span>
        <div className="formula">
          Гурван ажлын RM хүрэлцээтэй босго = 3 × (2<sup>1/3</sup> − 1) ≈ <b>{(RM_BOUND_3 * 100).toFixed(2)}%</b>
        </div>
      </div>
      <div className={'util-wrap' + (step >= 1 ? ' shown' : '')}>
        <UtilBar showBound={step >= 2} />
      </div>
      <div className={'mstep' + (step >= 3 ? ' shown' : '')}>
        <span className="mnum">③</span>
        <div className="grow">
          <div className="formula">Хариу хугацаа ба эцсийн хугацаа</div>
          <ResponseRows />
        </div>
      </div>
      <div className="assume">
        <b>Хүчинтэй нөхцөл:</b> нэг цөм · тогтмол үе · D = T · бие даасан ажлууд · түрүүлэн гүйцэтгэх боломжтой · түгжээ ба хуваарь солих зардал = 0
      </div>
      <div className="step-ctl">
        <button className="btn" onClick={() => dispatch({ type: 'step', step: step - 1 })} disabled={step === 0}>
          ← Буцах
        </button>
        <span className="step-dots">
          {[1, 2, 3].map((k) => (
            <i key={k} className={step >= k ? 'on' : ''} />
          ))}
        </span>
        <button className="btn primary" onClick={() => dispatch({ type: 'step', step: step + 1 })} disabled={step >= 3}>
          Дараагийн алхам →
        </button>
      </div>
    </div>
  )
}

/* 7 ---------------------------------------------------------------- */
const SCEN: { id: Scenario; label: string; devices: string; expect: string }[] = [
  {
    id: 'net',
    label: 'Интернэт тасрах',
    devices: `${DEVICES.modem.name}, ${DEVICES.controller.name}, ${DEVICES.display.name}`,
    expect: 'Удирдлага дотооддоо үргэлжилж, дэлгэц мэдрэгчийн сүүлийн хүчинтэй уншилтыг цагийн тэмдэгтэй харуулна.',
  },
  {
    id: 'sensor',
    label: 'Мэдрэгч салгах',
    devices: `${DEVICES.levelSensor.name}, ${DEVICES.display.name}`,
    expect: 'Хуучирсан сорьцыг алдааны төлөвөөр тэмдэглэж, хамгаалалтын ажил дэлгэцийг хүлээхгүй байх ёстой.',
  },
  {
    id: 'power',
    label: 'Тэжээл сэргэх',
    devices: `${DEVICES.power.name}, ${DEVICES.levelSensor.name}, ${DEVICES.pump.name}`,
    expect: 'Хүчинтэй сорьц уншиж зөвшөөрөл тогтох хүртэл насос унтарсан байх ёстой.',
  },
]

export function TestsSlide({ s, dispatch, openSource }: SlideProps) {
  const cur = SCEN.find((x) => x.id === s.scenario)
  return (
    <div className="slide tests">
      <div className="badge-plan">Туршилтын төлөвлөгөө</div>
      <h1>Монголын жижиг хүлэмжид юуг шалгах вэ?</h1>
      <div className="scen-btns" role="group">
        {SCEN.map((x) => (
          <button
            key={x.id}
            className={'btn scen' + (s.scenario === x.id ? ' active' : '')}
            aria-pressed={s.scenario === x.id}
            onClick={() => dispatch({ type: 'scenario', s: s.scenario === x.id ? null : x.id })}
          >
            {x.label}
          </button>
        ))}
      </div>
      <div className={'expect' + (cur ? '' : ' empty')} aria-live="polite">
        {cur ? (
          <>
            <div className="expect-dev">Тодорсон: {cur.devices}</div>
            <div className="expect-text">{cur.expect}</div>
          </>
        ) : (
          <div className="expect-text muted">Нөхцөлийг сонгоход хүлээгдэж буй зан төлөв энд гарна.</div>
        )}
      </div>
      <div className="chain">
        <div className="chain-nodes">
          <div className="cn">Усны түвшин өөрчлөгдөх</div>
          <div className="ca">→</div>
          <div className="cn">Программ унших</div>
          <div className="ca">→</div>
          <div className="cn">Команд гарах</div>
          <div className="ca">→</div>
          <div className="cn phys">Реле салж насос зогсох</div>
        </div>
        <div className="chain-time">
          <div className="ct wait">
            <b>≈ 20 мс</b> дараагийн шалгалтыг хүлээх
          </div>
          <div className="ct run">
            <b>+ 2 мс</b> <TaskChip id="t1" />
          </div>
          <div className="ct phys">реле, насос: бодит төхөөрөмж дээр тусад нь хэмжинэ</div>
        </div>
        <div className="chain-sum">
          <span>≈ 22 мс — загвар дахь команд хүртэлх хугацаа</span>
        </div>
      </div>
      <div className="footnote">
        Хэмжилтийн зарчим: SWEBOK V3, Бүлэг 4, §2.2.6 Performance Testing <Cite n={9} onOpen={openSource} />
      </div>
    </div>
  )
}

/* 8 ---------------------------------------------------------------- */
export function SummarySlide() {
  return (
    <div className="slide summary">
      <h1>Дүгнэлт</h1>
      <div className="recall">
        <div className="q-mark">Эхний асуулт</div>
        Дэлгэц шинэчлэгдэж байхад сав хоосорвол аль ажил түрүүлэх вэ?
      </div>
      <p className="answer">
        Насосны хамгаалалт <TaskChip id="t1" /> 20 мс-ийн хамгийн богино үетэй тул Rate Monotonic дүрмээр хамгийн өндөр зэрэгтэй бөгөөд
        дэлгэцийн <TaskChip id="t3" /> ажлыг түр зогсоож түрүүлнэ.
      </p>
      <div className="results">
        <div className="res">
          <div className="res-val">FreeRTOS</div>
          <div className="res-lab">сонгосон RTOS</div>
        </div>
        <div className="res">
          <div className="res-val">27%</div>
          <div className="res-lab">тооцоот ачаалал</div>
        </div>
        <div className="res">
          <div className="res-val">2 / 14 / 43 мс</div>
          <div className="res-lab">хариу хугацаа</div>
        </div>
      </div>
      <div className="disclaimer">Сургалтын загварын тооцоо. Бодит төхөөрөмж дээр хэмжилт хийх шаардлагатай</div>
    </div>
  )
}

/* Q&A -------------------------------------------------------------- */
export function QaSlide({ s, dispatch }: SlideProps) {
  return (
    <div className="slide qa">
      <div className="kicker">Нэмэлт — үндсэн 10 минутад орохгүй</div>
      <h1>Асуулт, хариулт</h1>
      <div className="qa-list">
        {QA.map((item, i) => (
          <div key={i} className={'qa-item' + (s.qaOpen[i] ? ' open' : '')}>
            <button className="qa-q" aria-expanded={s.qaOpen[i]} onClick={() => dispatch({ type: 'qa', i })}>
              <span className="qa-caret">{s.qaOpen[i] ? '−' : '+'}</span>
              {item.q}
            </button>
            {s.qaOpen[i] && (
              <div className="qa-a">
                {item.a.map((p, k) => (
                  <p key={k}>{p}</p>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

export const SLIDE_COMPONENTS = [IntroSlide, RealtimeSlide, FreertosSlide, TasksSlide, SimSlide, MathSlide, TestsSlide, SummarySlide, QaSlide]

export type { TaskId }
