import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ScreenOverlayData, StashSummary, StashView } from '../../shared/types'
import { Price, unitOf } from './Price'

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
      {data.views?.map((v, i) => <Stacks key={i} view={v} />)}
      {data.labels.map((l, i) => (
        <div
          key={i}
          className={`screen-label${l.best ? ' screen-label-best' : ''} in-${unitOf(l.price)}`}
          style={{ left: l.x, top: l.y + l.height / 2 }}
          title={l.name}
        >
          <span className={l.exalted > 0 ? 'screen-label-price' : 'screen-label-none'}>
            {l.best && '★ '}
            <Price text={l.price} />
          </span>
          {l.total && <span className="screen-label-total">{l.total}</span>}
          <span className="screen-label-name">{l.name}</span>
        </div>
      ))}
    </div>
  )
}

/** Aba de moedas, inventário e Ritual: valor de cada item no pé do espaço dele e, se houver, o total. */
function Stacks({ view }: { view: StashView }): React.JSX.Element {
  return (
    <>
      {view.stacks.map((s, i) => (
        <StackLabel key={i} stack={s} />
      ))}
      {view.summary && <Summary summary={view.summary} />}
    </>
  )
}

/** Uma etiqueta por item, nunca mais larga que ele: valor comprido encolhe em vez de cobrir o item do lado. */
function StackLabel({ stack: s }: { stack: StashView['stacks'][number] }): React.JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    let alive = true
    const fit = (): void => {
      const el = ref.current
      if (!alive || !el) return
      el.style.fontSize = ''
      // 2 px de cada lado são do contorno da melhor recompensa.
      const k = (s.width - 4) / el.offsetWidth
      if (k < 1) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * k * 0.99}px`
    }
    fit()
    // Na primeira vez a fonte ainda está carregando, e a largura muda com ela.
    void document.fonts.ready.then(fit)
    return () => {
      alive = false
    }
  }, [s])
  return (
    <div
      className={`stash-stack${s.ok ? ` in-${unitOf(s.text)}` : ' stash-stack-missing'}${s.best ? ' stash-stack-best' : ''}`}
      style={{ left: s.x, top: s.y + s.height, width: s.width, fontSize: s.fontSize ?? s.width * 0.2 }}
    >
      <span ref={ref}>
        {s.best && '★ '}
        <Price text={s.text} />
      </span>
    </div>
  )
}

function Summary({ summary: s }: { summary: StashSummary }): React.JSX.Element {
  const partial = s.missing.length > 0
  const style = { left: s.area.x, top: s.area.y, width: s.area.width, minHeight: s.area.height }
  return (
    <div
      className={`stash-total${partial ? ' stash-total-partial' : ''}${s.compact ? ' stash-total-compact' : ''}`}
      style={{ ...style, fontSize: s.compact ? s.area.height * 0.3 : s.area.width * 0.068 }}
    >
      <span>{s.title}</span>
      {s.total && <b><Price text={s.total} /></b>}
      {s.exalted && <span>≈ {s.exalted}</span>}
      {s.note && <span className="stash-note">{s.note}</span>}
      {partial && <em>Fora da soma: {s.missing.join(', ')}</em>}
    </div>
  )
}
