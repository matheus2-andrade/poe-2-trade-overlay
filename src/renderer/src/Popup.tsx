import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CraftBlock } from './CraftBlock'
import { Price, unitOf } from './Price'
import { gamePrice, salePrice, type Rates } from '../../shared/money'
import { rollQuality, type Feature } from '../../shared/itemFeatures'
import { stateNote } from '../../shared/itemText'
import type { Comparison, PopupData, TradeResult } from '../../shared/types'

type Listings = Extract<TradeResult, { kind: 'listings' }>

const count = (n: number, one: string, many: string): string => `${n.toLocaleString('pt-BR')} ${n === 1 ? one : many}`
const number = (v: number): string => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

/** De onde saiu o preço, em uma frase. */
function basisText(c: Comparison, total: number): string {
  if (c.base?.used) return `${count(total, 'anúncio igual ou melhor', 'anúncios iguais ou melhores')} que o seu, só de ${c.base.name}`
  if (c.basis === 'equal') return `${count(total, 'anúncio igual ou melhor', 'anúncios iguais ou melhores')} que o seu`
  if (c.basis === 'near') return `${count(total, 'anúncio', 'anúncios')}, contando itens um pouco piores que o seu`
  if (c.basis === 'wide') return `${count(total, 'anúncio', 'anúncios')} com os mesmos mods, contando valores bem piores que os seus`
  if (c.basis === 'part') return `${count(total, 'anúncio', 'anúncios')} com parte dos mods do seu`
  return `${count(total, 'anúncio', 'anúncios')}, contando itens bem piores que o seu`
}

function betterText(c: Comparison, fmt: (ex: number) => string): string | null {
  if (!c.better) return null
  const { total, min } = c.better
  if (!total) return 'Nenhum anúncio igual ou melhor: trate o valor como mínimo e comece pedindo mais.'
  return `Só ${count(total, 'igual ou melhor', 'iguais ou melhores')}${min !== null ? `, a partir de ${fmt(min)}: é o teto do que dá para pedir` : ''}.`
}

/** A base muda o preço, mas havia poucos anúncios dela. */
function baseText(c: Comparison, fmt: (ex: number) => string): string | null {
  if (!c.base || c.base.used || c.basis !== 'equal') return null
  const { name, total, min } = c.base
  if (!total) return `Nenhum deles é ${name}: dá para começar pedindo mais.`
  return `Só ${total === 1 ? '1 é' : `${total} são`} ${name}${min !== null ? `, a partir de ${fmt(min)}` : ''}.`
}

function FeatureRow({ f }: { f: Feature }): React.JSX.Element {
  const q = rollQuality(f)
  const side = q !== null ? `${number(f.range![0])} a ${number(f.range![1])}` : /\d/.test(f.label) || f.value === null ? '' : number(f.value)
  return (
    <div className={`popup-stat${q !== null && q >= 0.8 ? ' good' : ''}`}>
      <span>{f.label}</span>
      {side && <span>{side}</span>}
    </div>
  )
}

const MAX_ROWS = 6

/** Junta avisos curtos em uma frase: "2 atributos fracos fora da conta, mais 1 na busca." */
const sentence = (parts: string[]): string => `${parts.join(', ').replace(/^./, (l) => l.toUpperCase())}.`

function Figure({ label, text }: { label: string; text: string }): React.JSX.Element {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        <Price text={text} />
      </dd>
    </div>
  )
}

function Range({ trade, fmt }: { trade: Listings; fmt: (ex: number) => string }): React.JSX.Element | null {
  if (trade.min === null && trade.median === null) return null
  return (
    <dl className="popup-range">
      {trade.min !== null && <Figure label="mais barato" text={fmt(trade.min)} />}
      {trade.median !== null && <Figure label="mediana" text={fmt(trade.median)} />}
    </dl>
  )
}

