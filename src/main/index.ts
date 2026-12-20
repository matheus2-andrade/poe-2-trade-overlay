import { app, BrowserWindow, ipcMain, Menu, nativeImage, net, shell, Tray } from 'electron'
import { join } from 'node:path'
import type { Settings } from '../shared/types'
import { PriceService } from './prices/service'
import { SettingsStore } from './settings'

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
    return next
  })
  prices.on('state', (state) => win?.webContents.send('prices:state', state))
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
  })
  app.on('before-quit', () => {
    quitting = true
    prices.stop()
  })
  app.on('window-all-closed', () => {
    /* continua na bandeja */
  })
}
