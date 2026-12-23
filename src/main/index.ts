import { app, BrowserWindow, ipcMain, Menu, nativeImage, net, screen, shell, Tray } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { parseItemText } from '../shared/itemText'
import { buildIndex } from '../shared/lookup'
import type { ParsedItem } from '../shared/itemText'
import { findPrice, wholePrice } from '../shared/lookup'
import { priceCheck } from '../shared/priceCheck'
import { ScreenMatcher, type NameCandidate } from '../shared/screenMatch'
import { missingText, stackText, totalText, valueStash } from '../shared/stashValue'
import { cellFor, cellLook, findItemGrids, itemRect } from '../shared/itemGrid'
import { SHAPES, valueGrid } from '../shared/gridValue'
import { findCurrencyTab, TOTAL_AREA, type Rect, type TabFit } from '../shared/stashTab'
import type { PopupData, PriceEntry, PriceSnapshot, ScreenLabel, Settings, StashView, TradeResult } from '../shared/types'
import { PriceHotkey } from './hotkey'
import { IconStore } from './icons'
import { Ocr, unpackedWorkerPath } from './ocr'
import { PricePopup } from './popup'
import { PriceService } from './prices/service'
import { captureAroundCursor, prepareForOcr, ScreenOverlay, toImg, type Capture } from './screen'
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
    divineInExalted: snap?.divineInExalted,
    chaosInExalted: toExalted(1, 'chaos') ?? undefined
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

function resource(name: string): string {
  return app.isPackaged ? join(process.resourcesPath, 'resources', name) : join(__dirname, '../../resources', name)
}

// ---- Fase 4: telas de escolha (runas, Expedição, Ritual) por OCR ----

const ocr = new Ocr({
  // No instalador o modelo vai em resources/ocr; em desenvolvimento vem do node_modules.
  langPath: app.isPackaged ? resource('ocr') : join(__dirname, '../../node_modules/@tesseract.js-data/por/4.0.0'),
  cachePath: join(app.getPath('userData'), 'ocr-cache'),
  workerPath: app.isPackaged ? unpackedWorkerPath(app.getAppPath()) : undefined
})
const screenOverlay = new ScreenOverlay()

// Nomes conhecidos (português e inglês) que têm preço, refeitos quando a tabela ou a tradução mudam.
let matcherFor: { snap: PriceSnapshot | null; tr: Map<string, string> | null } = { snap: null, tr: null }
let matcher = new ScreenMatcher([])
function currentMatcher(): ScreenMatcher {
  const snap = prices.state.snapshot
  const tr = trade.translationMap
  if (snap !== matcherFor.snap || tr !== matcherFor.tr) {
    const list: NameCandidate[] = []
    for (const entry of snap?.items ?? []) list.push({ display: entry.name, en: entry.name })
    // Também os nomes sem preço: assim a etiqueta avisa "sem preço" em vez de sumir.
    for (const [pt, en] of tr ?? []) list.push({ display: pt, en })
    matcher = new ScreenMatcher(list)
    matcherFor = { snap, tr }
  }
  return matcher
}

/** Inteiro como no jogo; abaixo de 1 Exalted mostra "< 1 ex" (a ordem das opções usa o valor exato). */
function screenPrice(exalted: number): string {
  return exalted < 0.95 ? '< 1 ex' : wholePrice(exalted, prices.state.snapshot?.divineInExalted ?? 0)
}

// ---- Aba de moedas do baú: quanto dá em Divine ----

const icons = new IconStore(
  join(app.getPath('userData'), 'prices'),
  (url, init) => net.fetch(url, init),
  () => APP_UA
)
prices.on('state', ({ snapshot }: { snapshot: PriceSnapshot | null }) => {
  if (snapshot) void icons.sync(snapshot).catch((err) => console.error('Falha ao baixar os ícones', err))
})

function stashView(capture: Pick<Capture, 'origin' | 'scale'>, img: ReturnType<typeof toImg>, fit: TabFit, snap: PriceSnapshot): StashView {
  const report = valueStash(img, fit, { index: currentIndex(), divineInExalted: snap.divineInExalted, icons: icons.matcher })
  const toScreen = (r: Rect): Rect => ({
    x: capture.origin.x + r.x / capture.scale,
    y: capture.origin.y + r.y / capture.scale,
    width: r.width / capture.scale,
    height: r.height / capture.scale
  })
  const a = TOTAL_AREA
  return {
    stacks: report.stacks.map((s) => ({
      ...toScreen(s.rect),
      text: s.problem ? (s.problem === 'price' ? 'sem preço' : '?') : stackText(s),
      ok: !s.problem
    })),
    area: toScreen({ x: fit.x + a.x * fit.scale, y: fit.y + a.y * fit.scale, width: a.width * fit.scale, height: a.height * fit.scale }),
    total: totalText(report),
    exalted: `${Math.round(report.exalted).toLocaleString('pt-BR')} ex`,
    missing: missingText(report)
  }
}

