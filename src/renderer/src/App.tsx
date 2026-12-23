import { useEffect, useMemo, useState } from 'react'
import { formatPrice } from '../../shared/lookup'
import { summarize, type MapLog } from '../../shared/mapSession'
import type { PriceEntry, PriceState, Settings, UpdateState } from '../../shared/types'

type SortKey = 'name' | 'category' | 'exalted' | 'volume'

const fmtDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

export function App(): React.JSX.Element {
  const [state, setState] = useState<PriceState | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'exalted', desc: true })
  const [showSettings, setShowSettings] = useState(false)
  const [version, setVersion] = useState('')
  const [maps, setMaps] = useState<MapLog | null>(null)
  const [showMaps, setShowMaps] = useState(false)
  const [update, setUpdate] = useState<UpdateState>({ state: 'idle' })

  useEffect(() => {
    void window.overlay.getState().then(setState)
    void window.overlay.getSettings().then(setSettings)
    void window.overlay.version().then(setVersion)
    void window.overlay.getUpdateState().then(setUpdate)
    void window.overlay.getMaps().then(setMaps)
    const offMaps = window.overlay.onMaps(setMaps)
    const offUpdate = window.overlay.onUpdate(setUpdate)
    const offState = window.overlay.onState(setState)
    return () => {
      offUpdate()
      offMaps()
      offState()
    }
  }, [])

  const snap = state?.snapshot
  const categories = useMemo(() => [...new Set(snap?.items.map((i) => i.category) ?? [])].sort(), [snap])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = (snap?.items ?? []).filter(
      (i) => (category === 'all' || i.category === category) && (!q || i.name.toLowerCase().includes(q))
    )
    const dir = sort.desc ? -1 : 1
    const val = (i: PriceEntry): string | number => (sort.key === 'volume' ? (i.volume ?? 0) : i[sort.key])
    return list.sort((a, b) => (val(a) < val(b) ? -dir : val(a) > val(b) ? dir : 0)).slice(0, 500)
  }, [snap, query, category, sort])

  const toggleSort = (key: SortKey): void =>
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: key !== 'name' && key !== 'category' }))

  const status = state?.status
  const updating = status?.state === 'updating'

  const save = async (patch: Partial<Settings>): Promise<void> => setSettings(await window.overlay.setSettings(patch))

  return (
    <div className="app">
      <header>
        <div className="title">
          <h1>PoE2 Trade Overlay</h1>
          <span className="phase">v{version} · Ctrl+{settings?.priceKey ?? 'D'} sobre um item · Ctrl+Shift+{settings?.priceKey ?? 'D'} no inventário, Ritual, aba de moedas ou tela de escolha · Ctrl+Shift+{settings?.mapKey ?? 'M'} começa um mapa</span>
        </div>
        <div className="meta">
          <span>
            Liga: <b>{snap?.league.name ?? '—'}</b>
          </span>
          <span>
            1 Divine = <b>{snap ? `${snap.divineInExalted} ex` : '—'}</b>
          </span>
          <span>
            Atualizado: <b>{fmtDate(snap?.fetchedAt)}</b>
          </span>
          <span>
            Próxima: <b>{fmtDate(state?.nextRefreshAt)}</b>
          </span>
          <button disabled={updating} onClick={() => void window.overlay.refresh()}>
            {updating ? `Atualizando ${status.done}/${status.total}…` : 'Atualizar agora'}
          </button>
          <button className="ghost" onClick={() => setShowMaps((v) => !v)}>
            Lucro por mapa
          </button>
          <button className="ghost" onClick={() => setShowSettings((v) => !v)}>
            Configurações
          </button>
        </div>
      </header>

      <UpdateBar update={update} />

      {status?.state === 'error' && (
        <div className="banner error">
          Falha ao atualizar ({fmtDate(status.at)}): {status.message}
          {snap ? ' Usando o último cache salvo.' : ''}
        </div>
      )}
      {state?.offline && status?.state !== 'error' && (
        <div className="banner">Sem conexão com o poe.ninja: mostrando o último cache salvo.</div>
      )}
      {snap && snap.failedCategories.length > 0 && (
        <div className="banner">Categorias que falharam nesta coleta (mantidos os valores anteriores): {snap.failedCategories.join(', ')}</div>
      )}

      {showSettings && settings && (
        <section className="settings">
          <label>
            Liga
            <select value={settings.league} onChange={(e) => void save({ league: e.target.value })}>
              <option value="auto">Automática (liga atual)</option>
              {state?.leagues.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Atualizar a cada (min, mínimo 30)
            <input
              type="number"
              min={30}
              step={5}
              defaultValue={settings.refreshMinutes}
              onBlur={(e) => void save({ refreshMinutes: Number(e.target.value) })}
            />
          </label>
          <label>
            Atalho de preço (Ctrl + letra)
            <input
              type="text"
              maxLength={1}
              style={{ width: 60, textTransform: 'uppercase' }}
              defaultValue={settings.priceKey}
              onBlur={(e) => void save({ priceKey: e.target.value })}
            />
          </label>
          <label>
            Atalho de começo de mapa (Ctrl + Shift + letra)
            <input
              key={settings.mapKey}
              type="text"
              maxLength={1}
              style={{ width: 60, textTransform: 'uppercase' }}
              defaultValue={settings.mapKey}
              onBlur={(e) => void save({ mapKey: e.target.value })}
            />
          </label>
          <label>
            Etiqueta fica na tela (s)
            <input
              type="number"
              min={2}
              max={60}
              defaultValue={settings.popupSeconds}
              onBlur={(e) => void save({ popupSeconds: Number(e.target.value) })}
            />
          </label>
          <label>
            Token do GitHub para atualizações (só leitura)
            <input
              type="password"
              placeholder="github_pat_…"
              defaultValue={settings.updateToken}
              onBlur={(e) => void save({ updateToken: e.target.value })}
            />
          </label>
          <label>
            Contato no User-Agent (opcional, o poe.ninja pede)
            <input
              type="text"
              placeholder="ex.: seu Discord ou e-mail"
              defaultValue={settings.contact}
              onBlur={(e) => void save({ contact: e.target.value })}
            />
          </label>
        </section>
      )}

      {showMaps && maps && <Maps log={maps} divine={snap?.divineInExalted ?? 0} mapKey={settings?.mapKey ?? 'M'} priceKey={settings?.priceKey ?? 'D'} />}

      <div className="filters">
        <input autoFocus placeholder="Buscar item…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="all">Todas as categorias ({snap?.items.length ?? 0})</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {!snap ? (
        <div className="empty">{updating ? 'Baixando preços do poe.ninja…' : 'Nenhum preço ainda. Clique em “Atualizar agora”.'}</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th />
                <th onClick={() => toggleSort('name')}>Item</th>
                <th onClick={() => toggleSort('category')}>Categoria</th>
                <th className="num" onClick={() => toggleSort('exalted')}>
                  Preço
                </th>
                <th className="num" onClick={() => toggleSort('exalted')}>
                  Exalted
                </th>
                <th className="num" onClick={() => toggleSort('exalted')}>
                  Divine
                </th>
                <th className="num" onClick={() => toggleSort('volume')}>
                  Volume
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((i) => (
                <tr key={`${i.category}|${i.id}|${i.variant ?? ''}`}>
                  <td className="icon">{i.icon && <img src={i.icon} alt="" loading="lazy" />}</td>
                  <td>
                    {i.name}
                    {i.variant && <span className="variant"> ({i.variant})</span>}
                  </td>
                  <td className="cat">{i.category}</td>
                  <td className="num price">{formatPrice(i)}</td>
                  <td className="num">{i.exalted.toLocaleString('pt-BR')}</td>
                  <td className="num">{i.divine.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}</td>
                  <td className="num dim">{i.volume?.toLocaleString('pt-BR') ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <footer>Preços: poe.ninja · App pessoal, não afiliado à Grinding Gear Games.</footer>
    </div>
  )
}

/** Valor com sinal: em Divine a partir de 1, senão em Exalted. */
function signed(exalted: number, divine: number): string {
  const inDiv = divine > 0 && Math.abs(exalted) >= divine
  const v = inDiv ? exalted / divine : exalted
  const text = Math.abs(v).toLocaleString('pt-BR', { maximumFractionDigits: inDiv ? 2 : 1 })
  return `${v < 0 ? '−' : '+'}${text} ${inDiv ? 'div' : 'ex'}`
}

function Maps(p: { log: MapLog; divine: number; mapKey: string; priceKey: string }): React.JSX.Element {
  const sum = summarize(p.log.maps)
  return (
    <section className="maps">
      <div className="maps-head">
        <span>
          Mapas medidos: <b>{sum.maps}</b>
        </span>
        <span>
          Lucro total: <b>{signed(sum.exalted, p.divine)}</b>
        </span>
        {sum.maps > 0 && (
          <span>
            Média por mapa: <b>{signed(sum.exalted / sum.maps, p.divine)}</b>
          </span>
        )}
        {sum.minutes >= 1 && (
          <span>
            Por hora: <b>{signed((sum.exalted / sum.minutes) * 60, p.divine)}</b>
          </span>
        )}
        {p.log.maps.length > 0 && (
          <button className="ghost small" onClick={() => confirm('Apagar o histórico de mapas?') && void window.overlay.clearMaps()}>
            Apagar histórico
          </button>
        )}
      </div>
      {p.log.maps.length === 0 ? (
        <p>
          Com o inventário aberto, aperte Ctrl+Shift+{p.mapKey} ao começar o mapa e Ctrl+Shift+{p.priceKey} no fim, antes de guardar os itens no baú.
        </p>
      ) : (
        <div className="maps-list">
          <table>
            <tbody>
              {p.log.maps.map((m) => (
                <tr key={m.number}>
                  <td>Mapa {m.number}</td>
                  <td>{fmtDate(m.startedAt)}</td>
                  <td>{m.endedAt ? `${Math.max(1, Math.round((Date.parse(m.endedAt) - Date.parse(m.startedAt)) / 60_000))} min` : '—'}</td>
                  <td className={`num ${m.profitExalted === undefined ? 'dim' : m.profitExalted < 0 ? 'loss' : 'price'}`}>
                    {m.profitExalted === undefined ? 'sem leitura no fim' : signed(m.profitExalted, p.divine)}
                    {m.partial && ' (parcial)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function UpdateBar({ update }: { update: UpdateState }): React.JSX.Element {
  const check = (): void => void window.overlay.checkUpdates()
  let text: string
  switch (update.state) {
    case 'checking':
      text = 'Procurando atualização…'
      break
    case 'none':
      text = `App atualizado (conferido às ${new Date(update.checkedAt).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}).`
      break
    case 'downloading':
      text = `Baixando a versão ${update.version}… ${update.percent}%`
      break
    case 'ready':
      text = `A versão ${update.version} está pronta.`
      break
    case 'disabled':
      text = update.reason
      break
    case 'error':
      text = `Não deu para checar atualizações: ${update.message}`
      break
    default:
      text = ''
  }
  return (
    <div className={`updatebar ${update.state}`}>
      <span>{text}</span>
      {update.state === 'ready' ? (
        <button onClick={() => void window.overlay.installUpdate()}>Reiniciar e atualizar</button>
      ) : (
        <button className="ghost small" disabled={update.state === 'checking' || update.state === 'downloading'} onClick={check}>
          Checar atualizações
        </button>
      )}
    </div>
  )
}
