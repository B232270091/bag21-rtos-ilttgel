import * as THREE from 'three'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { DEVICES, type DeviceId } from '../data/devices'
import { SHOTS } from './shots'
import type { DeviceClick, DisplayScreen, SceneView, ShotId } from './types'

const BG = '#e9ebe6'
const CAMERA_MS = 800 // 0.6–1 с хооронд
const WATER_MS = 1600

const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2)

interface DeviceEntry {
  id: DeviceId
  group: THREE.Group
  meshes: THREE.Mesh[]
  baseEmissive: THREE.Color[]
  halo: THREE.Group
  haloEdges: THREE.LineSegments
  haloFill: THREE.Mesh
  label: CSS2DObject
  labelEl: HTMLDivElement
  labelName: HTMLDivElement
  labelStatus: HTMLDivElement
}

interface CamState {
  pos: THREE.Vector3
  target: THREE.Vector3
  fov: number
  shift: number
}

/** Даалгаварт тохирсон энгийн геометрээр барьсан хүлэмж. */
export class GreenhouseScene {
  private renderer: THREE.WebGLRenderer
  private labelRenderer: CSS2DRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 200)
  private devices = new Map<DeviceId, DeviceEntry>()
  private raycaster = new THREE.Raycaster()
  private pointer = new THREE.Vector2()
  private raf = 0
  private dirty = true
  private disposed = false

  private cam: CamState
  private camFrom: CamState | null = null
  private camTo: CamState | null = null
  private camT0 = 0

  private water!: THREE.Mesh
  private waterLevel = 1
  private waterFrom = 1
  private waterTo = 1
  private waterT0 = 0
  private sensorLed!: THREE.Mesh
  private pumpLed!: THREE.Mesh
  private fanRotor!: THREE.Group
  private fanOn = false
  private pipeMeshes: THREE.Mesh[] = []
  private modemLed!: THREE.Mesh
  private sensorCable!: THREE.Mesh
  private screenCanvas = document.createElement('canvas')
  private screenTex: THREE.CanvasTexture
  private lastScreen = ''
  private view: SceneView | null = null
  private onClick: DeviceClick | null = null
  private hoverId: DeviceId | null = null

  private container: HTMLElement

  constructor(container: HTMLElement) {
    this.container = container
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.renderer.setClearColor(BG)
    this.renderer.domElement.className = 'gh-canvas'
    container.appendChild(this.renderer.domElement)

    this.labelRenderer = new CSS2DRenderer()
    this.labelRenderer.domElement.className = 'gh-labels'
    container.appendChild(this.labelRenderer.domElement)

    this.scene.background = new THREE.Color(BG)
    this.cam = { pos: new THREE.Vector3(12, 8, 15), target: new THREE.Vector3(0, 1, 0), fov: 34, shift: 0 }

    this.screenCanvas.width = 640
    this.screenCanvas.height = 400
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas)
    this.screenTex.colorSpace = THREE.SRGBColorSpace

    this.build()
    this.applyCamera()
    this.resize()

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove)
    this.loop()
    // Фонт ачаалагдсаны дараа дэлгэцийн бичвэрийг дахин зурна
    document.fonts?.ready.then(() => {
      this.lastScreen = ''
      if (this.view) this.drawScreen(this.view.display)
    })
  }

  // ---------------------------------------------------------------- build
  private mat(color: string, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.05, ...opts })
  }

  private box(w: number, h: number, d: number, color: string, opts?: Partial<THREE.MeshStandardMaterialParameters>) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), this.mat(color, opts))
    m.castShadow = true
    m.receiveShadow = true
    return m
  }

  /** Хоёр цэгийн хооронд цилиндр (хоолой, хүрээ) */
  private beam(a: THREE.Vector3, b: THREE.Vector3, r: number, material: THREE.Material) {
    const dir = new THREE.Vector3().subVectors(b, a)
    const len = dir.length()
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 10), material)
    m.position.copy(a).addScaledVector(dir, 0.5)
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    m.castShadow = true
    return m
  }

  private build() {
    const sc = this.scene
    sc.add(new THREE.HemisphereLight('#ffffff', '#b9c0b4', 1.25))
    const sun = new THREE.DirectionalLight('#ffffff', 1.7)
    sun.position.set(7, 12, 8)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const sh = sun.shadow.camera
    sh.left = -9
    sh.right = 9
    sh.top = 9
    sh.bottom = -9
    sun.shadow.bias = -0.0004
    sc.add(sun)

    // Газар
    const ground = new THREE.Mesh(new THREE.CircleGeometry(30, 64), this.mat('#dde1d9', { roughness: 1 }))
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    sc.add(ground)
    const slab = this.box(10.6, 0.15, 6.6, '#cbd0c7')
    slab.position.set(0, 0.075, 0)
    sc.add(slab)

    this.buildStructure()
    this.buildCrops()
    this.buildTank()
    this.buildPump()
    this.buildPipes()
    this.buildFan()
    this.buildTempSensor()
    this.buildControlPanel()
    this.buildDisplay()
    this.buildModem()

    for (const d of this.devices.values()) this.finishDevice(d)
  }

  private newDevice(id: DeviceId) {
    const group = new THREE.Group()
    group.name = id
    this.scene.add(group)
    const entry = { id, group } as DeviceEntry
    this.devices.set(id, entry)
    return group
  }

  private finishDevice(d: DeviceEntry) {
    d.meshes = []
    d.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const m = o as THREE.Mesh
        if (!Array.isArray(m.material)) m.material = (m.material as THREE.Material).clone()
        m.userData.device = d.id
        d.meshes.push(m)
      }
    })
    d.baseEmissive = d.meshes.map((m) => {
      const mm = m.material as THREE.MeshStandardMaterial
      return mm.emissive ? mm.emissive.clone() : new THREE.Color(0)
    })

    // Тодруулах хүрээ
    const bb = new THREE.Box3().setFromObject(d.group)
    const size = bb.getSize(new THREE.Vector3())
    const center = bb.getCenter(new THREE.Vector3())
    const pad = d.id === 'roof' || d.id === 'crops' || d.id === 'pipe' ? 0.04 : 0.12
    const geo = new THREE.BoxGeometry(size.x + pad, size.y + pad, size.z + pad)
    d.haloEdges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: '#000', transparent: true, opacity: 0.95 }))
    d.haloFill = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.1, depthWrite: false }))
    d.halo = new THREE.Group()
    d.halo.add(d.haloEdges, d.haloFill)
    d.halo.position.copy(center)
    d.halo.visible = false
    d.halo.raycast = () => {}
    d.haloEdges.raycast = () => {}
    d.haloFill.raycast = () => {}
    this.scene.add(d.halo)

    // Шошго
    const el = document.createElement('div')
    el.className = 'dev-label'
    const name = document.createElement('div')
    name.className = 'dl-name'
    name.textContent = DEVICES[d.id].name
    const status = document.createElement('div')
    status.className = 'dl-status'
    el.append(name, status)
    const label = new CSS2DObject(el)
    label.visible = false
    const anchor = LABEL_ANCHOR[d.id]
    label.position.set(anchor?.[0] ?? center.x, anchor?.[1] ?? bb.max.y + 0.18, anchor?.[2] ?? center.z)
    const ctr = LABEL_CENTER[d.id] ?? [0.5, 1]
    label.center.set(ctr[0], ctr[1])
    if (ctr[0] === 0) el.classList.add('side-r')
    if (ctr[0] === 1) el.classList.add('side-l')
    if (ctr[1] === 0) el.classList.add('below')
    this.scene.add(label)
    Object.assign(d, { label, labelEl: el, labelName: name, labelStatus: status })
  }

  private buildStructure() {
    const g = this.newDevice('roof')
    const frame = this.mat('#55645c', { metalness: 0.3, roughness: 0.5 })
    const glass = new THREE.MeshStandardMaterial({
      color: '#d4ebe4',
      transparent: true,
      opacity: 0.24,
      roughness: 0.1,
      metalness: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
    const L = 5
    const W = 3
    const eave = 2
    const ridge = 3.2
    const xs = [-5, -2.5, 0, 2.5, 5]
    for (const x of xs) {
      for (const z of [-W, W]) g.add(this.beam(new THREE.Vector3(x, 0.15, z), new THREE.Vector3(x, eave, z), 0.045, frame))
      g.add(this.beam(new THREE.Vector3(x, eave, -W), new THREE.Vector3(x, ridge, 0), 0.04, frame))
      g.add(this.beam(new THREE.Vector3(x, eave, W), new THREE.Vector3(x, ridge, 0), 0.04, frame))
    }
    g.add(this.beam(new THREE.Vector3(-L, ridge, 0), new THREE.Vector3(L, ridge, 0), 0.045, frame))
    for (const z of [-W, W]) g.add(this.beam(new THREE.Vector3(-L, eave, z), new THREE.Vector3(L, eave, z), 0.045, frame))

    // Тунгалаг дээвэр
    const slope = Math.hypot(W, ridge - eave)
    const ang = Math.atan2(ridge - eave, W)
    for (const sgn of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, slope), glass)
      p.position.set(0, (eave + ridge) / 2, (sgn * W) / 2)
      p.rotation.x = sgn > 0 ? -Math.PI / 2 + ang : Math.PI / 2 - ang
      p.renderOrder = 5
      g.add(p)
    }
    // Хана (тунгалаг)
    const wallMat = glass.clone()
    wallMat.opacity = 0.1
    for (const z of [-W, W]) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, eave - 0.15), wallMat)
      w.position.set(0, (eave + 0.15) / 2, z)
      w.renderOrder = 4
      g.add(w)
    }
    const shape = new THREE.Shape([
      new THREE.Vector2(-W, 0.15),
      new THREE.Vector2(W, 0.15),
      new THREE.Vector2(W, eave),
      new THREE.Vector2(0, ridge),
      new THREE.Vector2(-W, eave),
    ])
    for (const x of [-L, L]) {
      const e = new THREE.Mesh(new THREE.ShapeGeometry(shape), wallMat)
      e.rotation.y = Math.PI / 2
      e.position.set(x, 0, 0)
      e.renderOrder = 4
      g.add(e)
    }
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === glass) o.castShadow = false
    })
  }

  private buildCrops() {
    const g = this.newDevice('crops')
    const soil = this.mat('#8a6b4c', { roughness: 1 })
    const leafGeo = new THREE.IcosahedronGeometry(0.14, 1)
    const leaf = this.mat('#4b8b3f', { roughness: 0.9 })
    const positions: THREE.Vector3[] = []
    for (const z of [-1.7, 0, 1.7]) {
      const bed = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 0.9), soil)
      bed.position.set(1.1, 0.3, z)
      bed.castShadow = true
      bed.receiveShadow = true
      g.add(bed)
      for (let x = -1.9; x <= 4.2; x += 0.42) {
        for (const dz of [-0.22, 0.22]) positions.push(new THREE.Vector3(x, 0.6, z + dz))
      }
    }
    const inst = new THREE.InstancedMesh(leafGeo, leaf, positions.length)
    const m4 = new THREE.Matrix4()
    positions.forEach((p, i) => {
      const s = 0.75 + ((i * 37) % 10) / 30
      m4.compose(p, new THREE.Quaternion(), new THREE.Vector3(s, s * 1.1, s))
      inst.setMatrixAt(i, m4)
    })
    inst.castShadow = true
    g.add(inst)
  }

  private buildTank() {
    const g = this.newDevice('tank')
    const x = -4.1
    const z = -1.75
    const shell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.62, 1.7, 40, 1, true),
      new THREE.MeshStandardMaterial({ color: '#a9b4b0', transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false, roughness: 0.3 }),
    )
    shell.position.set(x, 1.0, z)
    shell.renderOrder = 3
    g.add(shell)
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 0.06, 40), this.mat('#6f7a76'))
    base.position.set(x, 0.18, z)
    g.add(base)
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.025, 8, 48), this.mat('#6f7a76'))
    rim.rotation.x = Math.PI / 2
    rim.position.set(x, 1.85, z)
    g.add(rim)
    const waterMat = new THREE.MeshStandardMaterial({ color: '#2f7fc1', transparent: true, opacity: 0.85, roughness: 0.2 })
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 1, 40), waterMat)
    water.position.set(x, 0.21, z)
    this.water = water
    g.add(water)
    this.setWaterMesh(1)

    // Түвшний мэдрэгч (дээд ирмэг дээр)
    const s = this.newDevice('levelSensor')
    const head = this.box(0.26, 0.14, 0.22, '#f1f2ee')
    head.position.set(x + 0.32, 1.95, z + 0.2)
    s.add(head)
    const rod = this.beam(new THREE.Vector3(x + 0.32, 1.9, z + 0.2), new THREE.Vector3(x + 0.32, 0.35, z + 0.2), 0.018, this.mat('#9aa39f', { metalness: 0.6 }))
    s.add(rod)
    this.sensorLed = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), new THREE.MeshStandardMaterial({ color: '#2fa84f', emissive: '#2fa84f', emissiveIntensity: 0.9 }))
    this.sensorLed.position.set(x + 0.32, 2.05, z + 0.2)
    s.add(this.sensorLed)
    // Мэдрэгчийн кабель (контроллер руу)
    this.sensorCable = this.beam(new THREE.Vector3(x + 0.45, 1.95, z + 0.2), new THREE.Vector3(-4.9, 1.95, -0.2), 0.015, this.mat('#2b2f2d'))
    s.add(this.sensorCable)
  }

  private setWaterMesh(level: number) {
    const h = Math.max(0.02, 1.55 * level)
    this.water.scale.set(1, h, 1)
    this.water.position.y = 0.21 + h / 2
  }

  private buildPump() {
    const g = this.newDevice('pump')
    const x = -3.0
    const z = -1.95
    const plate = this.box(0.7, 0.08, 0.42, '#5c6661')
    plate.position.set(x, 0.19, z)
    g.add(plate)
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.42, 24), this.mat('#2f6b54', { metalness: 0.3 }))
    motor.rotation.z = Math.PI / 2
    motor.position.set(x - 0.08, 0.42, z)
    motor.castShadow = true
    g.add(motor)
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 24), this.mat('#3e4a45', { metalness: 0.4 }))
    housing.rotation.z = Math.PI / 2
    housing.position.set(x + 0.2, 0.42, z)
    g.add(housing)
    this.pumpLed = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshStandardMaterial({ color: '#555', emissive: '#000' }))
    this.pumpLed.position.set(x - 0.08, 0.62, z)
    g.add(this.pumpLed)
  }

  private buildPipes() {
    const g = this.newDevice('pipe')
    const pm = this.mat('#3a403d', { roughness: 0.5 })
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
    const segs: [THREE.Vector3, THREE.Vector3][] = [
      [v(-3.55, 0.32, -1.85), v(-3.3, 0.42, -1.95)],
      [v(-2.78, 0.42, -1.95), v(-2.45, 0.42, -1.95)],
      [v(-2.45, 0.42, -1.95), v(-2.45, 0.5, -1.95)],
      [v(-2.45, 0.5, -1.95), v(-2.45, 0.5, 1.7)],
    ]
    for (const z of [-1.7, 0, 1.7]) segs.push([v(-2.45, 0.5, z), v(4.4, 0.5, z)])
    for (const [a, b] of segs) {
      const m = this.beam(a, b, 0.045, pm)
      this.pipeMeshes.push(m)
      g.add(m)
    }
  }

  private buildFan() {
    const g = this.newDevice('fan')
    const x = 4.98
    const y = 2.1
    const housing = this.box(0.18, 1.1, 1.1, '#cfd5d1')
    housing.position.set(x, y, 0)
    g.add(housing)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 10, 40), this.mat('#59625e', { metalness: 0.4 }))
    ring.rotation.y = Math.PI / 2
    ring.position.set(x - 0.11, y, 0)
    g.add(ring)
    const rotor = new THREE.Group()
    rotor.position.set(x - 0.13, y, 0)
    const bladeMat = this.mat('#7d8884', { metalness: 0.3 })
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.13), bladeMat)
      b.position.y = 0.2
      const holder = new THREE.Group()
      holder.rotation.x = (i * Math.PI) / 2
      b.rotation.y = 0.35
      holder.add(b)
      rotor.add(holder)
    }
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), this.mat('#3e4a45'))
    rotor.add(hub)
    this.fanRotor = rotor
    g.add(rotor)
  }

  private buildTempSensor() {
    const g = this.newDevice('tempSensor')
    const post = this.beam(new THREE.Vector3(1.0, 0.15, 0.85), new THREE.Vector3(1.0, 1.55, 0.85), 0.03, this.mat('#7b847f'))
    g.add(post)
    for (let i = 0; i < 4; i++) {
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.13 - i * 0.012, 0.13 - i * 0.012, 0.035, 20), this.mat('#f4f5f1'))
      disc.position.set(1.0, 1.58 + i * 0.05, 0.85)
      disc.castShadow = true
      g.add(disc)
    }
  }

  private buildControlPanel() {
    // Хананд бэхэлсэн хайрцаг (контроллер, реле, тэжээл)
    const enc = this.box(0.08, 1.0, 0.8, '#eceee9')
    enc.position.set(-4.95, 1.25, 0.55)
    this.scene.add(enc)

    const c = this.newDevice('controller')
    const board = this.box(0.05, 0.34, 0.44, '#24533c')
    board.position.set(-4.88, 1.52, 0.5)
    c.add(board)
    const chip = this.box(0.03, 0.14, 0.14, '#1b1e1d')
    chip.position.set(-4.85, 1.54, 0.46)
    c.add(chip)
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), new THREE.MeshStandardMaterial({ color: '#58d27a', emissive: '#2fa84f', emissiveIntensity: 1 }))
    led.position.set(-4.85, 1.64, 0.65)
    c.add(led)

    const r = this.newDevice('relay')
    const relay = this.box(0.07, 0.18, 0.16, '#2c3330')
    relay.position.set(-4.87, 1.13, 0.4)
    r.add(relay)
    const relayTop = this.box(0.02, 0.06, 0.1, '#e9b949')
    relayTop.position.set(-4.83, 1.17, 0.4)
    r.add(relayTop)

    const p = this.newDevice('power')
    const psu = this.box(0.07, 0.2, 0.22, '#8b938e', { metalness: 0.4 })
    psu.position.set(-4.87, 1.1, 0.75)
    p.add(psu)
  }

  private buildDisplay() {
    const g = this.newDevice('display')
    const x = -3.55
    const z = 2.25
    const pole = this.beam(new THREE.Vector3(x, 0.15, z), new THREE.Vector3(x, 1.25, z), 0.035, this.mat('#59625e'))
    g.add(pole)
    const foot = this.box(0.4, 0.04, 0.3, '#59625e')
    foot.position.set(x, 0.17, z)
    g.add(foot)
    const screen = new THREE.Group()
    screen.position.set(x, 1.5, z)
    screen.rotation.y = 0.9
    const frame = this.box(0.84, 0.56, 0.05, '#232826')
    screen.add(frame)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.49), new THREE.MeshBasicMaterial({ map: this.screenTex, toneMapped: false }))
    face.position.z = 0.028
    screen.add(face)
    g.add(screen)
  }

  private buildModem() {
    const g = this.newDevice('modem')
    const body = this.box(0.1, 0.12, 0.32, '#f4f5f1')
    body.position.set(-4.9, 1.98, 1.55)
    g.add(body)
    const am = this.mat('#2b2f2d')
    g.add(this.beam(new THREE.Vector3(-4.88, 2.04, 1.44), new THREE.Vector3(-4.82, 2.38, 1.4), 0.012, am))
    g.add(this.beam(new THREE.Vector3(-4.88, 2.04, 1.66), new THREE.Vector3(-4.82, 2.38, 1.7), 0.012, am))
    this.modemLed = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshStandardMaterial({ color: '#58d27a', emissive: '#2fa84f', emissiveIntensity: 1 }))
    this.modemLed.position.set(-4.84, 1.99, 1.55)
    g.add(this.modemLed)
  }

  // ---------------------------------------------------------------- display
  private drawScreen(d: DisplayScreen) {
    const key = `${d.title}|${d.line}|${d.tone}`
    if (key === this.lastScreen) return
    this.lastScreen = key
    const c = this.screenCanvas.getContext('2d')!
    const W = c.canvas.width
    const H = c.canvas.height
    const bg = { ok: '#163b2b', busy: '#1d2f4a', stale: '#3a3420', alarm: '#4a1d16' }[d.tone]
    c.fillStyle = bg
    c.fillRect(0, 0, W, H)
    c.fillStyle = 'rgba(255,255,255,0.65)'
    c.font = '600 30px "Noto Sans", sans-serif'
    c.fillText('Хүлэмж · 1-р бүс', 28, 52)
    c.fillStyle = '#ffffff'
    c.font = '700 56px "Noto Sans", sans-serif'
    wrap(c, d.title, 28, 140, W - 56, 64)
    c.font = '500 36px "Noto Sans", sans-serif'
    c.fillStyle = 'rgba(255,255,255,0.88)'
    wrap(c, d.line, 28, 280, W - 56, 44)
    this.screenTex.needsUpdate = true
    this.dirty = true
  }

  // ---------------------------------------------------------------- public
  setClickHandler(fn: DeviceClick | null) {
    this.onClick = fn
  }

  setView(v: SceneView) {
    const prev = this.view
    this.view = v
    // Камер
    const replay = !!prev && prev.camNonce !== v.camNonce
    if (!prev || replay || prev.shot !== v.shot || prev.panel !== v.panel) {
      const to = this.frameShot(v.shot, v.panel)
      if (!prev) {
        this.cam = to
        this.applyCamera()
      } else {
        if (replay) {
          // Гаднах ерөнхий харагдацаас дахин ойртоно
          this.cam = this.frameShot(v.shot === 'exterior' ? 'final' : 'exterior', v.panel)
        }
        this.camFrom = { pos: this.cam.pos.clone(), target: this.cam.target.clone(), fov: this.cam.fov, shift: this.cam.shift }
        this.camTo = to
        this.camT0 = performance.now()
      }
    }
    // Ус
    if (v.waterLevel !== this.waterTo) {
      this.waterFrom = this.waterLevel
      this.waterTo = v.waterLevel
      this.waterT0 = performance.now()
    }
    // LED-үүд
    const sm = this.sensorLed.material as THREE.MeshStandardMaterial
    const sc = v.sensorDisconnected ? '#7a7f7c' : v.waterAlarm ? '#d93a2b' : '#2fa84f'
    sm.color.set(sc)
    sm.emissive.set(v.sensorDisconnected ? '#000' : sc)
    this.sensorCable.visible = !v.sensorDisconnected
    const pmat = this.pumpLed.material as THREE.MeshStandardMaterial
    pmat.color.set(v.pumpOn ? '#58d27a' : '#4a4f4c')
    pmat.emissive.set(v.pumpOn ? '#2fa84f' : '#000')
    for (const m of this.pipeMeshes) (m.material as THREE.MeshStandardMaterial).color.set(v.pumpOn ? '#2f7fc1' : '#3a403d')
    const mm = this.modemLed.material as THREE.MeshStandardMaterial
    mm.color.set(v.networkDown ? '#d93a2b' : '#58d27a')
    mm.emissive.set(v.networkDown ? '#a8261b' : '#2fa84f')
    this.fanOn = v.fanOn

    // Тодрол ба шошго
    for (const d of this.devices.values()) {
      const col = v.highlights[d.id]
      d.halo.visible = !!col
      if (col) {
        ;(d.haloEdges.material as THREE.LineBasicMaterial).color.set(col)
        ;(d.haloFill.material as THREE.MeshBasicMaterial).color.set(col)
      }
      d.meshes.forEach((m, i) => {
        const mat = m.material as THREE.MeshStandardMaterial
        if (!mat.emissive || m === this.sensorLed || m === this.pumpLed || m === this.modemLed) return
        if (col && d.id !== 'roof' && d.id !== 'crops') mat.emissive.set(col).multiplyScalar(0.28)
        else mat.emissive.copy(d.baseEmissive[i])
      })
      const lab = v.labels[d.id]
      d.label.visible = !!lab
      d.labelEl.style.setProperty('--hl', col ?? '#1f4d36')
      d.labelEl.classList.toggle('hl', !!col)
      d.labelStatus.textContent = typeof lab === 'string' ? lab : ''
      d.labelStatus.style.display = typeof lab === 'string' && lab ? '' : 'none'
    }
    this.drawScreen(v.display)
    this.dirty = true
  }

  resize() {
    const w = this.container.clientWidth || 1920
    const h = this.container.clientHeight || 1080
    const rect = this.container.getBoundingClientRect()
    const scale = rect.width / w || 1
    this.renderer.setPixelRatio(Math.min(2, Math.max(0.5, window.devicePixelRatio * scale)))
    this.renderer.setSize(w, h, false)
    this.renderer.domElement.style.width = `${w}px`
    this.renderer.domElement.style.height = `${h}px`
    this.labelRenderer.setSize(w, h)
    this.camera.aspect = w / h
    this.applyCamera()
    this.dirty = true
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove)
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (m.geometry) m.geometry.dispose()
      if (m.material) (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose())
    })
    this.screenTex.dispose()
    this.renderer.dispose()
    this.renderer.domElement.remove()
    this.labelRenderer.domElement.remove()
  }

  /** Төхөөрөмжүүдийн хайрцгийг зүүн талын харагдах хэсэгт багтаах камер */
  private frameShot(id: ShotId, panel: number): CamState {
    const shot = SHOTS[id]
    const box = new THREE.Box3()
    for (const d of shot.fit) {
      const e = this.devices.get(d)
      if (e) box.union(new THREE.Box3().setFromObject(e.group))
    }
    const pad = shot.pad ?? 0.3
    box.min.addScalar(-pad)
    box.max.addScalar(pad)
    box.max.y += 0.55 // шошгонд зай
    const center = box.getCenter(new THREE.Vector3())
    const dir = new THREE.Vector3(...shot.dir).normalize()
    const forward = dir.clone().negate()
    const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
    const up = new THREE.Vector3().crossVectors(right, forward).normalize()
    const tanV = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2)) * 0.86
    const tanH = Math.tan(THREE.MathUtils.degToRad(shot.fov / 2)) * this.camera.aspect * (1 - panel) * 0.86
    let dist = 0
    for (let i = 0; i < 8; i++) {
      const c = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(center)
      const x = Math.abs(c.dot(right))
      const y = Math.abs(c.dot(up))
      const z = c.dot(forward)
      dist = Math.max(dist, x / tanH - z, y / tanV - z)
    }
    return { pos: center.clone().addScaledVector(dir, dist), target: center, fov: shot.fov, shift: panel / 2 }
  }

  // ---------------------------------------------------------------- internals
  private applyCamera() {
    const c = this.camera
    c.fov = this.cam.fov
    c.position.copy(this.cam.pos)
    c.lookAt(this.cam.target)
    // Самбарын өргөний хагасаар дүрсийн төвийг зүүн тийш шилжүүлнэ
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(c.fov / 2))
    c.filmOffset = this.cam.shift * c.aspect * 2 * tanHalf * c.getFilmWidth()
    c.updateProjectionMatrix()
  }

  private loop = () => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const now = performance.now()
    if (this.camFrom && this.camTo) {
      const k = Math.min(1, (now - this.camT0) / CAMERA_MS)
      const e = easeInOut(k)
      this.cam.pos.lerpVectors(this.camFrom.pos, this.camTo.pos, e)
      this.cam.target.lerpVectors(this.camFrom.target, this.camTo.target, e)
      this.cam.fov = this.camFrom.fov + (this.camTo.fov - this.camFrom.fov) * e
      this.cam.shift = this.camFrom.shift + (this.camTo.shift - this.camFrom.shift) * e
      this.applyCamera()
      if (k >= 1) {
        this.camFrom = null
        this.camTo = null
      }
      this.dirty = true
    }
    if (this.waterLevel !== this.waterTo) {
      const k = Math.min(1, (now - this.waterT0) / WATER_MS)
      this.waterLevel = k >= 1 ? this.waterTo : this.waterFrom + (this.waterTo - this.waterFrom) * easeInOut(k)
      this.setWaterMesh(this.waterLevel)
      this.dirty = true
    }
    if (this.fanOn) {
      this.fanRotor.rotation.x += 0.12
      this.dirty = true
    }
    if (this.dirty) {
      this.dirty = false
      this.renderer.render(this.scene, this.camera)
      this.labelRenderer.render(this.scene, this.camera)
    }
  }

  private pick(ev: PointerEvent): DeviceId | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    this.pointer.set(((ev.clientX - rect.left) / rect.width) * 2 - 1, -((ev.clientY - rect.top) / rect.height) * 2 + 1)
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const targets: THREE.Object3D[] = []
    for (const d of this.devices.values()) if (d.id !== 'roof') targets.push(d.group)
    const hits = this.raycaster.intersectObjects(targets, true)
    for (const h of hits) {
      const id = h.object.userData.device as DeviceId | undefined
      if (id) return id
    }
    return null
  }

  private handlePointerDown = (ev: PointerEvent) => {
    const id = this.pick(ev)
    if (id && this.onClick) this.onClick(id)
  }

  private handlePointerMove = (ev: PointerEvent) => {
    const id = this.onClick ? this.pick(ev) : null
    if (id !== this.hoverId) {
      this.hoverId = id
      this.renderer.domElement.style.cursor = id && id !== 'crops' ? 'pointer' : 'default'
    }
  }
}