/** Preço de único, raro ou mágico, com os atributos que entraram na comparação. */
function ComparedBlock({ trade, c, fmt, rates }: { trade: Listings; c: Comparison; fmt: (ex: number) => string; rates: Rates }): React.JSX.Element {
  const addons = c.features.filter((f) => f.addon)
  const strong = [...c.features.filter((f) => !f.minor), ...(c.basis === 'equal' ? addons : [])].filter((f) => !c.dropped?.includes(f.id))
  const out = c.features.filter((f) => f.minor && !f.addon).length - c.weak
  const refused = c.features.filter((f) => c.dropped?.includes(f.id) && (!f.minor || f.addon))
  const better = betterText(c, fmt) ?? baseText(c, fmt)
  const left = [
    strong.length > MAX_ROWS ? `mais ${strong.length - MAX_ROWS} na busca` : '',
    c.weak ? `${count(c.weak, 'atributo fraco conta', 'atributos fracos contam')} com folga` : '',
    out ? `${count(out, 'atributo fraco', 'atributos fracos')} fora da conta` : '',
    c.unread ? `${count(c.unread, 'mod não reconhecido', 'mods não reconhecidos')} fora da conta` : ''
  ].filter(Boolean)
  return (
    <>
      <div className="popup-price">{trade.suggested !== null ? <Price text={salePrice(trade.suggested, rates)} /> : '—'}</div>
      <div className="popup-sell">Venda sugerida{c.basis !== 'equal' || refused.length ? ' (mínimo)' : trade.total < 3 ? ' (poucos anúncios para confirmar)' : ''}</div>
      <Range trade={trade} fmt={fmt} />
      <div className="popup-sub">{basisText(c, trade.total)}</div>
      {better && <div className="popup-note">{better}</div>}
      {strong.length > 0 && (
        <div className="popup-stats">
          {strong.slice(0, MAX_ROWS).map((f) => (
            <FeatureRow key={f.id} f={f} />
          ))}
        </div>
      )}
      {left.length > 0 && <div className="popup-sub">{sentence(left)}</div>}
      {refused.length > 0 && <div className="popup-note">O site não aceita tantos atributos. Ficou de fora: {refused.map((f) => f.label).join('; ')}.</div>}
      {c.basis !== 'equal' && addons.length > 0 && <div className="popup-note">Runas e óleos valem à parte: {addons.map((f) => f.label).join('; ')}.</div>}
    </>
  )
}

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
      if (!trade.total) {
        return (
          <div className="popup-note">
            {trade.compared ? 'Nenhum anúncio parecido no trade: não dá para estimar. Comece pedindo alto e baixe aos poucos.' : 'Nenhum anúncio parecido no trade agora.'}
          </div>
        )
      }
      return (
        <>
          {trade.compared ? (
            <ComparedBlock trade={trade} c={trade.compared} fmt={fmt} rates={rates} />
          ) : (
            <>
              <div className="popup-price">{trade.min !== null ? <Price text={fmt(trade.min)} /> : '—'}</div>
              <div className="popup-sell">O mais barato de {count(trade.total, 'anúncio', 'anúncios')}</div>
              <dl className="popup-range">
                {trade.suggested !== null && <Figure label="venda sugerida" text={salePrice(trade.suggested, rates)} />}
                {trade.median !== null && <Figure label="mediana dos 10 menores" text={fmt(trade.median)} />}
              </dl>
            </>
          )}
          {gem && <div className="popup-note">Compara {gem}. Soquetes extras não entram na conta.</div>}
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
  const ticket = useRef<HTMLDivElement>(null)
  // A janela tem altura fixa: o item com muita coisa a dizer encolhe um pouco em vez de sair cortado.
  useLayoutEffect(() => {
    const el = ticket.current
    if (!el) return
    el.style.zoom = '1'
    const needed = el.offsetHeight + 12
    if (needed > window.innerHeight) el.style.zoom = String(window.innerHeight / needed)
  }, [data])
  if (!data) return null
  const r = data.result
  const item = r.item
  // Único: o preço da tabela é a média de todos, bons e ruins; o do trade olha os atributos deste.
  const average = r.kind === 'priced' && item.rarity === 'Unique' ? gamePrice(r.entry.exalted, data.rates) : null
  const answered = data.trade?.kind === 'listings' && data.trade.total > 0

  const gem =
    item.rarity === 'Gem'
      ? [item.gemLevel ? `só gemas de nível ${item.gemLevel}` : 'a mesma gema', item.gemQuality ? `com ${item.gemQuality}% de qualidade ou mais` : '']
          .filter(Boolean)
          .join(' ')
      : undefined

  return (
    <div className={`popup-place${data.above ? ' above' : ''}`}>
      <div className="popup" ref={ticket}>
        <div className="popup-head">
          <div className="popup-name">
            {item.name}
            {item.stackSize > 1 && <span className="popup-qty"> ×{item.stackSize}</span>}
          </div>
          {data.englishName && data.englishName !== item.name && <div className="popup-sub">{data.englishName}</div>}
        </div>
        <div className="popup-body-part">
          {r.kind === 'priced' && !average && (
            <>
              <div className="popup-price"><Price text={r.total ?? r.unit} /></div>
              <div className="popup-sell">
                Venda sugerida: {salePrice(r.entry.exalted * item.stackSize, data.rates)}
                {item.stackSize > 1 ? ' pela pilha' : ''}
              </div>
              <dl className="popup-range">
                {r.total && <Figure label="cada" text={r.unit} />}
                {unitOf(r.unit) !== 'ex' && <Figure label={r.total ? 'cada, em ex' : 'em ex'} text={`${r.entry.exalted.toLocaleString('pt-BR')} ex`} />}
                {unitOf(r.unit) !== 'div' && (
                  <Figure label={r.total ? 'cada, em div' : 'em div'} text={`${r.entry.divine.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} div`} />
                )}
              </dl>
              {r.entry.variant && <div className="popup-sub">{r.entry.variant}</div>}
            </>
          )}
          {r.kind === 'unknown' && !data.trade && <div className="popup-note">Sem preço no poe.ninja para este item.</div>}
          {data.trade && <TradeBlock trade={data.trade} rates={data.rates} gem={gem} />}
          {stateNote(item) && <div className="popup-note">{stateNote(item)}</div>}
          {average && !answered && data.trade?.kind !== 'searching' && <div className="popup-price"><Price text={average} /></div>}
          {data.craft && <CraftBlock craft={data.craft} rates={data.rates} />}
          {average && <div className="popup-sub">Preço médio deste único: {average}, sem olhar os atributos</div>}
        </div>
        <div className="popup-foot">
          <span>{data.trade ? 'trade ao vivo' : ago(data.fetchedAt)}</span>
          {data.adjustKey && <span>Ctrl+Alt+{data.adjustKey} ajusta</span>}
          <span>Esc fecha</span>
        </div>
      </div>
    </div>
  )
}
