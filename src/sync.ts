export const CHANNEL = 'bag21-rtos-presenter'

export type PresenterMsg =
  | { type: 'state'; slide: number; step: number; timerStart: number | null }
  | { type: 'hello' }
  | { type: 'cmd'; cmd: 'next' | 'prev' | 'start' | 'reset' | 'goto'; slide?: number }