/** Шошгоны байрлал (тусгай тохиолдол) */
const LABEL_ANCHOR: Partial<Record<DeviceId, [number, number, number]>> = {
  tank: [-4.35, 2.0, -1.75],
  levelSensor: [-3.78, 2.4, -1.75],
  pump: [-2.95, 0.12, -1.95],
  roof: [0, 3.4, 0],
  crops: [2.6, 0.85, 1.7],
  pipe: [1.6, 0.6, -1.7],
  controller: [-4.86, 1.78, 0.5],
  relay: [-4.84, 1.13, 0.22],
  power: [-4.84, 1.08, 0.92],
  modem: [-4.86, 2.45, 1.55],
}

/** Шошгоны тулгуур цэг (0.5,1 = дээр төвд) */
const LABEL_CENTER: Partial<Record<DeviceId, [number, number]>> = {
  relay: [0, 0.5],
  pump: [0.5, 0],
  power: [1, 0.5],
}

function wrap(c: CanvasRenderingContext2D, text: string, x: number, y: number, maxW: number, lh: number) {
  const words = text.split(' ')
  let line = ''
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (c.measureText(test).width > maxW && line) {
      c.fillText(line, x, y)
      line = w
      y += lh
    } else line = test
  }
  if (line) c.fillText(line, x, y)
}

export function webglAvailable(): boolean {
  if (new URLSearchParams(location.search).has('nowebgl')) return false
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}
