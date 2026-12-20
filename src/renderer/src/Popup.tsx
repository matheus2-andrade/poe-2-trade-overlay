import { useEffect, useState } from 'react'
import type { PopupData } from '../../shared/types'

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
      {r.kind === 'priced' && (
        <>
          <div className="popup-price">{r.total ?? r.unit}</div>
          {r.total && <div className="popup-sub">{r.unit} cada</div>}
          <div className="popup-sub">
            {r.entry.exalted.toLocaleString('pt-BR')} ex · {r.entry.divine.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} div
            {r.entry.variant ? ` · ${r.entry.variant}` : ''}
          </div>
        </>
      )}
      {r.kind === 'rare' && (
        <div className="popup-note">Item {item.rarity === 'Rare' ? 'raro' : 'mágico'}: confira no site de trade. O preço de raros vem numa próxima fase.</div>
      )}
      {r.kind === 'unknown' && <div className="popup-note">Sem preço no poe.ninja para este item.</div>}
      <div className="popup-foot">{ago(data.fetchedAt)} · Esc fecha</div>
    </div>
  )
}
