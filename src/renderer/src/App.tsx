import { useEffect, useState } from 'react'
import type { MapLog } from '../../shared/mapSession'
import { ratesOf } from '../../shared/money'
import { TABS, type PriceState, type Settings, type TabId, type UpdateState } from '../../shared/types'
import mark from './mark.svg'
import { Commands } from './Commands'
import { categoryName, fmtDate } from './format'
import { Maps } from './Maps'
import { NavIcon } from './NavIcon'
import { DEFAULT_FILTERS, Prices } from './Prices'
import { Quick } from './Quick'
import { Radiance } from './Radiance'
import { SettingsPage } from './SettingsPage'

const TAB_NAMES: Record<TabId, string> = { prices: 'Preços', commands: 'Comandos', quick: 'Atalhos', ring: 'Radiance', maps: 'Lucro por mapa', settings: 'Configurações' }

export function App(): React.JSX.Element {
  const [tab, setTab] = useState<TabId>('prices')
  const [state, setState] = useState<PriceState | null>(null)
  const [names, setNames] = useState<Record<string, string> | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [version, setVersion] = useState('')
  const [maps, setMaps] = useState<MapLog | null>(null)
  const [update, setUpdate] = useState<UpdateState>({ state: 'idle' })

  useEffect(() => {
    void window.overlay.getState().then(setState)
    void window.overlay.getNames().then((n) => n && setNames(n))
    void window.overlay.getSettings().then(setSettings)
    void window.overlay.version().then(setVersion)
    void window.overlay.getUpdateState().then(setUpdate)
    void window.overlay.getMaps().then(setMaps)
    const off = [
      window.overlay.onMaps(setMaps),
      window.overlay.onUpdate(setUpdate),
      window.overlay.onState(setState),
      window.overlay.onNames(setNames),
      window.overlay.onSettings(setSettings),
      window.overlay.onOpenTab(setTab)
    ]
    return () => off.forEach((f) => f())
  }, [])

  const snap = state?.snapshot
  const status = state?.status
  const save = async (patch: Partial<Settings>): Promise<void> => setSettings(await window.overlay.setSettings(patch))

  return (
    <div className="app">
      <aside className="rail">
        <h1>
          <img src={mark} alt="" />
          Vaalet
        </h1>
        <Tabs tab={tab} setTab={setTab} />
        <footer>
          <UpdateStatus update={update} version={version} />
          <p>Preços do poe.ninja. Sem vínculo com a Grinding Gear Games.</p>
        </footer>
      </aside>

      <div className="content">
        {update.state === 'ready' && (
          <div className="banner action">
            <span>A versão {update.version} está pronta.</span>
            <button className="small" onClick={() => void window.overlay.installUpdate()}>
              Reiniciar e atualizar
            </button>
          </div>
        )}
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
          <div className="banner">
            Categorias que falharam nesta coleta (mantidos os valores anteriores): {snap.failedCategories.map(categoryName).join(', ')}
          </div>
        )}

        {tab !== 'prices' && <h2 className="page-title">{TAB_NAMES[tab]}</h2>}
        <main role="tabpanel" id="panel" aria-labelledby={`tab-${tab}`}>
          {tab === 'prices' && <Prices state={state} names={names} filters={filters} setFilters={setFilters} />}
          {tab === 'commands' && settings && <Commands settings={settings} onEdit={() => setTab('settings')} onEditQuick={() => setTab('quick')} />}
          {tab === 'quick' && settings && <Quick settings={settings} save={save} />}
          {tab === 'ring' && settings && <Radiance settings={settings} save={save} />}
          {tab === 'maps' && settings && maps && <Maps log={maps} rates={ratesOf(snap)} settings={settings} />}
          {tab === 'settings' && settings && <SettingsPage settings={settings} leagues={state?.leagues ?? []} save={save} />}
        </main>
      </div>
    </div>
  )
}

function Tabs({ tab, setTab }: { tab: TabId; setTab: (t: TabId) => void }): React.JSX.Element {
  const onKeyDown = (e: React.KeyboardEvent): void => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    e.preventDefault()
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length]
    setTab(next)
    document.getElementById(`tab-${next}`)?.focus()
  }
  return (
    <div className="tabs" role="tablist" aria-orientation="vertical" onKeyDown={onKeyDown}>
      {TABS.map((t) => (
        <button key={t} id={`tab-${t}`} role="tab" aria-selected={t === tab} aria-controls="panel" tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)}>
          <NavIcon tab={t} />
          {TAB_NAMES[t]}
        </button>
      ))}
    </div>
  )
}

function updateText(update: UpdateState): string {
  switch (update.state) {
    case 'checking':
      return 'Procurando atualização…'
    case 'none':
      return `Em dia, conferido às ${new Date(update.checkedAt).toLocaleTimeString('pt-BR', { timeStyle: 'short' })}`
    case 'downloading':
      return `Baixando a versão ${update.version}… ${update.percent}%`
    case 'disabled':
      return update.reason
    case 'error':
      return `Não deu para checar atualizações: ${update.message}`
    default:
      return ''
  }
}

function UpdateStatus({ update, version }: { update: UpdateState; version: string }): React.JSX.Element {
  const text = updateText(update)
  return (
    <div className="update">
      <b>Versão {version}</b>
      {text && <span className={update.state === 'error' ? 'loss' : undefined}>{text}</span>}
      {update.state !== 'ready' && (
        <button
          className="ghost small"
          disabled={update.state === 'checking' || update.state === 'downloading'}
          onClick={() => void window.overlay.checkUpdates()}
        >
          Checar atualizações
        </button>
      )}
    </div>
  )
}
