import { useCallback, useEffect, useRef, useState } from 'react'
import { EVENT_TIMES, SIM_END, SIM_RATE } from './data/schedule'

export interface SimApi {
  t: number
  playing: boolean
  play: () => void
  pause: () => void
  toggle: () => void
  nextEvent: () => void
  reset: () => void
}

/** Загварын цаг: 43 мс-ийг ~12 секундэд тоглуулна. Бүх дүрслэл энэ t-ээс. */
export function useSim(): SimApi {
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const tRef = useRef(0)
  const raf = useRef(0)
  const last = useRef(0)

  const set = (v: number) => {
    tRef.current = v
    setT(v)
  }

  useEffect(() => {
    if (!playing) return
    last.current = performance.now()
    const step = (now: number) => {
      const dt = (now - last.current) / 1000
      last.current = now
      const nt = Math.min(SIM_END, tRef.current + dt * SIM_RATE)
      set(nt)
      if (nt >= SIM_END) {
        setPlaying(false)
        return
      }
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf.current)
  }, [playing])

  const play = useCallback(() => {
    if (tRef.current >= SIM_END) set(0)
    setPlaying(true)
  }, [])
  const pause = useCallback(() => setPlaying(false), [])
  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && tRef.current >= SIM_END) set(0)
      return !p
    })
  }, [])
  const nextEvent = useCallback(() => {
    setPlaying(false)
    const nt = EVENT_TIMES.find((e) => e > tRef.current + 1e-6)
    set(nt ?? SIM_END)
  }, [])
  const reset = useCallback(() => {
    setPlaying(false)
    set(0)
  }, [])

  return { t, playing, play, pause, toggle, nextEvent, reset }
}
