import { useEffect, useRef, useState } from 'react'
import { SLIDES, TOTAL_SECONDS, fmtTime } from './data/content'
import { CHANNEL, type PresenterMsg } from './sync'

/** Тусдаа цонхонд нээгдэх илтгэгчийн харагдац: тэмдэглэл, таймер, удирдлага. */
export default function Presenter() {
  const [slide, setSlide] = useState(0)
  const [step, setStep] = useState(0)
  const [timerStart, setTimerStart] = useState<number | null>(null)
  const [now, setNow] = useState(Date.now())
  const [linked, setLinked] = useState(false)
  const chan = useRef<BroadcastChannel | null>(null)

  useEffect(() => {
    const c = new BroadcastChannel(CHANNEL)
    chan.current = c
    c.onmessage = (ev: MessageEvent<PresenterMsg>) => {
      if (ev.data.type === 'state') {
        setSlide(ev.data.slide)
        setStep(ev.data.step)
        setTimerStart(ev.data.timerStart)
        setLinked(true)
      }
    }
    c.postMessage({ type: 'hello' } satisfies PresenterMsg)
    const id = setInterval(() => setNow(Date.now()), 250)
    return () => {
      c.close()
      clearInterval(id)
    }
  }, [])

  const send = (cmd: 'next' | 'prev' | 'start' | 'reset') => chan.current?.postMessage({ type: 'cmd', cmd } satisfies PresenterMsg)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') send('next')
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') send('prev')
      if (e.key === 'r' || e.key === 'R') send('reset')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const meta = SLIDES[slide]
  const nextMeta = SLIDES[slide + 1]
  const elapsed = timerStart === null ? 0 : (now - timerStart) / 1000
  const win = meta.window
  return (
    <div className="presenter">
      <header>
        <div>
          <div className="p-kicker">{win ? `${slide + 1} / 8 · ${fmtTime(win[0])}–${fmtTime(win[1])}` : 'Нэмэлт'}</div>
          <h1>{meta.title}</h1>
          {meta.steps > 0 && (
            <div className="p-step">
              Алхам {step} / {meta.steps}
            </div>
          )}
        </div>
        <div className={'p-clock' + (win && timerStart !== null && elapsed > win[1] ? ' over' : '')}>
          {timerStart === null ? (
            <button className="btn primary" onClick={() => send('start')}>
              ▶ Илтгэл эхлүүлэх
            </button>
          ) : (
            <>
              {fmtTime(elapsed)} <small>/ {fmtTime(TOTAL_SECONDS)}</small>
            </>
          )}
        </div>
      </header>
      {!linked && <div className="p-warn">Үндсэн цонхтой холбогдож байна… (үндсэн цонхыг нээлттэй байлгана уу)</div>}
      <ol className="p-notes">
        {meta.notes.map((n, i) => (
          <li key={i}>{n}</li>
        ))}
      </ol>
      <footer>
        <button className="btn" onClick={() => send('prev')}>
          ← Өмнөх
        </button>
        <button className="btn" onClick={() => send('reset')}>
          Дахин эхлүүлэх (R)
        </button>
        <button className="btn primary" onClick={() => send('next')}>
          Дараах →
        </button>
        <span className="p-next">Дараагийнх: {nextMeta ? nextMeta.title : '—'}</span>
      </footer>
    </div>
  )
}
