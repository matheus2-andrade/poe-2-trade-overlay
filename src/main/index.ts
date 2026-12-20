import { app, BrowserWindow, ipcMain, Menu, nativeImage, net, shell, Tray } from 'electron'
import { join } from 'node:path'
import { parseItemText } from '../shared/itemText'
import { buildIndex } from '../shared/lookup'
import type { ParsedItem } from '../shared/itemText'
import { findPrice } from '../shared/lookup'
import { priceCheck } from '../shared/priceCheck'
import type { PopupData, PriceEntry, PriceSnapshot, Settings, TradeResult } from '../shared/types'
import { PriceHotkey } from './hotkey'
import { PricePopup } from './popup'
import { PriceService } from './prices/service'
import { SettingsStore } from './settings'
import { TradeClient } from './trade/client'
import { Updater } from './updater'

const APP_UA = `poe2-trade-overlay/${app.getVersion()} (uso pessoal)`

let win: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false

const settings = new SettingsStore(join(app.getPath('userData'), 'settings.json'))
const prices = new PriceService({
  dataDir: join(app.getPath('userData'), 'prices'),
  fetchFn: (url, init) => net.fetch(url, init),
  userAgent: () => (settings.get().contact ? `${APP_UA}; contato: ${settings.get().contact}` : APP_UA),
  league: () => settings.get().league
})

const updater = new Updater(() => settings.get().updateToken)
const popup = new PricePopup()

// Índice por nome, refeito só quando a tabela de preços muda.
let indexFor: PriceSnapshot | null = null
let index = new Map<string, PriceEntry[]>()
function currentIndex(): Map<string, PriceEntry[]> {
  const snap = prices.state.snapshot
  if (snap && snap !== indexFor) {
    index = buildIndex(snap)
    indexFor = snap
  }
  return index
}

const trade = new TradeClient(
  join(app.getPath('userData'), 'prices'),
  ((url: string, init?: RequestInit) => net.fetch(url, init)) as never,
  () => APP_UA
)

/** Converte um preço do trade (ex.: 3 "alch") para Exalted com a tabela do poe.ninja. */
function toExalted(amount: number, currency: string): number | null {
  const snap = prices.state.snapshot
  if (!snap) return currency === 'exalted' ? amount : null
  const byId = snap.items.find((i) => i.category === 'Currency' && i.id === currency)
  const name = trade.currencyName(currency)
  const entry = byId ?? (name ? findPrice(currentIndex(), name) : undefined)
  return entry ? amount * entry.exalted : null
}

let pressId = 0
async function onItemText(text: string): Promise<void> {
  const item = parseItemText(text)
  if (!item) return
  const id = ++pressId
  try {
    await trade.ensureData(item.lang)
  } catch (err) {
    console.error('Falha ao baixar dados do trade', err)
  }
  const translate = (n: string): string | undefined => trade.translate(n)
  const result = priceCheck(currentIndex(), item, translate)
  const snap = prices.state.snapshot
  const base: PopupData = {
    result,
    fetchedAt: snap?.fetchedAt ?? null,
    englishName: item.lang === 'pt' ? trade.translate(item.name) : undefined,
    divineInExalted: snap?.divineInExalted
  }
  // Raros e mágicos sempre; únicos e itens brancos quando o poe.ninja não tem preço.
  const needTrade = result.kind === 'rare' || (result.kind === 'unknown' && (item.rarity === 'Unique' || item.rarity === 'Normal'))
  await popup.show(needTrade ? { ...base, trade: { kind: 'searching' } } : base, settings.get().popupSeconds)
  if (!needTrade) return
  const t = await searchTrade(item, snap?.league.id ?? 'Standard')
  if (id === pressId) popup.update({ ...base, trade: t })
}

async function searchTrade(item: ParsedItem, league: string): Promise<TradeResult> {
  try {
    return await trade.search(item, league, toExalted)
  } catch (err) {
    return { kind: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}

const hotkey = new PriceHotkey(
  () => settings.get().priceKey,
  (text) => void onItemText(text),
  () => popup.hide()
)

function resource(name: string): string {
  return app.isPackaged ? join(process.resourcesPath, 'resources', name) : join(__dirname, '../../resources', name)
}

function createWindow(): void {
  win = new BrowserWindow({
    width: 980,
    height: 720,
    minWidth: 720,
    minHeight: 480,
    title: 'PoE2 Trade Overlay',
    backgroundColor: '#14110c',
    icon: resource('tray.png'),
    autoHideMenuBar: true,
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true }
  })
  win.on('close', (e) => {
    // Fechar a janela só esconde: o app segue na bandeja atualizando os preços.
    if (!quitting) {
      e.preventDefault()
      win?.hide()
    }
  })
  win.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

function showWindow(): void {
  if (!win) createWindow()
  win!.show()
  win!.focus()
}

function createTray(): void {
  tray = new Tray(nativeImage.createFromPath(resource('tray.png')))
  tray.setToolTip('PoE2 Trade Overlay')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir tabela de preços', click: showWindow },
      { label: 'Atualizar preços agora', click: () => void prices.refresh() },
      {
        label: 'Abrir última busca do trade',
        click: () => {
          if (trade.lastSearchUrl) void shell.openExternal(trade.lastSearchUrl)
        }
      },
      { label: 'Checar atualizações do app', click: () => void updater.check().then(showWindow) },
      { type: 'separator' },
      {
        label: 'Sair',
        click: () => {
          quitting = true
          app.quit()
        }
      }
    ])
  )
  tray.on('double-click', showWindow)
}

function registerIpc(): void {
  ipcMain.handle('prices:get', () => prices.state)
  ipcMain.handle('prices:refresh', () => prices.refresh())
  ipcMain.handle('settings:get', () => settings.get())
  ipcMain.handle('settings:set', async (_e, patch: Partial<Settings>) => {
    const before = settings.get()
    const next = await settings.set(patch)
    if (next.refreshMinutes !== before.refreshMinutes) prices.schedule(next.refreshMinutes)
    if (next.league !== before.league) void prices.refresh()
    if (next.updateToken && next.updateToken !== before.updateToken) void updater.check()
    return next
  })
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('update:get', () => updater.state)
  ipcMain.handle('update:check', () => updater.check())
  ipcMain.handle('update:install', () => {
    quitting = true
    updater.install()
  })
  prices.on('state', (state) => win?.webContents.send('prices:state', state))
  updater.on('state', (state) => win?.webContents.send('update:state', state))
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', showWindow)
  app.whenReady().then(async () => {
    app.setAppUserModelId('io.github.matheus2-andrade.poe2-trade-overlay')
    await settings.load()
    await prices.loadFromDisk()
    registerIpc()
    createTray()
    createWindow()
    prices.schedule(settings.get().refreshMinutes)
    // Dados do trade (tradução e mods) ficam prontos antes do primeiro atalho.
    void trade.ensureData('pt').catch(() => undefined)
    void trade.ensureData('en').catch(() => undefined)
    try {
      hotkey.start()
    } catch (err) {
      console.error('Falha ao iniciar o atalho global', err)
    }
    // Procura atualização ao abrir e a cada 6 horas (só faz algo com token salvo).
    setTimeout(() => void updater.check(), 10_000)
    setInterval(() => void updater.check(), 6 * 60 * 60_000)
  })
  app.on('before-quit', () => {
    quitting = true
    prices.stop()
    hotkey.stop()
  })
  app.on('window-all-closed', () => {
    /* continua na bandeja */
  })
}
