import { useEffect, useState } from 'react'
import type { ScreenOverlayData } from '../../shared/types'

/** Etiquetas de preço desenhadas sobre a tela do jogo depois do Ctrl+Shift+D. */
export function ScreenLabels(): React.JSX.Element | null {
  const [data, setData] = useState<ScreenOverlayData | null>(null)
  useEffect(() => window.overlay.onScreen(setData), [])
  if (!data) return null
  return (
    <div className="screen">
      {data.status && data.region && (
        <div className="screen-region" style={{ left: data.region.x, top: data.region.y, width: data.region.width, height: data.region.height }}>
          <div className="screen-status">{data.status}</div>
        </div>
      )}
      {data.status && !data.region && <div className="screen-status screen-status-top">{data.status}</div>}
      {data.labels.map((l, i) => (
        <div
          key={i}
          className={`screen-label${l.best ? ' screen-label-best' : ''}`}
          style={{ left: l.x, top: l.y + l.height / 2 }}
          title={l.name}
        >
          <span className={l.exalted > 0 ? 'screen-label-price' : 'screen-label-none'}>{l.price}</span>
          {l.total && <span className="screen-label-total">{l.total}</span>}
          <span className="screen-label-name">{l.name}</span>
        </div>
      ))}
    </div>
  )
}
