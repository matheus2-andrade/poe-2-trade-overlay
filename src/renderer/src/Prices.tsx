import { useMemo, useState } from 'react'
import { formatPrice, ratesOf } from '../../shared/money'
import { nameFilter } from '../../shared/nameSearch'
import { normKey } from '../../shared/tradeData'
import type { PriceEntry, PriceState } from '../../shared/types'
import { categoryName, fmtWhen } from './format'
import { Price } from './Price'

type SortKey = 'name' | 'category' | 'exalted' | 'volume'
const LIMIT = 500

export interface PriceFilters {
  query: string
  category: string
  sort: { key: SortKey; desc: boolean }
}
export const DEFAULT_FILTERS: PriceFilters = { query: '', category: 'all', sort: { key: 'exalted', desc: true } }

interface Props {
  state: PriceState | null
  /** Nomes em português pelo nome em inglês normalizado; null enquanto não carregam. */
  names: Record<string, string> | null
  /** Ficam no App para a busca continuar lá ao voltar de outra aba. */
  filters: PriceFilters
  setFilters: React.Dispatch<React.SetStateAction<PriceFilters>>
}

export function Prices({ state, names, filters, setFilters }: Props): React.JSX.Element {
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set())
  const { query, category, sort } = filters
  const patch = (p: Partial<PriceFilters>): void => setFilters((f) => ({ ...f, ...p }))
  const snap = state?.snapshot
  const rates = useMemo(() => ratesOf(snap), [snap])
  const status = state?.status
  const updating = status?.state === 'updating'

  const categories = useMemo(
    () => [...new Set(snap?.items.map((i) => i.category) ?? [])].sort((a, b) => categoryName(a).localeCompare(categoryName(b), 'pt-BR')),
    [snap]
  )

  const found = useMemo(() => {
    const matches = nameFilter(query)
    const list = (snap?.items ?? []).filter((i) => (category === 'all' || i.category === category) && matches(i.name, names?.[normKey(i.name)]))
    const dir = sort.desc ? -1 : 1
    const val = (i: PriceEntry): string | number =>
      sort.key === 'volume' ? (i.volume ?? 0) : sort.key === 'category' ? categoryName(i.category) : i[sort.key]
    return list.sort((a, b) => {
      const x = val(a)
      const y = val(b)
      return dir * (typeof x === 'string' ? x.localeCompare(String(y), 'pt-BR') : x - Number(y))
    })
  }, [snap, names, query, category, sort])

  const toggleSort = (key: SortKey): void =>
    patch({ sort: sort.key === key ? { key, desc: !sort.desc } : { key, desc: key !== 'name' && key !== 'category' } })

  const head = (key: SortKey, label: string, num = false): React.JSX.Element => {
    const active = sort.key === key
    return (
      <th className={num ? 'num' : undefined} aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined}>
        <button className={`sort${active ? ' active' : ''}`} onClick={() => toggleSort(key)}>
          {label}
          <span aria-hidden="true">{active ? (sort.desc ? '▼' : '▲') : ''}</span>
        </button>
      </th>
    )
  }

  return (
    <>
      <div className="meta">
        <h2>{snap?.league.name ?? 'Preços'}</h2>
        <span>
          1 div = <b>{snap ? `${snap.divineInExalted.toLocaleString('pt-BR')} ex` : '—'}</b>
        </span>
        {rates.chaosInExalted && (
          <span>
            1 caos = <b>{rates.chaosInExalted.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ex</b>
          </span>
        )}
        <span title={`Próxima atualização: ${fmtWhen(state?.nextRefreshAt)}`}>
          Atualizado <b>{fmtWhen(snap?.fetchedAt)}</b>
        </span>
        <button className="ghost small" disabled={updating} onClick={() => void window.overlay.refresh()}>
          {updating ? `Atualizando ${status.done}/${status.total}…` : 'Atualizar agora'}
        </button>
      </div>
      <div className="filters">
        <input
          autoFocus
          type="search"
          aria-label="Buscar item pelo nome em português ou inglês"
          placeholder="Buscar item pelo nome em português ou inglês…"
          value={query}
          onChange={(e) => patch({ query: e.target.value })}
        />
        <select aria-label="Categoria" value={category} onChange={(e) => patch({ category: e.target.value })}>
          <option value="all">Todas as categorias ({snap?.items.length ?? 0})</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {categoryName(c)}
            </option>
          ))}
        </select>
      </div>

      {!snap ? (
        <div className="empty">{updating ? 'Baixando preços do poe.ninja…' : 'Nenhum preço ainda. Clique em “Atualizar agora”.'}</div>
      ) : found.length === 0 ? (
        <div className="empty">
          <div>
            <p>Nenhum item encontrado{query.trim() && ` para “${query.trim()}”`}.</p>
            <button className="ghost" onClick={() => patch({ query: '', category: 'all' })}>
              Limpar filtros
            </button>
            {!names && <p className="hint">Os nomes em português ainda não carregaram; por enquanto, a busca só acha em inglês.</p>}
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th />
                {head('name', 'Item')}
                {head('category', 'Categoria')}
                {head('exalted', 'Preço', true)}
                <th className="num wide">Em Exalted</th>
                {head('volume', 'Volume', true)}
              </tr>
            </thead>
            <tbody>
              {found.slice(0, LIMIT).map((i) => (
                <tr key={`${i.category}|${i.id}|${i.variant ?? ''}`}>
                  <td className="icon">
                    {i.icon && !broken.has(i.icon) && (
                      <img src={i.icon} alt="" loading="lazy" onError={() => setBroken((b) => new Set(b).add(i.icon!))} />
                    )}
                  </td>
                  <td>
                    {i.name}
                    {i.variant && <span className="variant"> ({i.variant})</span>}
                    <PortugueseName en={i.name} pt={names?.[normKey(i.name)]} />
                  </td>
                  <td className="cat">{categoryName(i.category)}</td>
                  <td className="num price"><Price text={formatPrice(i.exalted, rates)} /></td>
                  <td className="num wide dim">{inExalted(i.exalted)}</td>
                  <td className="num dim">{i.volume?.toLocaleString('pt-BR') ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {found.length > LIMIT && (
            <p className="hint more">
              Mostrando {LIMIT} de {found.length.toLocaleString('pt-BR')} itens. Use a busca ou a categoria para ver os outros.
            </p>
          )}
        </div>
      )}
    </>
  )
}

/** Centavos de Exalted só importam nos itens baratos. */
const inExalted = (v: number): string => v.toLocaleString('pt-BR', v >= 10 ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Nome em português embaixo do nome em inglês, quando existe e é diferente. */
function PortugueseName({ en, pt }: { en: string; pt?: string }): React.JSX.Element | null {
  return pt && normKey(pt) !== normKey(en) ? <div className="pt-name">{pt}</div> : null
}
