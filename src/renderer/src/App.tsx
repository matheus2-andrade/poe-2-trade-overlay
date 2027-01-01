import { useEffect, useState } from 'react'
import type { MapLog } from '../../shared/mapSession'
import { isSnoozed, SNOOZE_MS } from '../../shared/changelog'
import { TABS, type PriceState, type Settings, type TabId, type UpdateState } from '../../shared/types'
import mark from './mark.svg'
import { Commands } from './Commands'
import { categoryName, fmtDate } from './format'
import { LootFilterPage } from './LootFilterPage'
import { Maps } from './Maps'
import { NavIcon } from './NavIcon'
import { DEFAULT_FILTERS, Prices } from './Prices'
import { Quick } from './Quick'
import { Range } from './Range'
import { SettingsPage } from './SettingsPage'
import { UpdateDialog } from './UpdateDialog'

const TAB_NAMES: Record<TabId, string> = { prices: 'Preços', commands: 'Comandos', quick: 'Atalhos', ring: 'Alcance', maps: 'Lucro por mapa', filter: 'Filtro de itens', settings: 'Configurações' }

/** Escrevendo num campo ou com um quadro aberto, um Enter cairia no botão de atualizar. */
function busy(): boolean {
  if (!document.hasFocus()) return false
  const el = document.activeElement
  const typing = (el instanceof HTMLInputElement && el.type !== 'checkbox') || el instanceof HTMLTextAreaElement
  return (typing && el.value !== '') || el instanceof HTMLSelectElement || !!document.querySelector('dialog[open], :popover-open')
}

export function App(): React.JSX.Element {
  const [tab, setTab] = useState<TabId>('prices')
  const [state, setState] = useState<PriceState | null>(null)
  const [names, setNames] = useState<Record<string, string> | null>(null)
  const [settings, setSettings] = useState<Settings | null>(null)
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  const [version, setVersion] = useState('')
  const [maps, setMaps] = useState<MapLog | null>(null)
  // Fica aqui para o lote não se perder se a pessoa for olhar um preço em outra aba.
  const [draft, setDraft] = useState<MapLog | null>(null)
  const [update, setUpdate] = useState<UpdateState>({ state: 'idle' })
  const [showNotes, setShowNotes] = useState(false)
  const [now, setNow] = useState(Date.now)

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

  // A janela pode ficar dias aberta: o aviso adiado volta sem precisar reabrir o app.
  useEffect(() => {
    const tick = (): void => setNow(Date.now())
    const timer = setInterval(tick, 5 * 60_000)
    window.addEventListener('focus', tick)
    window.addEventListener('blur', tick)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', tick)
      window.removeEventListener('blur', tick)
    }
  }, [])

  const snap = state?.snapshot
  const status = state?.status
  const save = async (patch: Partial<Settings>): Promise<void> => setSettings(await window.overlay.setSettings(patch))

  const ready = update.state === 'ready' ? update : null
  const due = !!ready && !!settings && !isSnoozed(settings.updateSnooze, ready.version, now)
  // As novidades abrem sozinhas, mas esperam quem está no meio de algo; até lá, a faixa já mostra a versão.
  useEffect(() => {
    if (due && !busy()) setShowNotes(true)
  }, [due, now])
  const asking = ready && settings && showNotes
  const postpone = (version: string): void => {
    setShowNotes(false)
    setNow(Date.now())
    const updateSnooze = { version, until: Date.now() + SNOOZE_MS }
    // Já vale aqui, sem esperar a gravação: senão o quadro abriria de novo.
    setSettings((s) => s && { ...s, updateSnooze })
    void save({ updateSnooze })
  }

  return (
    <div className="app">
      {asking && <UpdateDialog update={ready} installed={version} onPostpone={() => postpone(ready.version)} />}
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
        {ready && (
          <div className="banner action">
            <span>A versão {ready.version} está pronta.</span>
            <button className="ghost small" onClick={() => setShowNotes(true)}>
              Ver novidades e atualizar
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
          {tab === 'ring' && settings && <Range settings={settings} save={save} />}
          {tab === 'maps' && settings && maps && <Maps log={maps} snap={snap ?? null} names={names} settings={settings} draft={draft} setDraft={setDraft} />}
          {tab === 'filter' && settings && <LootFilterPage settings={settings} names={names} save={save} />}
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
