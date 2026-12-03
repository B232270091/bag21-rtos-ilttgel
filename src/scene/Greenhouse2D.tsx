import { DEVICES, type DeviceId } from '../data/devices'
import type { DeviceClick, SceneView } from './types'

/** WebGL ажиллахгүй үеийн 2D схем — 3D-тэй ижил SceneView-оос зурна. */
export function Greenhouse2D({ view, onDevice }: { view: SceneView; onDevice: DeviceClick }) {
  const hl = (d: DeviceId) => view.highlights[d]
  const stroke = (d: DeviceId) => hl(d) ?? '#4b5a53'
  const sw = (d: DeviceId) => (hl(d) ? 5 : 2)
  const fillHl = (d: DeviceId, base: string) => (hl(d) ? `color-mix(in srgb, ${hl(d)} 18%, ${base})` : base)
  const dev = (d: DeviceId, children: React.ReactNode) => (
    <g className="g2-dev" data-device={d} onClick={() => onDevice(d)} role="button" aria-label={DEVICES[d].name}>
      {children}
    </g>
  )
  const label = (d: DeviceId, x: number, y: number, anchor: 'start' | 'middle' | 'end' = 'middle') => {
    const status = view.labels[d]
    return (
      <g className={'g2-label' + (hl(d) ? ' hl' : '')} pointerEvents="none">
        <text x={x} y={y} textAnchor={anchor} fill={hl(d) ?? '#26302b'}>
          {DEVICES[d].name}
        </text>
        {typeof status === 'string' && status && (
          <text x={x} y={y + 22} textAnchor={anchor} className="g2-status">
            {status}
          </text>
        )}
      </g>
    )
  }
  const lvl = Math.max(0.02, view.waterLevel)
  const ledColor = view.sensorDisconnected ? '#8a8f8c' : view.waterAlarm ? '#d93a2b' : '#2fa84f'
  const screenBg = { ok: '#163b2b', busy: '#1d2f4a', stale: '#3a3420', alarm: '#4a1d16' }[view.display.tone]

  return (
    <div className="gh-host g2-host" data-renderer="svg" style={{ width: `${(1 - view.panel) * 100}%` }}>
      <svg viewBox="0 0 900 660" className="g2-svg" role="img" aria-label="Хүлэмжийн 2D схем">
        <line x1="10" y1="600" x2="890" y2="600" stroke="#9aa39d" strokeWidth="3" />
        {dev(
          'roof',
          <polygon points="40,600 40,260 450,110 860,260 860,600" fill="rgba(212,235,228,0.35)" stroke={stroke('roof')} strokeWidth={sw('roof') + 1} />,
        )}
        {label('roof', 600, 160, 'start')}

        {dev(
          'crops',
          <g>
            <rect x="520" y="560" width="320" height="34" rx="6" fill={fillHl('crops', '#8a6b4c')} stroke={stroke('crops')} strokeWidth={sw('crops')} />
            {Array.from({ length: 11 }, (_, i) => (
              <circle key={i} cx={540 + i * 28} cy={548} r={13} fill="#4b8b3f" />
            ))}
          </g>,
        )}
        {label('crops', 680, 530)}

        {dev(
          'pipe',
          <path
            d="M190 580 H215 M295 575 H860"
            fill="none"
            stroke={hl('pipe') ?? (view.pumpOn ? '#2f7fc1' : '#3a403d')}
            strokeWidth={hl('pipe') ? 9 : 7}
          />,
        )}
        {label('pipe', 470, 630)}

        {dev(
          'tank',
          <g>
            <rect x="70" y="420" width="120" height="170" rx="6" fill={fillHl('tank', '#eef1ef')} stroke={stroke('tank')} strokeWidth={sw('tank')} />
            <rect x="76" y={584 - 158 * lvl} width="108" height={158 * lvl} fill="#2f7fc1" opacity="0.85" />
          </g>,
        )}
        {label('tank', 130, 620)}

        {dev(
          'levelSensor',
          <g>
            <rect x="140" y="398" width="44" height="22" rx="3" fill={fillHl('levelSensor', '#f6f7f3')} stroke={stroke('levelSensor')} strokeWidth={sw('levelSensor')} />
            <circle cx="162" cy="390" r="8" fill={ledColor} />
            {!view.sensorDisconnected && <path d="M184 404 C 230 404, 230 330, 240 330" fill="none" stroke="#2b2f2d" strokeWidth="2" />}
          </g>,
        )}
        {label('levelSensor', 196, 405, 'start')}

        {dev(
          'pump',
          <g>
            <rect x="215" y="548" width="80" height="44" rx="6" fill={fillHl('pump', '#cfe0d8')} stroke={stroke('pump')} strokeWidth={sw('pump')} />
            <circle cx="255" cy="540" r="7" fill={view.pumpOn ? '#2fa84f' : '#555'} />
          </g>,
        )}
        {label('pump', 255, 525)}

        <rect x="62" y="270" width="200" height="100" rx="6" fill="#eceee9" stroke="#9aa39d" strokeWidth="2" />
        {dev('controller', <rect x="72" y="282" width="80" height="60" rx="4" fill={fillHl('controller', '#24533c')} stroke={stroke('controller')} strokeWidth={sw('controller')} />)}
        {label('controller', 112, 262)}
        {dev('relay', <rect x="160" y="300" width="38" height="44" rx="3" fill={fillHl('relay', '#2c3330')} stroke={stroke('relay')} strokeWidth={sw('relay')} />)}
        {label('relay', 179, 294)}
        {dev('power', <rect x="206" y="300" width="44" height="56" rx="3" fill={fillHl('power', '#8b938e')} stroke={stroke('power')} strokeWidth={sw('power')} />)}
        {label('power', 262, 352, 'start')}

        {dev(
          'modem',
          <g>
            <rect x="280" y="268" width="66" height="30" rx="4" fill={fillHl('modem', '#f4f5f1')} stroke={stroke('modem')} strokeWidth={sw('modem')} />
            <line x1="290" y1="268" x2="284" y2="236" stroke="#2b2f2d" strokeWidth="3" />
            <line x1="336" y1="268" x2="342" y2="236" stroke="#2b2f2d" strokeWidth="3" />
            <circle cx="313" cy="283" r="6" fill={view.networkDown ? '#d93a2b' : '#2fa84f'} />
          </g>,
        )}
        {label('modem', 313, 226)}

        {dev(
          'display',
          <g>
            <line x1="510" y1="430" x2="510" y2="600" stroke="#59625e" strokeWidth="6" />
            <rect x="435" y="330" width="150" height="100" rx="6" fill={screenBg} stroke={stroke('display')} strokeWidth={sw('display') + 1} />
            <text x="447" y="368" fill="#fff" fontSize="18" fontWeight="700">
              {view.display.title.slice(0, 16)}
            </text>
            <text x="447" y="396" fill="rgba(255,255,255,.85)" fontSize="13">
              {view.display.line.slice(0, 22)}
            </text>
          </g>,
        )}
        {label('display', 510, 318)}

        {dev(
          'tempSensor',
          <g>
            <line x1="690" y1="470" x2="690" y2="540" stroke="#7b847f" strokeWidth="5" />
            <rect x="672" y="446" width="36" height="28" rx="5" fill={fillHl('tempSensor', '#f4f5f1')} stroke={stroke('tempSensor')} strokeWidth={sw('tempSensor')} />
          </g>,
        )}
        {label('tempSensor', 690, 432)}

        {dev(
          'fan',
          <g>
            <circle cx="800" cy="330" r="44" fill={fillHl('fan', '#cfd5d1')} stroke={stroke('fan')} strokeWidth={sw('fan')} />
            <path d="M800 330 L800 296 M800 330 L834 330 M800 330 L800 364 M800 330 L766 330" stroke="#59625e" strokeWidth="8" strokeLinecap="round" />
          </g>,
        )}
        {label('fan', 800, 270)}
      </svg>
      <div className="g2-note">WebGL ажиллахгүй тул 2D схем харуулж байна</div>
    </div>
  )
}
