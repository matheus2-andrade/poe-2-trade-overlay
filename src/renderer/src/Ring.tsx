import { useEffect, useState } from 'react'
import { DEFAULT_RING, dragHandle, handlePoint, resize, ringMetres, ringPath, type RingHandle, type RingSettings, type RingView, type Size } from '../../shared/ring'
import { decimal } from './format'

function useScreen(): Size {
  const read = (): Size => ({ width: window.innerWidth, height: window.innerHeight })
  const [size, setSize] = useState(read)
  useEffect(() => {
    const onResize = (): void => setSize(read())
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return size
}

/** Anéis de alcance sobre o jogo e, durante o ajuste, o print congelado com as alças. */
export function Ring(): React.JSX.Element | null {
  const [view, setView] = useState<RingView | null>(null)
  useEffect(() => window.overlay.onRing(setView), [])
  const screen = useScreen()
  if (!view) return null
  if (view.shot) return <Adjusting key={view.shot} view={view} shot={view.shot} screen={screen} />
  const { ring } = view
  const shown = ring.skills.filter((s) => s.on)
  const widest = Math.max(0, ...shown.map(ringMetres))
  const front = handlePoint(ring, screen, widest, 'flat')
  return (
    <div className="screen">
      <svg width={screen.width} height={screen.height}>
        {shown.map((s, i) => (
          <Circle key={i} d={ringPath(ring, screen, ringMetres(s))} color={s.color} />
        ))}
      </svg>
      {/* Com mais de um anel, o nome diz qual é qual. */}
      {shown.length > 1 &&
        shown.map((s, i) => {
          const side = handlePoint(ring, screen, ringMetres(s), 'size')
          return (
            s.name && (
              <div key={i} className="ring-name" style={{ left: side.x + 6, top: side.y, color: s.color }}>
                {s.name}
              </div>
            )
          )
        })}
      {!shown.length && (
        <div className="ring-note" style={{ left: front.x, top: front.y + 10 }}>
          Nenhuma habilidade ligada na aba Alcance
        </div>
      )}
      {shown.length > 0 && !ring.calibrated && (
        <div className="ring-note" style={{ left: front.x, top: front.y + 10 }}>
          Tamanho estimado{view.adjustKey && `: ajuste com ${view.adjustKey}`}
        </div>
      )}
    </div>
  )
}

/** Traço com borda escura, para aparecer tanto no fogo quanto no chão escuro. */
function Circle({ d, color, dashed }: { d: string; color: string; dashed?: boolean }): React.JSX.Element {
  const dash = dashed ? '10 8' : undefined
  return (
    <g fill="none" strokeDasharray={dash}>
      <path d={d} stroke="#000" strokeOpacity={0.55} strokeWidth={5} />
      <path d={d} stroke={color} strokeOpacity={0.9} strokeWidth={2.5} />
    </g>
  )
}

const HANDLES: Record<RingHandle, string> = { move: 'Mover o anel', size: 'Mudar o tamanho', flat: 'Mudar o achatamento' }

function Adjusting({ view, shot, screen }: { view: RingView; shot: string; screen: Size }): React.JSX.Element {
  const [ring, setRing] = useState<RingSettings>(view.ring)
  const [dragging, setDragging] = useState<RingHandle | null>(null)
  const change = (patch: Partial<RingSettings>): void => setRing((r) => ({ ...r, ...patch }))
  const setReference = (metres: number): void => change({ reference: Math.min(20, Math.max(0.5, Math.round(metres * 10) / 10)) })
  const drag = (e: React.PointerEvent): void => {
    if (dragging) setRing((r) => ({ ...r, ...dragHandle(r, screen, r.reference, dragging, { x: e.clientX, y: e.clientY }) }))
  }
  return (
    <div className="ring-adjust" onWheel={(e) => setRing((r) => ({ ...r, ...resize(r, e.deltaY < 0 ? 1.005 : 1 / 1.005) }))}>
      <img src={shot} alt="" draggable={false} />
      <svg width={screen.width} height={screen.height} onPointerMove={drag} onPointerUp={() => setDragging(null)} onPointerCancel={() => setDragging(null)}>
        {ring.skills.map((s, i) => s.on && <Circle key={i} d={ringPath(ring, screen, ringMetres(s))} color={s.color} dashed />)}
        <Circle d={ringPath(ring, screen, ring.reference)} color="#ffd54a" />
        {(Object.keys(HANDLES) as RingHandle[]).map((h) => {
          const p = handlePoint(ring, screen, ring.reference, h)
          return (
            <circle
              key={h}
              className={`ring-handle ring-handle-${h}`}
              cx={p.x}
              cy={p.y}
              r={9}
              onPointerDown={(e) => {
                // O resto do arrasto é ouvido no svg, mesmo com o mouse fora da alça.
                e.currentTarget.ownerSVGElement?.setPointerCapture(e.pointerId)
                setDragging(h)
              }}
            >
              <title>{HANDLES[h]}</title>
            </circle>
          )
        })}
      </svg>
      <div className="ring-panel" onWheel={(e) => e.stopPropagation()}>
        <h2>Ajustar o tamanho</h2>
        <p>
          Faça o anel <b className="ring-ref">amarelo</b> coincidir com o círculo de Presença do print. Alça do meio move, a da direita muda o tamanho e a de
          baixo o achatamento. A roda do mouse muda o tamanho aos poucos.
        </p>
        <div className="ring-reference">
          <span>Raio do círculo do jogo</span>
          <button className="ghost small" aria-label="Diminuir o raio" onClick={() => setReference(ring.reference - 0.1)}>
            −
          </button>
          <b>{decimal(ring.reference)} m</b>
          <button className="ghost small" aria-label="Aumentar o raio" onClick={() => setReference(ring.reference + 0.1)}>
            +
          </button>
        </div>
        <p>A Presença tem 4 m, se nada no personagem muda a área dela. O tracejado mostra as suas habilidades ligadas.</p>
        <div className="ring-actions">
          <button
            className="ghost"
            onClick={() => change({ x: DEFAULT_RING.x, y: DEFAULT_RING.y, metre: DEFAULT_RING.metre, flat: DEFAULT_RING.flat, reference: DEFAULT_RING.reference })}
          >
            Voltar ao padrão
          </button>
          <button className="ghost" onClick={() => void window.overlay.endRing(null)}>
            Cancelar
          </button>
          {/* Um painel aberto desloca o personagem para o lado: a posição horizontal do print não vale para o jogo com tudo fechado. */}
          <button onClick={() => void window.overlay.endRing({ ...ring, x: DEFAULT_RING.x, calibrated: true })}>Salvar</button>
        </div>
      </div>
    </div>
  )
}
