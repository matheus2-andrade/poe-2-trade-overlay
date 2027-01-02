import { useEffect, useRef, useState } from 'react'
import { listedAgo, MAX_FILTERS, parseLimit, type AdjustData, type AdjustResult } from '../../shared/adjust'
import { gamePrice, salePrice, type Rates } from '../../shared/money'
import type { ListingRow } from '../../shared/types'
import { Price } from './Price'
import { Upgrade } from './Upgrade'

interface Draft {
  on: boolean
  min: string
  max: string
}

export const number = (v: number): string => v.toLocaleString('pt-BR', { maximumFractionDigits: 1, useGrouping: false })
const text = (v: number | null): string => (v === null ? '' : number(v))

/** Janela aberta com Ctrl+Alt+letra: um item por vez. */
export function Adjust(): React.JSX.Element | null {
  const [data, setData] = useState<AdjustData | null>(null)
  useEffect(() => window.overlay.onAdjust(setData), [])
  // A chave recomeça marcações e resultado a cada item.
  return data && <Item key={data.id} data={data} />
}

function Item({ data }: { data: AdjustData }): React.JSX.Element {
  const [upgrading, setUpgrading] = useState(!!data.startUpgrade)
  // O modo Preço busca ao abrir: quem veio pela Melhoria só gasta essa busca se for até ele.
  const priced = useRef(!data.startUpgrade)
  if (!upgrading) priced.current = true
  return (
    <div className="adjust">
      <div className="adjust-head">
        <div>
          <div className="popup-name">{data.name}</div>
          {data.englishName && data.englishName !== data.name && <div className="popup-sub">{data.englishName}</div>}
        </div>
        {data.upgrade && <Choice options={['Preço', 'Melhoria']} value={upgrading} set={setUpgrading} />}
        <button type="button" className="ghost small" aria-label="Fechar" onClick={() => void window.overlay.closeAdjust()}>
          ✕
        </button>
      </div>
      {/* Os dois ficam montados: trocar de modo não perde o que foi marcado nem o resultado. */}
      {priced.current && <Panel data={data} hidden={upgrading} />}
      {data.upgrade && <Upgrade data={data} upgrade={data.upgrade} hidden={!upgrading} />}
    </div>
  )
}

function Panel({ data, hidden }: { data: AdjustData; hidden: boolean }): React.JSX.Element {
  const [rows, setRows] = useState<Draft[]>(() => data.rows.map((r) => ({ on: r.on, min: text(r.min), max: text(r.max) })))
  const [sameBase, setSameBase] = useState(false)
  const [anyCorruption, setAnyCorruption] = useState(false)
  const [oneMissing, setOneMissing] = useState(false)
  const [result, setResult] = useState<AdjustResult | null>(null)
  const [busy, setBusy] = useState(true)
  /** O que está na tela mudou depois da última busca. */
  const [stale, setStale] = useState(false)
  const touched = useRef(false)

  const chosen = rows.filter((r) => r.on)
  const invalid = chosen.some((r) => parseLimit(r.min) === undefined || parseLimit(r.max) === undefined)
  const tooMany = chosen.length > MAX_FILTERS

  const search = async (): Promise<void> => {
    if (busy || invalid || tooMany) return
    setBusy(true)
    setStale(false)
    const limits = rows.map((r) => ({ on: r.on, min: parseLimit(r.min) ?? null, max: parseLimit(r.max) ?? null }))
    const r = await window.overlay.searchAdjusted({ id: data.id, rows: limits, sameBase, anyCorruption, oneMissing })
    setResult(r)
    setBusy(false)
  }
  useEffect(() => {
    void window.overlay.startAdjusted(data.id).then((s) => {
      // Mostra os limites que a busca usou, a não ser que o jogador já tenha mexido neles.
      if (s.rows && !touched.current) {
        setRows(s.rows.map((r) => ({ on: r.on, min: text(r.min), max: text(r.max) })))
        setOneMissing(!!s.oneMissing)
        setSameBase(!!s.sameBase)
      }
      setResult(s.result)
      setBusy(false)
    })
  }, [data.id])
  const edited = (): void => {
    touched.current = true
    setStale(true)
  }

  const change = (i: number, patch: Partial<Draft>): void => {
    setRows((all) => all.map((r, n) => (n === i ? { ...r, ...patch } : r)))
    edited()
  }

  return (
    <form
      className="adjust-mode"
      hidden={hidden}
      onSubmit={(e) => {
        e.preventDefault()
        void search()
      }}
    >
      {(data.baseType || data.corrupted !== undefined) && (
        <div className="adjust-options">
          {data.baseType && (
            <Choice
              options={['Qualquer base', `Só ${data.baseType}`]}
              value={sameBase}
              set={(v) => {
                setSameBase(v)
                edited()
              }}
            />
          )}
          {data.corrupted !== undefined && (
            <Choice
              options={[data.corrupted ? 'Só corrompidos' : 'Só não corrompidos', 'Tanto faz']}
              value={anyCorruption}
              set={(v) => {
                setAnyCorruption(v)
                edited()
              }}
            />
          )}
          {chosen.length > 2 && (
            <Choice
              options={['Todos os marcados', 'Pode faltar um']}
              value={oneMissing}
              set={(v) => {
                setOneMissing(v)
                edited()
              }}
            />
          )}
        </div>
      )}

      {data.rows.length > 0 && (
        <div className="adjust-rows">
          <div className="adjust-row adjust-labels">
            <span>Atributos que contam</span>
            <span>Mín.</span>
            <span>Máx.</span>
          </div>
          {data.rows.map((r, i) => (
            <div key={i} className={`adjust-row${rows[i].on ? '' : ' off'}`}>
              <label title={r.label}>
                <input type="checkbox" checked={rows[i].on} onChange={(e) => change(i, { on: e.target.checked })} />
                <span className={r.good ? 'good' : undefined}>
                  {r.label}
                  {!/\d/.test(r.label) && r.value !== null && <b> {number(r.value)}</b>}
                </span>
                {r.range && r.range[0] !== r.range[1] && (
                  <small>
                    {number(r.range[0])} a {number(r.range[1])}
                  </small>
                )}
              </label>
              {r.value !== null &&
                (['min', 'max'] as const).map((k) => (
                  <input
                    key={k}
                    inputMode="decimal"
                    aria-label={`${k === 'min' ? 'Mínimo' : 'Máximo'}: ${r.label}`}
                    aria-invalid={parseLimit(rows[i][k]) === undefined}
                    value={rows[i][k]}
                    placeholder="—"
                    onFocus={(e) => e.target.select()}
                    // Mexer no número já marca o atributo.
                    onChange={(e) => change(i, { [k]: e.target.value, on: true })}
                  />
                ))}
            </div>
          ))}
        </div>
      )}
      {data.notes.map((n) => (
        <div key={n} className="popup-sub">
          {n}
        </div>
      ))}

      <div className="adjust-actions">
        <button type="submit" disabled={busy || invalid || tooMany}>
          {busy ? 'Buscando…' : 'Buscar'}
        </button>
        <span className="popup-sub">
          {tooMany
            ? `O site aceita até ${MAX_FILTERS} atributos por busca.`
            : invalid
              ? 'Há um limite que não é número.'
              : stale && !busy
                ? 'Você mudou a busca: clique em Buscar.'
                : ''}
        </span>
        {result?.kind === 'listings' && (
          <button type="button" className="ghost small" onClick={() => void window.overlay.openAdjustSite('price')}>
            Ver no site
          </button>
        )}
      </div>

      <div className={`adjust-result${busy || stale ? ' old' : ''}`} aria-live="polite">
        {result && <Result r={result} rates={data.rates} />}
      </div>
    </form>
  )
}

