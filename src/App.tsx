import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { MAIN_SLIDES, SLIDES, SOURCES, TEAM, TOTAL_SECONDS, fmtTime } from './data/content'
import { taskOfDevice, type DeviceId } from './data/devices'
import { Greenhouse2D } from './scene/Greenhouse2D'
import { Greenhouse3D } from './scene/Greenhouse3D'
import { webglAvailable } from './scene/GreenhouseScene'
import { SLIDE_COMPONENTS } from './slides/Slides'
import { PANEL, computeView, initialState, reducer } from './state'
import { useSim } from './useSim'
import { CHANNEL, type PresenterMsg } from './sync'

const STAGE_W = 1920
const STAGE_H = 1080

function slideFromHash(): number {
  const h = location.hash.replace('#', '')
  if (h === 'qa') return SLIDES.length - 1
  const n = parseInt(h, 10)
  return n >= 1 && n <= SLIDES.length ? n - 1 : 0
}

export default function App() {
  const [s, dispatch] = useReducer(reducer, undefined, () => initialState(slideFromHash()))
  const sim = useSim()
  const [scale, setScale] = useState(1)
  const [notes, setNotes] = useState(false)
  const [sourcesOpen, setSourcesOpen] = useState<number | null | false>(false)
  const [gl, setGl] = useState(() => webglAvailable())
  const [timerStart, setTimerStart] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const stageRef = useRef<HTMLDivElement>(null)

  const meta = SLIDES[s.slide]
  const SlideComp = SLIDE_COMPONENTS[s.slide]
  const view = useMemo(() => computeView(s, sim.t), [s, sim.t])

  // 16:9 тайзыг цонхонд багтаана (1366×768, 1920×1080 хоёуланд ижил байрлал)
  useLayoutEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])

  // Хэсгийн дугаарыг URL-д хадгална
  useEffect(() => {
    const h = meta.key === 'qa' ? '#qa' : `#${s.slide + 1}`
    if (location.hash !== h) history.replaceState(null, '', h)
  }, [s.slide, meta.key])

  // Таймер — хэсэг солиход тэглэхгүй
  useEffect(() => {
    if (timerStart === null) return
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(id)
  }, [timerStart])
  const elapsed = timerStart === null ? 0 : (now - timerStart) / 1000

  const next = useCallback(() => dispatch({ type: 'next' }), [])
  const prev = useCallback(() => dispatch({ type: 'prev' }), [])
  const startTimer = useCallback(() => {
    setTimerStart((t) => t ?? Date.now())
    setNow(Date.now())
  }, [])
  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.().catch(() => {})
  }, [])
  const resetCurrent = useCallback(() => {
    dispatch({ type: 'resetSlide' })
    if (SLIDES[s.slide].key === 'sim') sim.reset()
  }, [s.slide, sim])

  // Гар
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (sourcesOpen !== false && e.key === 'Escape') {
        setSourcesOpen(false)
        return
      }
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          e.preventDefault()
          next()
          break
        case 'ArrowLeft':
        case 'PageUp':
          e.preventDefault()
          prev()
          break
        case 'f':
        case 'F':
          toggleFs()
          break
        case 'n':
        case 'N':
          setNotes((v) => !v)
          break
        case 'r':
        case 'R':
          resetCurrent()
          break
        case ' ':
          if (SLIDES[s.slide].key === 'sim') {
            e.preventDefault()
            sim.toggle()
          }
          break
        case 'Escape':
          setNotes(false)
          break
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [next, prev, toggleFs, resetCurrent, s.slide, sim, sourcesOpen])

  // Илтгэгчийн цонхтой синк
  const chan = useRef<BroadcastChannel | null>(null)
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const c = new BroadcastChannel(CHANNEL)
    chan.current = c
    c.onmessage = (ev: MessageEvent<PresenterMsg>) => {
      const m = ev.data
      if (m.type === 'cmd') {
        if (m.cmd === 'next') next()
        if (m.cmd === 'prev') prev()
        if (m.cmd === 'start') startTimer()
        if (m.cmd === 'reset') resetCurrent()
        if (m.cmd === 'goto' && typeof m.slide === 'number') dispatch({ type: 'goto', slide: m.slide })
      }
      if (m.type === 'hello') c.postMessage({ type: 'state', slide: s.slide, step: s.step, timerStart } satisfies PresenterMsg)
    }
    return () => c.close()
  }, [next, prev, startTimer, resetCurrent, s.slide, s.step, timerStart])
  useEffect(() => {
    chan.current?.postMessage({ type: 'state', slide: s.slide, step: s.step, timerStart } satisfies PresenterMsg)
  }, [s.slide, s.step, timerStart])

  const onDevice = useCallback(
    (d: DeviceId) => {
      if (SLIDES[s.slide].key === 'tasks') {
        const t = taskOfDevice(d)
        dispatch({ type: 'selectTask', task: t && t === s.selectedTask ? null : t })
      }
      dispatch({ type: 'inspect', d: s.inspect === d ? null : d })
    },
    [s.slide, s.selectedTask, s.inspect],
  )

  const openSource = useCallback((id: number) => setSourcesOpen(id), [])
  const win = meta.window
  const over = win && timerStart !== null && elapsed > win[1]
  const panelW = PANEL[meta.key] * STAGE_W

  return (
    <div className="viewport">
      <div
        ref={stageRef}
        className="stage"
        style={{ width: STAGE_W, height: STAGE_H, transform: `translate(-50%, -50%) scale(${scale})` }}
        data-slide={meta.key}
      >
        {gl ? <Greenhouse3D view={view} onDevice={onDevice} onError={() => setGl(false)} /> : <Greenhouse2D view={view} onDevice={onDevice} />}

        <header className="topbar">
          <div className="brand">
            <span className="brand-mark">ШУТИС · МХТС</span>
            <span className="brand-team">{TEAM.team}</span>
          </div>
          <div className="section-info">
            <span className="sec-num">{win ? `${s.slide + 1} / ${MAIN_SLIDES}` : 'Нэмэлт'}</span>
            <span className="sec-title">{meta.title}</span>
            {win && (
              <span className="sec-window">
                {fmtTime(win[0])}–{fmtTime(win[1])}
              </span>
            )}
          </div>
          <div className="timer">
            {timerStart === null ? (
              <button className="btn primary" onClick={startTimer}>
                ▶ Илтгэл эхлүүлэх
              </button>
            ) : (
              <div className={'clock' + (over ? ' over' : '') + (elapsed > TOTAL_SECONDS ? ' late' : '')} title="Нийт өнгөрсөн хугацаа">
                <span className="clock-val">{fmtTime(elapsed)}</span>
                <span className="clock-total">/ {fmtTime(TOTAL_SECONDS)}</span>
              </div>
            )}
          </div>
        </header>

        <main className="panel" style={{ width: panelW - 48 }} key={meta.key}>
          <SlideComp s={s} dispatch={dispatch} sim={sim} openSource={openSource} />
        </main>

        <nav className="bottombar" aria-label="Илтгэлийн удирдлага">
          <div className="nav-group">
            <button className="btn" onClick={prev} disabled={s.slide === 0 && s.step === 0} title="Өмнөх (←)">
              ← Өмнөх
            </button>
            <div className="dots">
              {SLIDES.map((sl, i) => (
                <button
                  key={sl.key}
                  className={'dot' + (i === s.slide ? ' on' : '') + (sl.window ? '' : ' extra')}
                  onClick={() => dispatch({ type: 'goto', slide: i })}
                  title={sl.title}
                  aria-label={`${i + 1}. ${sl.title}`}
                >
                  {sl.window ? i + 1 : '?'}
                </button>
              ))}
            </div>
            <button className="btn" onClick={next} disabled={s.slide === SLIDES.length - 1} title="Дараах (→)">
              Дараах →
            </button>
          </div>
          <div className="tool-group">
            <button className={'btn' + (notes ? ' active' : '')} onClick={() => setNotes((v) => !v)} title="Ярих тэмдэглэл (N)">
              Тэмдэглэл <kbd>N</kbd>
            </button>
            <button className="btn" onClick={resetCurrent} title="Тухайн дүрслэлийг дахин эхлүүлэх (R)">
              Дахин эхлүүлэх <kbd>R</kbd>
            </button>
            <button className="btn" onClick={toggleFs} title="Бүтэн дэлгэц (F)">
              Бүтэн дэлгэц <kbd>F</kbd>
            </button>
            <button className="btn" onClick={() => setSourcesOpen(null)}>
              Эх сурвалж
            </button>
            <button className="btn" onClick={() => dispatch({ type: 'goto', slide: SLIDES.length - 1 })}>
              Асуулт, хариулт
            </button>
            <button className="btn ghost" onClick={() => window.open('?presenter#' + (s.slide + 1), 'bag21-presenter', 'width=1100,height=760')} title="Тусдаа илтгэгчийн цонх">
              Илтгэгчийн цонх
            </button>
          </div>
        </nav>

        {notes && (
          <aside className="notes" aria-label="Ярих тэмдэглэл">
            <div className="notes-head">
              <b>Ярих тэмдэглэл · {meta.title}</b>
              {win && (
                <span>
                  Төлөвлөгөө {fmtTime(win[0])}–{fmtTime(win[1])}
                  {timerStart !== null && <> · одоо {fmtTime(elapsed)}</>}
                </span>
              )}
              <button className="btn small" onClick={() => setNotes(false)}>
                Хаах
              </button>
            </div>
            <ol>
              {meta.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ol>
          </aside>
        )}

        {sourcesOpen !== false && (
          <div className="modal-back" onClick={() => setSourcesOpen(false)}>
            <div className="modal" role="dialog" aria-label="Эх сурвалж" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head">
                <h2>Эх сурвалж</h2>
                <button className="btn small" onClick={() => setSourcesOpen(false)}>
                  Хаах (Esc)
                </button>
              </div>
              <ol className="sources">
                {SOURCES.map((src) => (
                  <li
                    key={src.id}
                    className={sourcesOpen === src.id ? 'focus' : ''}
                    ref={sourcesOpen === src.id ? (el) => el?.scrollIntoView({ block: 'center' }) : undefined}
                  >
                    <span className="src-n">[{src.id}]</span>
                    <div>
                      <div>{src.text}</div>
                      {src.url && (
                        <a href={src.url} target="_blank" rel="noreferrer">
                          {src.url}
                        </a>
                      )}
                      {src.note && <div className="src-note">{src.note}</div>}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