async function onScreenKey(): Promise<void> {
  const seconds = Math.max(12, settings.get().popupSeconds * 2)
  // Esconde etiquetas antigas para elas não entrarem no print (e serem lidas de novo).
  popup.hide()
  screenOverlay.hide()
  await new Promise((r) => setTimeout(r, 80))
  const capture = await captureAroundCursor()
  if (!capture) {
    await screenOverlay.show({ labels: [], status: 'Não consegui capturar a tela (o jogo está em tela cheia exclusiva?)' }, 6)
    return
  }
  // A aba de moedas tem desenho próprio; qualquer outra tela segue para o OCR.
  const img = toImg(capture.full)
  const fit = findCurrencyTab(img)
  if (fit) {
    const snap = prices.state.snapshot
    await screenOverlay.show(
      snap ? { labels: [], stash: stashView(capture, img, fit, snap) } : { labels: [], status: 'Ainda sem preços: abra o app e atualize.' },
      snap ? seconds : 6
    )
    return
  }
  await screenOverlay.show({ labels: [], region: capture.region, status: 'Lendo a tela…' }, seconds)
  await trade.ensureData('pt').catch(() => undefined)
  const lines = await ocr.read(prepareForOcr(capture.crop))
  const idx = currentIndex()
  const labels: ScreenLabel[] = []
  for (const m of currentMatcher().matchLines(lines)) {
    const entry = findPrice(idx, m.candidate.en)
    // Logo depois do nome lido (não do fim da linha do OCR, que pode pegar a tela ao lado).
    const { x1, y0, y1 } = m.bbox
    labels.push({
      x: capture.region.x + x1 / capture.scale + 8,
      y: capture.region.y + y0 / capture.scale,
      height: (y1 - y0) / capture.scale,
      name: m.candidate.en,
      // Preço da unidade em destaque: o OCR às vezes lê "1" como "7" na quantidade.
      price: entry ? screenPrice(entry.exalted) : 'sem preço',
      total: entry && m.quantity > 1 ? `×${m.quantity} = ${screenPrice(entry.exalted * m.quantity)}` : undefined,
      exalted: entry ? entry.exalted * m.quantity : 0,
      quantity: m.quantity
    })
  }
  if (labels.filter((l) => l.exalted > 0).length > 1) {
    const top = Math.max(...labels.map((l) => l.exalted))
    if (top > 0) for (const l of labels) l.best = l.exalted === top
  }
  await screenOverlay.show(
    labels.length
      ? { labels }
      : { labels, region: capture.region, status: 'Nenhum item com preço reconhecido perto do mouse.' },
    labels.length ? seconds : 5
  )
}

const hotkey = new PriceHotkey(
  () => settings.get().priceKey,
  (text) => void onItemText(text),
  () => {
    popup.hide()
    screenOverlay.hide()
  },
  onScreenKey
)

/**
 * Autoteste do OCR no app instalado (usado pelo CI no Windows):
 * "PoE2 Trade Overlay.exe --ocr-selftest <imagem.png> <saida.json>".
 */
async function ocrSelfTest(input: string, output: string): Promise<void> {
  const started = Date.now()
  try {
    const png = prepareForOcr(nativeImage.createFromBuffer(await readFile(input)))
    const lines = await ocr.read(png)
    await writeFile(output, JSON.stringify({ ok: true, ms: Date.now() - started, lines }, null, 2))
  } catch (err) {
    await writeFile(output, JSON.stringify({ ok: false, error: String(err instanceof Error ? err.stack : err) }, null, 2))
  }
  await ocr.stop().catch(() => undefined)
  app.exit(0)
}

/**
 * Autoteste da aba de moedas com preços e ícones reais (teste manual do CI):
 * "electron . --stash-selftest <imagem.png> <saida.json> [desenho.png]".
 */