/** Duas opções, a segunda quando `value` é true. */
export function Choice({ options, value, set }: { options: [string, string]; value: boolean; set: (v: boolean) => void }): React.JSX.Element {
  return (
    <div className="choice" role="group">
      {options.map((o, i) => (
        <button key={o} type="button" aria-pressed={value === !!i} title={o} onClick={() => value !== !!i && set(!!i)}>
          {o}
        </button>
      ))}
    </div>
  )
}

function Result({ r, rates }: { r: AdjustResult; rates: Rates }): React.JSX.Element {
  if (r.kind === 'wait') return <div className="popup-note">Limite de buscas do trade: tente de novo em {r.seconds}s.</div>
  if (r.kind === 'error') return <div className="popup-note">Trade: {r.message}</div>
  if (!r.total) return <div className="popup-note">Nenhum anúncio assim. Desmarque um atributo ou baixe um mínimo.</div>
  const listings = r.rows ?? []
  const loosened = r.compared && r.compared.basis !== 'equal'
  return (
    <>
      <div className="adjust-summary">
        {r.suggested !== null && <span className="popup-sell">Venda sugerida <b><Price text={salePrice(r.suggested, rates)} /></b>{loosened ? ' no mínimo' : ''}</span>}
        {!!r.compared?.dropped?.length && <span className="popup-sub">O site não aceita tantos atributos de uma vez: os desmarcados ficaram de fora.</span>}
        {loosened && <span className="popup-sub">Havia poucos anúncios iguais ou melhores: a busca aceitou itens piores que o seu.</span>}
        <span className="popup-sub">
          {r.total.toLocaleString('pt-BR')} {r.total === 1 ? 'anúncio' : 'anúncios'}
          {r.total > listings.length && ', os mais baratos abaixo, um por vendedor'}
        </span>
      </div>
      <table>
        <thead>
          <tr>
            <th>Preço pedido</th>
            <th>Equivale a</th>
            <th className="num">À venda há</th>
          </tr>
        </thead>
        <tbody>
          {listings.map((l, i) => (
            <Listing key={i} l={l} rates={rates} />
          ))}
        </tbody>
      </table>
    </>
  )
}

function Listing({ l, rates }: { l: ListingRow; rates: Rates }): React.JSX.Element {
  return (
    <tr>
      <td className="price">
        <Price text={`${number(l.amount)} ${l.currency}`} />
      </td>
      <td className="dim">{l.exalted === null ? 'sem cotação' : gamePrice(l.exalted, rates)}</td>
      <td className="num">{listedAgo(l.indexed)}</td>
    </tr>
  )
}
