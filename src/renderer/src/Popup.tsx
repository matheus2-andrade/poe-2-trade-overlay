import { useEffect, useState } from 'react'
import { gamePrice, salePrice, type Rates } from '../../shared/money'
import type { PopupData, TradeResult } from '../../shared/types'

function TradeBlock({ trade, rates, gem }: { trade: TradeResult; rates: Rates; gem?: string }): React.JSX.Element {
  const fmt = (ex: number): string => gamePrice(ex, rates)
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
          {trade.suggested !== null && <div className="popup-sell">Venda sugerida: {salePrice(trade.suggested, rates)}</div>}
          <div className="popup-sub">
            {trade.median !== null && `mediana dos 10 mais baratos: ${fmt(trade.median)} · `}
            {trade.total.toLocaleString('pt-BR')} anúncios
            {trade.mods
              ? trade.relaxed
                ? ` · busca folgada (metade dos ${trade.mods} mods, sem valor mínimo)`
                : trade.need && trade.need < trade.mods
                  ? ` com ${trade.need} dos ${trade.mods} mods`
                  : ` com todos os ${trade.mods} mods`
              : ''}
          </div>
          {trade.exact && (
            <div className="popup-note">
              Com todos os {trade.mods} mods:{' '}
              {trade.exact.total === 0
                ? 'nenhum anúncio.'
                : `só ${trade.exact.total} ${trade.exact.total === 1 ? 'anúncio' : 'anúncios'}${trade.exact.min !== null ? `, a partir de ${fmt(trade.exact.min)}` : ''}. Pouco para confiar no preço.`}
            </div>
          )}
          {gem && <div className="popup-note">Compara {gem}. Soquetes extras não entram na conta.</div>}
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

  const gem =
    item.rarity === 'Gem'
      ? [item.gemLevel ? `só gemas de nível ${item.gemLevel}` : 'a mesma gema', item.gemQuality ? `com ${item.gemQuality}% de qualidade ou mais` : '']
          .filter(Boolean)
          .join(' ')
      : undefined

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
            Venda sugerida: {salePrice(r.entry.exalted * item.stackSize, data.rates)}
            {item.stackSize > 1 ? ' pela pilha' : ''}
          </div>
          {r.total && <div className="popup-sub">{r.unit} cada</div>}
          <div className="popup-sub">
            {r.entry.exalted.toLocaleString('pt-BR')} ex · {r.entry.divine.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} div
            {r.entry.variant ? ` · ${r.entry.variant}` : ''}
          </div>
        </>
      )}
      {r.kind === 'unknown' && !data.trade && <div className="popup-note">Sem preço no poe.ninja para este item.</div>}
      {data.trade && <TradeBlock trade={data.trade} rates={data.rates} gem={gem} />}
      <div className="popup-foot">{data.trade ? 'trade ao vivo' : ago(data.fetchedAt)} · Esc fecha</div>
    </div>
  )
}
