import { useEffect, useState } from 'react'
import type { ScreenOverlayData, StashView } from '../../shared/types'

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
      {data.stash && <StashTotal stash={data.stash} />}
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

/** Aba de moedas: valor de cada pilha no pé do espaço e o total no vão livre da aba. */
function StashTotal({ stash }: { stash: StashView }): React.JSX.Element {
  const { area } = stash
  const partial = stash.missing.length > 0
  return (
    <>
      {stash.stacks.map((s, i) => (
        <div
          key={i}
          className={`stash-stack${s.ok ? '' : ' stash-stack-missing'}`}
          style={{ left: s.x, top: s.y + s.height, width: s.width, fontSize: s.width * 0.2 }}
        >
          <span>{s.text}</span>
        </div>
      ))}
      <div
        className={`stash-total${partial ? ' stash-total-partial' : ''}`}
        style={{ left: area.x, top: area.y, width: area.width, minHeight: area.height, fontSize: area.width * 0.068 }}
      >
        <span>{partial ? 'Total parcial da aba' : 'Total da aba'}</span>
        <b>{stash.total}</b>
        <span>≈ {stash.exalted}</span>
        {partial && <em>Fora da soma: {stash.missing.join(', ')}</em>}
      </div>
    </>
  )
}
