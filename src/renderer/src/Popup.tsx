import { useEffect, useState } from 'react'
import { formatPrice } from '../../shared/lookup'
import type { PopupData, TradeResult } from '../../shared/types'

function TradeBlock({ trade, divine }: { trade: TradeResult; divine: number }): React.JSX.Element {
  const fmt = (ex: number): string => formatPrice({ exalted: ex, divine: ex / divine })
  switch (trade.kind) {
    case 'searching':
      return <div className="popup-note">Buscando no trade…</div>
    case 'wait':
      return <div className="popup-note">Limite de buscas do trade: tente de novo em {trade.seconds}s.</div>
    case 'error':
      return <div className="popup-note">Trade: {trade.message}</div>
    case 'listings':
      if (!trade.total) return <div className="popup-note">Nenhum anúncio parecido no trade agora.</div>
      return (
        <>
          <div className="popup-price">{trade.min !== null ? `a partir de ${fmt(trade.min)}` : '—'}</div>
          {trade.suggested !== null && <div className="popup-sell">Venda sugerida: {fmt(trade.suggested)}</div>}
          <div className="popup-sub">
            {trade.median !== null && `mediana dos 10 mais baratos: ${fmt(trade.median)} · `}
            {trade.total.toLocaleString('pt-BR')} anúncios
            {trade.mods ? ` · ${trade.mods} mods comparados` : ''}
            {trade.relaxed ? ' (busca folgada)' : ''}
          </div>
          <div className="popup-sub">Bandeja › “Abrir última busca do trade” para ver no site</div>
        </>
      )
  }
}

const ago = (iso: string | null): string => {
  if (!iso) return 'sem tabela de preços'
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000)
  return min < 1 ? 'preços de agora' : min < 120 ? `preços de ${min} min atrás` : `preços de ${Math.round(min / 60)} h atrás`
}

/** Etiqueta de preço mostrada ao lado do mouse depois do Ctrl+D. */
export function Popup(): React.JSX.Element | null {
  const [data, setData] = useState<PopupData | null>(null)
  useEffect(() => window.overlay.onPopup(setData), [])
  if (!data) return null
  const r = data.result
  const item = r.item

  return (
    <div className="popup">
      <div className="popup-name">
        {item.name}
        {item.stackSize > 1 && <span className="popup-qty"> ×{item.stackSize}</span>}
      </div>
      {data.englishName && data.englishName !== item.name && <div className="popup-sub">{data.englishName}</div>}
      {r.kind === 'priced' && (
        <>
          <div className="popup-price">{r.total ?? r.unit}</div>
          <div className="popup-sell">
            Venda sugerida: {formatPrice({ exalted: r.entry.exalted * 0.95, divine: r.entry.divine * 0.95 })}
            {item.stackSize > 1 ? ' cada' : ''}
          </div>
          {r.total && <div className="popup-sub">{r.unit} cada</div>}
          <div className="popup-sub">
            {r.entry.exalted.toLocaleString('pt-BR')} ex · {r.entry.divine.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} div
            {r.entry.variant ? ` · ${r.entry.variant}` : ''}
          </div>
        </>
      )}
      {r.kind === 'unknown' && !data.trade && <div className="popup-note">Sem preço no poe.ninja para este item.</div>}
      {data.trade && <TradeBlock trade={data.trade} divine={data.divineInExalted ?? 300} />}
      <div className="popup-foot">{data.trade ? 'trade ao vivo' : ago(data.fetchedAt)} · Esc fecha</div>
    </div>
  )
}
