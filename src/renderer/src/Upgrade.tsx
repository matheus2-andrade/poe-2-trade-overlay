import { useState } from 'react'
import { listedAgo, MAX_FILTERS, parseLimit, type AdjustData } from '../../shared/adjust'
import { gamePrice, type Rates, type Unit } from '../../shared/money'
import type { UpgradeChange, UpgradeData, UpgradeListing, UpgradeOption, UpgradeResult } from '../../shared/upgrade'
import { Choice, number } from './Adjust'
import { Price } from './Price'
import { Remove } from './Quick'

const text = (v: number | null): string => (v === null ? '' : number(v))

/** Modo Melhoria da janela do Ctrl+Alt+letra: o que manter, o que falta e quanto gastar. */
export function Upgrade({ data, upgrade, hidden }: { data: AdjustData; upgrade: UpgradeData; hidden: boolean }): React.JSX.Element {
  const units: Record<Unit, number> = { div: data.rates.divineInExalted, caos: data.rates.chaosInExalted ?? 0, ex: 1 }
  const [rows, setRows] = useState(() => upgrade.rows.map((r) => ({ on: r.on, limit: text(r.limit) })))
  const [added, setAdded] = useState<(UpgradeOption & { limit: string })[]>([])
  const [budget, setBudget] = useState('')
  const [unit, setUnit] = useState<Unit>(units.div > 0 ? 'div' : 'ex')
  /** null: o app escolhe; '': do mais barato ao mais caro. */
  const [first, setFirst] = useState<string | null>(null)
  const [anyCorruption, setAnyCorruption] = useState(false)
  const [result, setResult] = useState<UpgradeResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [stale, setStale] = useState(false)

  const kept = upgrade.rows.map((r, i) => ({ ...r, ...rows[i] }))
  const sortable = [
    ...added.filter((a) => a.min !== null).map((a) => ({ id: a.id, label: a.label })),
    ...kept.filter((r) => r.on && r.value !== null).map((r) => ({ id: r.id, label: r.label }))
  ]
  const chosen = first === '' ? '' : sortable.some((s) => s.id === first) ? first! : (sortable[0]?.id ?? '')
  const count = added.length + rows.filter((r) => r.on).length
  const money = parseLimit(budget)
  const badBudget = money === undefined || (money !== null && money <= 0)
  const invalid = badBudget || kept.some((r) => r.on && parseLimit(r.limit) === undefined) || added.some((a) => parseLimit(a.limit) === undefined)
  const tooMany = count > MAX_FILTERS

  const edited = (): void => setStale(true)
  const change = (i: number, patch: Partial<{ on: boolean; limit: string }>): void => {
    setRows((all) => all.map((r, n) => (n === i ? { ...r, ...patch } : r)))
    edited()
  }
  const add = (id: string): void => {
    const o = upgrade.missing.find((m) => m.id === id)
    if (!o) return
    setAdded((all) => [...all, { ...o, limit: text(o.min) }])
    edited()
  }

  const search = async (): Promise<void> => {
    if (busy || invalid || tooMany || !count) return
    setBusy(true)
    setStale(false)
    const r = await window.overlay.searchUpgrade({
      id: data.id,
      rows: rows.map((r) => ({ on: r.on, limit: parseLimit(r.limit) ?? null })),
      add: added.map((a) => ({ id: a.id, min: parseLimit(a.limit) ?? null })),
      budget: money ? money * units[unit] : null,
      first: chosen || null,
      anyCorruption
    })
    setResult(r)
    setBusy(false)
  }

  const left = upgrade.missing.filter((m) => !added.some((a) => a.id === m.id))
  return (
    <form
      className="adjust-mode"
      hidden={hidden}
      onSubmit={(e) => {
        e.preventDefault()
        void search()
      }}
    >
      <div className="adjust-rows">
        <div className="adjust-row upgrade-row adjust-labels">
          <span>Manter do seu item</span>
          <span>Mín.</span>
        </div>
        {kept.map((r, i) => (
          <div key={r.id} className={`adjust-row upgrade-row${r.on ? '' : ' off'}`}>
            <label title={r.label}>
              <input type="checkbox" checked={r.on} onChange={(e) => change(i, { on: e.target.checked })} />
              <span>
                {r.label}
                {!/\d/.test(r.label) && r.value !== null && <b> {number(r.value)}</b>}
                {r.lowerBetter && ' (máx.)'}
              </span>
            </label>
            {r.value !== null && (
              <input
                inputMode="decimal"
                aria-label={`${r.lowerBetter ? 'Máximo' : 'Mínimo'}: ${r.label}`}
                aria-invalid={parseLimit(r.limit) === undefined}
                value={r.limit}
                placeholder="—"
                onFocus={(e) => e.target.select()}
                onChange={(e) => change(i, { limit: e.target.value, on: true })}
              />
            )}
          </div>
        ))}
        {upgrade.missing.length > 0 && (
          <>
            <div className="adjust-row upgrade-row adjust-labels">
              <span>O que falta nele</span>
              <span>Mín.</span>
            </div>
            {added.map((a, i) => (
              <div key={a.id} className="adjust-row upgrade-row">
                <span>{a.label}</span>
                {a.min === null ? (
                  <span />
                ) : (
                  <input
                    inputMode="decimal"
                    aria-label={`Mínimo: ${a.label}`}
                    aria-invalid={parseLimit(a.limit) === undefined}
                    value={a.limit}
                    placeholder="—"
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setAdded((all) => all.map((x, n) => (n === i ? { ...x, limit: e.target.value } : x)))
                      edited()
                    }}
                  />
                )}
                <Remove
                  label={a.label}
                  onClick={() => {
                    setAdded((all) => all.filter((x) => x.id !== a.id))
                    edited()
                  }}
                />
              </div>
            ))}
            <select className="upgrade-add" aria-label="Acrescentar um atributo que falta" value="" onChange={(e) => add(e.target.value)}>
              <option value="">Acrescentar atributo…</option>
              {left.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      <div className="upgrade-fields">
        <label>
          Investir até
          <span className="upgrade-budget">
            <input
              inputMode="decimal"
              aria-invalid={badBudget}
              value={budget}
              placeholder="sem limite"
              onChange={(e) => {
                setBudget(e.target.value)
                edited()
              }}
            />
            <select
              aria-label="Moeda"
              value={unit}
              onChange={(e) => {
                setUnit(e.target.value as Unit)
                edited()
              }}
            >
              {(Object.keys(units) as Unit[]).filter((u) => units[u] > 0).map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </span>
        </label>
        <label>
          Mostrar primeiro
          <select
            value={chosen}
            onChange={(e) => {
              setFirst(e.target.value)
              edited()
            }}
          >
            {sortable.map((s) => (
              <option key={s.id} value={s.id}>
                Melhor em: {s.label}
              </option>
            ))}
            <option value="">Os mais baratos</option>
          </select>
        </label>
      </div>
      <div className="adjust-options">
        <Choice
          options={['Só não corrompidos', 'Tanto faz']}
          value={anyCorruption}
          set={(v) => {
            setAnyCorruption(v)
            edited()
          }}
        />
      </div>

      <div className="adjust-actions">
        <button type="submit" disabled={busy || invalid || tooMany || !count}>
          {busy ? 'Buscando…' : 'Buscar melhoria'}
        </button>
        <span className="popup-sub">
          {tooMany
            ? `O site aceita até ${MAX_FILTERS} atributos por busca.`
            : badBudget
              ? 'Digite quanto quer investir, em número.'
              : invalid
                ? 'Há um limite que não é número.'
                : !count
                  ? 'Marque pelo menos um atributo.'
                  : result && stale && !busy
                    ? 'Você mudou a busca: clique em Buscar.'
                    : ''}
        </span>
        {result?.kind === 'upgrades' && (
          <button type="button" className="ghost small" onClick={() => void window.overlay.openAdjustSite('upgrade')}>
            Ver no site
          </button>
        )}
      </div>

      <div className={`adjust-result${(busy || stale) && result ? ' old' : ''}`} aria-live="polite">
        {result ? <Result r={result} rates={data.rates} /> : !busy && <div className="popup-sub">Marque o que não quer perder, acrescente o que falta e diga até quanto quer investir.</div>}
      </div>
    </form>
  )
}

function Result({ r, rates }: { r: UpgradeResult; rates: Rates }): React.JSX.Element {
  if (r.kind === 'wait') return <div className="popup-note">Limite de buscas do trade: tente de novo em {r.seconds}s.</div>
  if (r.kind === 'error') return <div className="popup-note">Trade: {r.message}</div>
  if (!r.total) return <div className="popup-note">Nenhum anúncio assim, nem faltando um atributo. Desmarque algo, baixe um mínimo ou aumente o valor.</div>
  return (
    <>
      <div className="popup-sub">
        {r.oneMissing && <span className="warn">Nenhum anúncio tem tudo. A estes falta um dos atributos pedidos. </span>}
        {r.total.toLocaleString('pt-BR')} {r.total === 1 ? 'anúncio' : 'anúncios'}
        {r.total > r.rows.length && `, os ${r.rows.length} primeiros abaixo`}. Em comparação com o seu item:
      </div>
      <ul className="upgrade-list">
        {r.rows.map((l, i) => (
          <Listing key={i} l={l} rates={rates} />
        ))}
      </ul>
    </>
  )
}

function Listing({ l, rates }: { l: UpgradeListing; rates: Rates }): React.JSX.Element {
  const asked = `${number(l.amount)} ${l.currency}`
  const worth = l.exalted === null ? null : gamePrice(l.exalted, rates)
  return (
    <li>
      <div className="upgrade-title">
        <Price text={asked} />
        <span className="popup-sub">
          {worth && worth !== asked && `≈ ${worth} · `}
          {l.name}
          {l.level ? ` · nível ${l.level}` : ''}
          {l.corrupted ? ' · corrompido' : ''}
        </span>
        <span className="popup-sub num">{listedAgo(l.indexed)}</span>
      </div>
      <ul className="upgrade-changes">
        {l.changes.length ? l.changes.map((c, i) => <Change key={i} c={c} />) : <li className="dim">Igual ao seu no que o app compara.</li>}
      </ul>
    </li>
  )
}

function Change({ c }: { c: UpgradeChange }): React.JSX.Element {
  return (
    <li className={c.good ? 'good' : 'bad'}>
      {c.kind === 'new' ? 'Ganha: ' : c.kind === 'lost' ? 'Perde: ' : ''}
      {c.text}
      {c.diff !== null && ` (${c.diff > 0 ? '+' : '−'}${number(Math.abs(c.diff))})`}
    </li>
  )
}
