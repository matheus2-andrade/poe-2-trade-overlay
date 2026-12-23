import { useMemo, useState } from 'react'
import { formatPrice } from '../../shared/lookup'
import type { PriceEntry, PriceState } from '../../shared/types'
import { categoryName, fmtWhen, searchable } from './format'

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
  /** Ficam no App para a busca continuar lá ao voltar de outra aba. */
  filters: PriceFilters
  setFilters: React.Dispatch<React.SetStateAction<PriceFilters>>
}

export function Prices({ state, filters, setFilters }: Props): React.JSX.Element {
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set())
  const { query, category, sort } = filters
  const patch = (p: Partial<PriceFilters>): void => setFilters((f) => ({ ...f, ...p }))
  const snap = state?.snapshot
  const status = state?.status
  const updating = status?.state === 'updating'

  const categories = useMemo(
    () => [...new Set(snap?.items.map((i) => i.category) ?? [])].sort((a, b) => categoryName(a).localeCompare(categoryName(b), 'pt-BR')),
    [snap]
  )

  const found = useMemo(() => {
    const q = searchable(query.trim())
    const list = (snap?.items ?? []).filter((i) => (category === 'all' || i.category === category) && (!q || searchable(i.name).includes(q)))
    const dir = sort.desc ? -1 : 1
    const val = (i: PriceEntry): string | number =>
      sort.key === 'volume' ? (i.volume ?? 0) : sort.key === 'category' ? categoryName(i.category) : i[sort.key]
    return list.sort((a, b) => {
      const x = val(a)
      const y = val(b)
      return dir * (typeof x === 'string' ? x.localeCompare(String(y), 'pt-BR') : x - Number(y))
    })
  }, [snap, query, category, sort])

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
        <span>
          Liga: <b>{snap?.league.name ?? '—'}</b>
        </span>
        <span>
          1 Divine = <b>{snap ? `${snap.divineInExalted.toLocaleString('pt-BR')} ex` : '—'}</b>
        </span>
        <span title={`Próxima atualização: ${fmtWhen(state?.nextRefreshAt)}`}>
          Atualizado: <b>{fmtWhen(snap?.fetchedAt)}</b>
        </span>
        <button className="small" disabled={updating} onClick={() => void window.overlay.refresh()}>
          {updating ? `Atualizando ${status.done}/${status.total}…` : 'Atualizar agora'}
        </button>
      </div>
      <div className="filters">
        <input
          autoFocus
          type="search"
          aria-label="Buscar item pelo nome em inglês"
          placeholder="Buscar item pelo nome em inglês…"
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
                <th className="num">Exalted</th>
                <th className="num">Divine</th>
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
                  </td>
                  <td className="cat">{categoryName(i.category)}</td>
                  <td className="num price">{formatPrice(i)}</td>
                  <td className="num">{i.exalted.toLocaleString('pt-BR')}</td>
                  <td className="num">{i.divine.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</td>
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
