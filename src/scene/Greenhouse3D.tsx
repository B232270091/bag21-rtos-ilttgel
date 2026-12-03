import { useEffect, useRef } from 'react'
import { GreenhouseScene } from './GreenhouseScene'
import type { DeviceClick, SceneView } from './types'

export function Greenhouse3D({ view, onDevice, onError }: { view: SceneView; onDevice: DeviceClick; onError: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const sceneRef = useRef<GreenhouseScene | null>(null)

  useEffect(() => {
    const el = host.current!
    let scene: GreenhouseScene
    try {
      scene = new GreenhouseScene(el)
    } catch (e) {
      console.error('WebGL эхлүүлж чадсангүй', e)
      onError()
      return
    }
    sceneRef.current = scene
    const ro = new ResizeObserver(() => scene.resize())
    ro.observe(el)
    const onWin = () => scene.resize()
    window.addEventListener('resize', onWin)
    const canvas = el.querySelector('canvas')
    const lost = (ev: Event) => {
      ev.preventDefault()
      onError()
    }
    canvas?.addEventListener('webglcontextlost', lost)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', onWin)
      canvas?.removeEventListener('webglcontextlost', lost)
      scene.dispose()
      sceneRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    sceneRef.current?.setView(view)
  }, [view])

  useEffect(() => {
    sceneRef.current?.setClickHandler(onDevice)
  }, [onDevice])

  return <div ref={host} className="gh-host" data-renderer="webgl" />
}