async function stashSelfTest(input: string, output: string, shot?: string): Promise<void> {
  try {
    await prices.loadFromDisk()
    const state = await prices.refresh()
    const snap = state.snapshot
    if (!snap) throw new Error(state.status.state === 'error' ? state.status.message : 'sem preços')
    const syncStart = Date.now()
    await icons.sync(snap)
    const syncMs = Date.now() - syncStart
    const started = Date.now()
    const img = toImg(nativeImage.createFromBuffer(await readFile(input)))
    const fit = findCurrencyTab(img)
    if (!fit) throw new Error('aba de moedas não encontrada')
    const report = valueStash(img, fit, { index: currentIndex(), divineInExalted: snap.divineInExalted, icons: icons.matcher })
    const ms = Date.now() - started
    // Confere também os espaços fixos: o ícone de lá tem que ser o do item esperado.
    const slots = report.stacks.map((s) => ({
      item: s.item,
      count: s.count,
      value: s.problem ?? stackText(s),
      icons: icons.matcher?.rank(img, s.rect).slice(0, 3).map((h) => `${h.ref.name} ${h.score.toFixed(3)}`)
    }))
    if (shot) {
      const origin = screen.getPrimaryDisplay().bounds
      await screenOverlay.show({ labels: [], stash: stashView({ origin, scale: 1 }, img, fit, snap) }, 60)
      await new Promise((r) => setTimeout(r, 800))
      await writeFile(shot, (await screenOverlay.snapshot()).toPNG())
    }
    const out = { ok: true, ms, syncMs, icons: icons.matcher?.size, fit, total: totalText(report), missing: missingText(report), slots }
    await writeFile(output, JSON.stringify(out, null, 1))
  } catch (err) {
    await writeFile(output, JSON.stringify({ ok: false, error: String(err instanceof Error ? err.stack : err) }, null, 2))
  }
  app.exit(0)
}

/**
 * Autoteste do inventário e do Ritual com preços e ícones reais (teste manual do CI):
 * "electron . --grid-selftest <imagem.png> <saida.json> [desenho.png]".
 */
async function gridSelfTest(input: string, output: string): Promise<void> {
  try {
    await prices.loadFromDisk()
    const snap = (await prices.refresh()).snapshot
    if (!snap) throw new Error('sem preços')
    await icons.sync(snap)
    const img = toImg(nativeImage.createFromBuffer(await readFile(input)))
    const started = Date.now()
    const grids = findItemGrids(img, cellFor(1080))
    const found = Date.now() - started
    const out = grids.map((grid) => ({ grid, report: valueGrid(img, grid, { index: currentIndex(), divineInExalted: snap.divineInExalted, icons: icons.matcher }) }))
    const ms = Date.now() - started
    const debug = grids.map((g) => g.kind + ' ' + Array.from({ length: g.rows * 7 }, (_, n) => {
      const col = n % 7, row = Math.floor(n / 7)
      const look = cellLook(img, itemRect(g, col, row))
      if (!look.filled) return ''
      return SHAPES.filter(([w, h]) => col + w <= g.cols && row + h <= g.rows).map(([w, h]) => {
        const item = itemRect(g, col, row, w, h)
        const side = Math.max(item.width, item.height)
        const area = { x: item.x + (item.width - side) / 2, y: item.y + (item.height - side) / 2, width: side, height: side }
        return `\n${col},${row} ${w}x${h} ` + icons.matcher!.rank(img, { area, item, bg: look.bg, aspect: w / h }).slice(0, 3).map((x) => `${x.ref.name} ${x.score.toFixed(3)}`).join(' | ')
      }).join('')
    }).join(''))
    await writeFile(output, JSON.stringify({ ok: true, found, ms, icons: icons.matcher?.size, out }, null, 1) + debug.join('\n') + '\n' + icons.aspects())
  } catch (err) {
    await writeFile(output, String(err instanceof Error ? err.stack : err))
  }
  app.exit(0)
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

const selfTest = process.argv.indexOf('--ocr-selftest')
const gridTest = process.argv.indexOf('--grid-selftest')
const stashTest = process.argv.indexOf('--stash-selftest')
if (gridTest >= 0) {
  void app.whenReady().then(() => gridSelfTest(process.argv[gridTest + 1], process.argv[gridTest + 2]))
} else if (selfTest >= 0) {
  void app.whenReady().then(() => ocrSelfTest(process.argv[selfTest + 1], process.argv[selfTest + 2]))
} else if (stashTest >= 0) {
  const [input, output, shot] = process.argv.slice(stashTest + 1)
  app.on('window-all-closed', () => undefined)
  void app.whenReady().then(() => stashSelfTest(input, output, shot))
} else if (!app.requestSingleInstanceLock()) {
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
    ocr.warmUp()
    // Procura atualização ao abrir e a cada 6 horas (só faz algo com token salvo).
    setTimeout(() => void updater.check(), 10_000)
    setInterval(() => void updater.check(), 6 * 60 * 60_000)
  })
  app.on('before-quit', () => {
    quitting = true
    prices.stop()
    hotkey.stop()
    void ocr.stop()
  })
  app.on('window-all-closed', () => {
    /* continua na bandeja */
  })
}
