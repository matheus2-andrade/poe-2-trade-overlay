import { app, BrowserWindow, clipboard, ipcMain, Menu, nativeImage, net, Notification, screen, shell, Tray } from 'electron'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { uIOhook, UiohookKey } from 'uiohook-napi'
import { missingPieces, pieceGroup, pieceLabel, type CharacterAction, type CharacterState } from '../shared/character'
import type { CraftSection } from '../shared/craft'
import { adjustRows, startStep, type AdjustSearch, type AdjustStart } from '../shared/adjust'
import { isGemLine, matchGemLine, rewardGem, type GemMatch } from '../shared/gems'
import { parseItemText, stateNote } from '../shared/itemText'
import { buildIndex } from '../shared/lookup'
import type { ParsedItem } from '../shared/itemText'
import { findPrice } from '../shared/lookup'
import { atLeast, gamePrice, inUnit, ratesOf, signedPrice, stackText, totalText, type Rates } from '../shared/money'
import { priceCheck, type PriceCheckResult } from '../shared/priceCheck'
import { ScreenMatcher, type Box, type NameCandidate } from '../shared/screenMatch'
import { missingText, tabHasItems, valueStash, type StashPrices } from '../shared/stashValue'
import { cellFor, cellLook, findItemGrids, isRewardGrid, itemRect, type ItemGrid } from '../shared/itemGrid'
import { markBest, rankAt, rankUncut, rewardNote, SHAPES, valueGrid, type GridReport } from '../shared/gridValue'
import { batchOf, changeMaps, costOf, currencyValue, fillCosts, mapsOf, netOf, summarize, webLink, type MapAction } from '../shared/mapBatch'
import { endMap, openMap, readDuringMap, readInventory, startMap, type MapLog, type MapRecord } from '../shared/mapSession'
import { findStashTabs, TABS, type Rect, type TabFit, type TabLayout } from '../shared/stashTab'
import { sanitizeRing } from '../shared/ring'
import { isSnoozed } from '../shared/changelog'
import { DEFAULT_QUICK, itemPage, normalizeHotkey, quickActions, sameItemSearch, type ItemAction, type RingAction } from '../shared/quick'
import type { PopupData, PriceEntry, PriceSnapshot, PriceState, ScreenLabel, Settings, StashView, TabId, TradeResult, UpdateState } from '../shared/types'
import { CHECK_EVERY_MS, LOOK_EVERY_MS, UpdateNotice } from '../shared/updateNotice'
import { hasHiddenMod, optionTemplates, readOption, withOption } from '../shared/well'
import { findWellOptions, optionPixels } from '../shared/wellScreen'
import type { UpgradeResult, UpgradeSearch } from '../shared/upgrade'
import { AdjustWindow } from './adjustWindow'
import { CharacterTracker, type PieceResult } from './character'
import { checkCraft } from './craft'
import { PriceHotkey } from './hotkey'
import { gameInFront } from './foreground'
import { IconStore } from './icons'
import { MapStore } from './maps'
import { Ocr, unpackedWorkerPath } from './ocr'
import { PricePopup } from './popup'
import { PriceService } from './prices/service'
import { QuickKeys, searchStash } from './quickKeys'
import { captureAroundCursor, choiceNames, prepareForOcr, ScreenOverlay, toImg, type Capture } from './screen'
import { RingOverlay } from './ring'
import { priceWell, type WellPrices } from './well'
import { copyOldData } from './oldData'
import { SettingsStore } from './settings'
import { HIDDEN_ARG, setOpenAtLogin, syncOpenAtLogin } from './startup'
import { isCompared, isUpgradable, TradeClient } from './trade/client'
import { Updater } from './updater'

const APP_UA = `vaalet/${app.getVersion()} (uso pessoal)`

let win: BrowserWindow | null = null
let tray: Tray | null = null
let quitting = false
// Guardado aqui para o clique continuar valendo enquanto o aviso está na central do Windows.
let updateNotice: Notification | null = null

// Antes de abrir qualquer arquivo: traz os dados de quando o app tinha outro nome.
copyOldData(app.getPath('appData'), app.getPath('userData'))

const settings = new SettingsStore(join(app.getPath('userData'), 'settings.json'))
const prices = new PriceService({
  dataDir: join(app.getPath('userData'), 'prices'),
  fetchFn: (url, init) => net.fetch(url, init),
  userAgent: () => (settings.get().contact ? `${APP_UA}; contato: ${settings.get().contact}` : APP_UA),
  league: () => settings.get().league
})

const updater = new Updater()
const notice = new UpdateNotice()
const popup = new PricePopup()
const adjustWindow = new AdjustWindow()

// Índice por nome, refeito só quando a tabela de preços muda.
let indexFor: PriceSnapshot | null = null
let index = new Map<string, PriceEntry[]>()
let rates: Rates = ratesOf(null)
function currentIndex(): Map<string, PriceEntry[]> {
  const snap = prices.state.snapshot
  if (snap && snap !== indexFor) {
    index = buildIndex(snap)
    rates = ratesOf(snap)
    indexFor = snap
  }
  return index
}
function currentRates(): Rates {
  currentIndex()
  return rates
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

/** Carrega os nomes em português e manda para a tabela. Se falhar, tenta de novo na próxima atualização de preços. */
async function loadNames(): Promise<void> {
  if (trade.portugueseNames) return
  try {
    await trade.ensureData('pt')
    win?.webContents.send('names:state', trade.portugueseNames)
  } catch (err) {
    console.error('Falha ao baixar os nomes em português', err)
  }
}

/** Raros, mágicos e únicos sempre, porque o preço depende dos atributos; gemas e itens brancos quando o poe.ninja não tem preço. */
const needsTrade = ({ kind, item }: PriceCheckResult): boolean =>
  kind === 'rare' || item.rarity === 'Unique' || (kind === 'unknown' && (item.rarity === 'Normal' || item.rarity === 'Gem'))

let pressId = 0
/** Quantas vezes o jogador escondeu os preços: a leitura de tela para se isso mudar no meio dela. */
let dismissals = 0
async function onItemText(text: string): Promise<void> {
  const item = parseItemText(text)
  if (!item) return
  if (character.reading) return onPiece(text, item)
  const id = ++pressId
  adjustWindow.hide()
  try {
    await trade.ensureData(item.lang)
  } catch (err) {
    console.error('Falha ao baixar dados do trade', err)
  }
  if (hasHiddenMod(item) && (await onWell(item, id))) return
  if (id !== pressId) return
  const translate = (n: string): string | undefined => trade.translate(n)
  const result = priceCheck(currentIndex(), item, currentRates(), translate)
  const snap = prices.state.snapshot
  const base: PopupData = {
    result,
    fetchedAt: snap?.fetchedAt ?? null,
    englishName: item.lang === 'pt' ? trade.translate(item.name) : undefined,
    rates: currentRates()
  }
  const needTrade = needsTrade(result)
  if (needTrade) base.adjustKey = settings.get().priceKey
  await popup.show(needTrade ? { ...base, trade: { kind: 'searching' } } : base, settings.get().popupSeconds)
  if (!needTrade) return
  const t = await searchTrade(gemInEnglish(item), snap?.league.id ?? 'Standard')
  if (id !== pressId) return
  popup.update({ ...base, trade: t })
  await showCraft(item, { ...base, trade: t }, id)
}

/** Raros e mágicos: a seção de crafting entra na etiqueta depois do preço, e para se o jogador for embora. */
async function showCraft(item: ParsedItem, shown: PopupData, id: number): Promise<void> {
  if (!settings.get().showCraft || !shown.trade || (item.rarity !== 'Rare' && item.rarity !== 'Magic') || item.unidentified) return
  const open = (): boolean => id === pressId && popup.visible
  // Desligar a opção no meio da conta também para as buscas.
  const alive = (): boolean => open() && settings.get().showCraft
  const seconds = Math.max(12, settings.get().popupSeconds)
  const names = item.lang === 'pt' ? (trade.portugueseNames ?? {}) : {}
  const update = (state: CraftSection['state']): void => {
    popup.update({ ...shown, craft: { names, state } })
    // Cada passo recomeça a contagem: a etiqueta não some no meio da conta nem antes de dar para ler o resultado.
    popup.keep(state.kind === 'working' || (state.kind === 'done' && state.essences.working) ? 25 : seconds)
  }
  try {
    const cost = (name: string): number | null => findPrice(currentIndex(), name)?.exalted ?? null
    const state = await checkCraft(item, { trade, today: shown.trade, league: prices.state.snapshot?.league.id ?? 'Standard', toExalted, cost, alive, onState: update })
    if (state && alive()) update(state)
    else if (open()) popup.update(shown)
  } catch (err) {
    console.error('Falha ao avaliar o crafting', err)
    if (open()) popup.update(shown)
  }
}

/** Gemas são buscadas pelo nome em inglês: na lista em português faltam algumas. */
function gemInEnglish(item: ParsedItem): ParsedItem {
  const name = item.rarity === 'Gem' ? trade.translate(item.name) : undefined
  return name ? { ...item, name, lang: 'en' } : item
}

// ---- Ctrl+Alt+letra: janela em que o jogador escolhe o que entra na busca ----

let adjusting: { id: number; item: ParsedItem; url: string | null; upgradeUrl: string | null } | null = null

async function onAdjustText(text: string, startUpgrade = false): Promise<void> {
  const item = parseItemText(text)
  if (!item) return
  // Moedas, runas e afins têm preço de tabela e nenhum atributo para escolher.
  if (item.rarity === 'Currency' || item.rarity === 'Other') return onItemText(text)
  const id = ++pressId
  popup.hide()
  try {
    await trade.ensureData(item.lang)
  } catch (err) {
    console.error('Falha ao baixar dados do trade', err)
  }
  if (id !== pressId) return
  const compared = isCompared(item) && !item.unidentified
  const { features, unread, category, baseType } = trade.describe(item)
  // Sem os dados em inglês, a janela abre só com o preço.
  const upgrade = await trade.describeUpgrade(item).catch(() => undefined)
  if (id !== pressId) return
  adjusting = { id, item: gemInEnglish(item), url: null, upgradeUrl: null }
  await adjustWindow.show({
    id,
    name: item.name,
    englishName: item.lang === 'pt' ? trade.translate(item.name) : undefined,
    rows: compared ? adjustRows(item, features) : [],
    baseType: compared && category ? baseType : undefined,
    corrupted: compared ? item.corrupted : undefined,
    notes: [
      stateNote(item) ?? '',
      compared && (item.quality ?? 0) < 20 && features.some((f) => /^(p?dps|ar|ev|es)$/.test(f.id)) ? 'DPS e defesas contam com 20% de qualidade, como no site.' : '',
      compared && unread ? `${unread === 1 ? '1 mod não reconhecido ficou' : `${unread} mods não reconhecidos ficaram`} de fora.` : ''
    ].filter(Boolean),
    rates: currentRates(),
    upgrade,
    startUpgrade: startUpgrade && !!upgrade
  }, startUpgrade)
}

/** A janela abre com a busca do Ctrl+letra, já afrouxada se foi preciso; se ela acabou de ser feita, não gasta outra. */
async function onAdjustStart(id: number): Promise<AdjustStart> {
  const current = adjusting
  if (!current || current.id !== id) return { result: { kind: 'error', message: 'Este item já foi trocado por outro.' } }
  const result = (await searchTrade(current.item, prices.state.snapshot?.league.id ?? 'Standard')) as AdjustStart['result']
  if (result.kind !== 'listings') return { result }
  current.url = result.url
  const c = result.compared
  if (!c) return { result }
  return { result, rows: adjustRows(current.item, c.features, c.step, c.dropped, !!c.base), oneMissing: startStep(current.item, c.features, c.step, !!c.base).missing === 1, sameBase: c.base?.used }
}

async function onAdjustSearch(search: AdjustSearch): Promise<TradeResult> {
  const current = adjusting
  if (!current || current.id !== search.id) return { kind: 'error', message: 'Este item já foi trocado por outro.' }
  try {
    const r = await trade.searchAdjusted(current.item, search, prices.state.snapshot?.league.id ?? 'Standard', toExalted)
    if (r.kind === 'listings') current.url = r.url
    return r
  } catch (err) {
    return { kind: 'error', message: err instanceof Error ? err.message : String(err) }
  }
}

async function onUpgradeSearch(search: UpgradeSearch): Promise<UpgradeResult> {
  const current = adjusting
  if (!current || current.id !== search.id) return { kind: 'error', message: 'Este item já foi trocado por outro.' }
  try {
    const r = await trade.searchUpgrade(current.item, search, prices.state.snapshot?.league.id ?? 'Standard', toExalted)
    if (r.kind === 'upgrades') current.upgradeUrl = r.url
    return r
  } catch (err) {
    return { kind: 'error', message: err instanceof Error ? err.message : String(err) }
  }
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
// Fora do Windows não dá para saber o que está na frente: em desenvolvimento, o anel aparece sempre.
const ringOverlay = new RingOverlay(
  () => settings.get().ring,
  () => settings.get().quick.ring.adjust,
  () => process.platform !== 'win32' || gameInFront()
)

/** Um print sem nada do app por cima: etiquetas antigas e o anel seriam lidos como parte do jogo. */
function cleanCapture(): Promise<Capture | null> {
  // A faixa da leitura do personagem sai da tela junto.
  stopReading()
  popup.hide()
  adjustWindow.hide()
  screenOverlay.hide()
  return ringOverlay.hiddenWhile(async () => {
    await new Promise((r) => setTimeout(r, 80))
    return captureAroundCursor()
  })
}

const NO_CAPTURE = 'Não consegui capturar a tela (o jogo está em tela cheia exclusiva?)'

/** Atalhos dos anéis de alcance. O ajuste tira um print por aperto, como as outras leituras. */
async function onRingKey(action: RingAction): Promise<void> {
  if (ringOverlay.adjusting) return
  if (action === 'toggle') return ringOverlay.toggle(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds)
  const capture = await cleanCapture()
  if (!capture) return screenOverlay.show({ labels: [], status: NO_CAPTURE }, 6)
  const shot = `data:image/jpeg;base64,${capture.full.toJPEG(92).toString('base64')}`
  await ringOverlay.adjust(screen.getDisplayNearestPoint(capture.cursor).bounds, shot)
}

// ---- Meu personagem: as peças vestidas, lidas com o mesmo Ctrl+letra, e o valor delas ----

/** Sem nenhuma peça por este tempo, a leitura termina: o Ctrl+letra volta a mostrar preços. */
const READING_SECONDS = 120
let readingTimer: NodeJS.Timeout | null = null

const character = new CharacterTracker({
  file: join(app.getPath('userData'), 'character.json'),
  price: priceForBuild,
  onChange: (state: CharacterState) => win?.webContents.send('character:state', state)
})

/** O preço do Ctrl+letra para uma peça do personagem, sem pressa: espera o limite do trade em vez de desistir. */
async function priceForBuild(text: string): Promise<PieceResult> {
  const item = parseItemText(text)
  const snap = prices.state.snapshot
  if (!item) return { problem: 'Não consegui ler esta peça.' }
  if (!snap || snap.divineInExalted <= 0) return { problem: 'Ainda sem a tabela de preços.' }
  await trade.ensureData(item.lang).catch(() => undefined)
  const result = priceCheck(currentIndex(), item, currentRates(), (n) => trade.translate(n))
  const inDivine = (exalted: number, approx: boolean): PieceResult => ({ price: { divine: exalted / snap.divineInExalted, approx } })
  const table = result.kind === 'priced' ? result.entry.exalted : null
  if (!needsTrade(result)) return table === null ? { problem: 'Sem preço no poe.ninja.' } : inDivine(table, false)
  const pause = (seconds: number): Promise<void> => new Promise((r) => setTimeout(r, seconds * 1000))
  let t: TradeResult
  for (;;) {
    t = await trade.search(item, snap.league.id, toExalted, pause).catch((err): TradeResult => ({ kind: 'error', message: err instanceof Error ? err.message : String(err) }))
    if (t.kind !== 'wait') break
    await pause(t.seconds)
  }
  if (t.kind === 'listings' && t.suggested !== null) return inDivine(t.suggested, t.total < 3 || (!!t.compared && t.compared.basis !== 'equal'))
  // Único sem anúncio parecido: o preço médio dele, sem olhar os atributos.
  if (table !== null) return inDivine(table, true)
  return { problem: t.kind === 'error' ? `Trade: ${t.message}` : 'Nenhum anúncio parecido.' }
}

/** A faixa fica na tela enquanto a leitura dura: é ela que diz que o Ctrl+letra está lendo peças. */
function showReading(status: string, seconds = READING_SECONDS): Promise<void> {
  return screenOverlay.show({ labels: [], status }, seconds)
}

function startReading(swap?: number): void {
  const old = swap === undefined ? undefined : character.piece(swap)
  if (swap !== undefined && !old) return
  popup.hide()
  adjustWindow.hide()
  character.reading = { swap }
  keepReading()
  const key = `Ctrl+${settings.get().priceKey}`
  void showReading(old ? `${pieceLabel(character.state, old)}: ${key} sobre a peça nova · Esc desiste` : `Lendo seu personagem: ${key} sobre cada peça vestida · Esc termina`)
}

function keepReading(): void {
  if (readingTimer) clearTimeout(readingTimer)
  readingTimer = setTimeout(stopReading, READING_SECONDS * 1000)
}

function stopReading(): void {
  if (readingTimer) clearTimeout(readingTimer)
  readingTimer = null
  if (!character.reading) return
  character.reading = null
  screenOverlay.hide()
}

/** Ctrl+letra durante a leitura: a peça entra no personagem, e o preço dela vem depois. */
async function onPiece(text: string, item: ParsedItem): Promise<void> {
  const group = pieceGroup(item)
  keepReading()
  if (!group) return showReading('Isto não é uma peça do personagem · Esc termina a leitura')
  await trade.ensureData(item.lang).catch(() => undefined)
  // Esc enquanto os dados do trade baixavam.
  const reading = character.reading
  if (!reading) return
  const about = trade
    .describe(item)
    .features.filter((f) => !f.minor)
    .slice(0, 3)
    .map((f) => (f.value === null || /\d/.test(f.label) ? f.label : `${f.label} ${f.value.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`))
    .join(' · ')
  const old = reading.swap === undefined ? undefined : character.piece(reading.swap)
  const piece = character.add({ group, text, name: item.name, about, upgradable: isUpgradable(item) }, old?.id)
  if (!piece) return showReading(`Esta peça não serve no lugar de ${pieceLabel(character.state, old!)} · Esc desiste`)
  const label = pieceLabel(character.state, character.piece(piece.id)!)
  if (reading.swap !== undefined) {
    stopReading()
    return showReading(`${label}: ${item.name}`, 5)
  }
  const missing = missingPieces(character.state).map((m) => m.label)
  const rest = missing.length ? `${missing.length === 1 ? 'falta' : 'faltam'} ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` e mais ${missing.length - 3}` : ''}` : 'leia também frascos, patuás e joias'
  return showReading(`${label}: ${item.name} · ${rest} · Esc termina`)
}

function onCharacterAction(action: CharacterAction): void {
  if (action.type === 'read') startReading(action.swap)
  else if (action.type === 'stop') stopReading()
  else if (action.type === 'remove') character.remove(action.id)
  else if (action.type === 'reprice') character.reprice()
  else if (action.type === 'upgrade') {
    const piece = character.piece(action.id)
    if (piece) void onAdjustText(piece.text, true)
  }
}

// ---- Poço das Almas: qual das três opções deixa o item mais caro ----

/** Ctrl+letra num item com mod profanado escondido. false: a janela do Poço não está aberta, e o item segue para o preço comum. */
async function onWell(item: ParsedItem, id: number): Promise<boolean> {
  const capture = await cleanCapture()
  if (!capture || id !== pressId) return id !== pressId
  await screenOverlay.show({ labels: [], status: 'Lendo a tela…' }, 20)
  const img = toImg(capture.full)
  const scale = img.height / 1080
  // O mouse está no item, e as opções ficam logo abaixo dele.
  const x = Math.max(0, Math.round((capture.cursor.x - capture.origin.x) * capture.scale - 350 * scale))
  const y = Math.max(0, Math.round((capture.cursor.y - capture.origin.y) * capture.scale))
  const band = { x, y, width: Math.min(img.width - x, Math.round(700 * scale)), height: Math.min(img.height - y, Math.round(620 * scale)) }
  const lines = await ocr.read(prepareForOcr(capture.full.crop(band)))
  const found = findWellOptions(lines, scale)
  if (id !== pressId) return true
  if (!found) {
    screenOverlay.hide()
    return false
  }
  await trade.ensureData('en').catch(() => undefined)
  const own = trade.statMatchers(item.lang)
  const english = trade.statMatchers('en')
  const templates = optionTemplates(own)
  const rows: { area: Rect; option: ReturnType<typeof withOption> | null }[] = []
  for (const r of found) {
    const area = { ...r, x: r.x + band.x, y: r.y + band.y }
    const { data, width, height } = optionPixels(img, area)
    const png = nativeImage.createFromBitmap(Buffer.from(data), { width, height }).toPNG()
    const mods = readOption((await ocr.read(png)).map((l) => l.text), templates, item, own)
    rows.push({ area, option: mods && withOption(item, mods, own, english) })
  }
  if (id !== pressId) return true
  // Outra janela com um botão Confirmar.
  if (rows.every((r) => !r.option)) {
    screenOverlay.hide()
    return false
  }

  const seconds = Math.max(20, settings.get().popupSeconds * 2)
  const panel = toScreen(capture, { x: rows[0].area.x, y: rows[2].area.y + rows[2].area.height + 60 * scale, width: rows[0].area.width, height: 46 * scale })
  const show = (price: (i: number) => Pick<ScreenLabel, 'price' | 'exalted' | 'best'>, title?: string, note?: string): Promise<void> => {
    const labels = rows.map(({ area, option }, i): ScreenLabel => {
      const at = toScreen(capture, area)
      return { x: at.x + at.width + 14, y: at.y, height: at.height, name: option?.label ?? 'confira esta opção no jogo', quantity: 1, ...price(i) }
    })
    return screenOverlay.show({ labels, views: title ? [{ stacks: [], summary: { title, note, compact: true, area: panel, missing: [] } }] : [] }, title ? seconds : 60)
  }
  const unread = { price: 'não consegui ler', exalted: 0 }
  await show((i) => (rows[i].option ? { price: 'buscando…', exalted: 0 } : unread))
  const options = rows.flatMap((r) => r.option ?? [])
  const result = await priceWell(item, options, {
    trade,
    league: prices.state.snapshot?.league.id ?? 'Standard',
    toExalted,
    alive: () => id === pressId && screenOverlay.visible
  }).catch((err): WellPrices => ({ prices: options.map(() => null), verdict: { kind: 'unknown' }, approx: false, error: err instanceof Error ? err.message : String(err) }))
  if (!result) return true
  const complete = options.length === rows.length
  await show((i) => {
    const option = rows[i].option
    if (!option) return unread
    const n = options.indexOf(option)
    const price = result.prices[n]
    if (price === null) return { price: result.error || result.wait ? 'sem preço' : 'poucos anúncios', exalted: 0 }
    return { price: `${result.approx ? '~' : ''}${gamePrice(price, currentRates())}`, exalted: price, best: complete && result.verdict.kind === 'best' && result.verdict.index === n }
  }, ...wellSummary(result, complete))
  return true
}

/** A faixa embaixo das opções: o que concluir delas. */
function wellSummary(r: WellPrices, complete: boolean): [title: string, note?: string] {
  const key = settings.get().priceKey
  if (r.wait) return [`O trade pediu uma pausa: aperte Ctrl+${key} de novo em ${r.wait} s`]
  if (r.error) return ['O trade não respondeu', r.error]
  if (!complete) return ['Não li todas as opções, então não dá para apontar a melhor']
  const note = r.approx ? '~ comparado com itens mais fracos que o seu' : undefined
  if (r.verdict.kind === 'close') return ['Preços parecidos: fique com a que serve para você', note]
  if (r.verdict.kind === 'unknown') return ['Faltam anúncios parecidos para apontar a melhor', note]
  return ['Preço do seu item com cada opção', note]
}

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
    for (const [pt, en] of tr ?? []) list.push({ display: pt, en }, { display: en, en })
    matcher = new ScreenMatcher(list)
    matcherFor = { snap, tr }
  }
  return matcher
}

// ---- Gemas das telas de escolha: preço do site de trade ----

let gemMatcherFor: NameCandidate[] | null = null
let gemMatcher = new ScreenMatcher([])
function currentGemMatcher(): ScreenMatcher {
  if (trade.gemNames !== gemMatcherFor) {
    gemMatcher = new ScreenMatcher(trade.gemNames)
    gemMatcherFor = trade.gemNames
  }
  return gemMatcher
}

/** Buscas de gema por aperto: cabe no limite do trade (5 a cada 10 s), com uma de folga. */
const GEMS_PER_PRESS = 4
/** Quanto tempo vale um preço de gema já buscado, para repetir o atalho sem gastar outra busca. */
const GEM_TTL = 30 * 60_000
/** Preço em Exalted por liga, gema e nível; null = nenhum anúncio. */
const gemPrices = new Map<string, { exalted: number | null; at: number }>()
const gemKey = (g: GemMatch): string => `${prices.state.snapshot?.league.id}|${g.match.candidate.en}|${g.level ?? ''}`

function gemLabel(g: GemMatch): Pick<ScreenLabel, 'name' | 'price' | 'exalted' | 'quantity' | 'pending'> {
  const base = { name: g.match.candidate.en + (g.level ? ` (nível ${g.level})` : ''), exalted: 0, quantity: 1 }
  if (g.kind === 'skill' && !g.level) return { ...base, price: 'depende do nível' }
  const known = gemPrices.get(gemKey(g))
  if (!known || Date.now() - known.at > GEM_TTL) return { ...base, price: 'aperte de novo', pending: true }
  if (known.exalted === null) return { ...base, price: 'sem anúncio' }
  return { ...base, price: gamePrice(known.exalted, currentRates()), exalted: known.exalted }
}

/** Uma busca no trade. Devolve o texto da etiqueta quando não deu para saber o preço. */
async function searchGem(g: GemMatch): Promise<string | null> {
  const league = prices.state.snapshot?.league.id ?? 'Standard'
  const key = gemKey(g)
  const r = await searchTrade(rewardGem(g.match.candidate.en, g.level), league)
  if (r.kind === 'wait') return `espere ${r.seconds}s`
  // Com anúncios só em moedas sem cotação, "sem anúncio" seria falso.
  if (r.kind !== 'listings' || (r.total > 0 && r.suggested === null)) return 'falha no trade'
  gemPrices.set(key, { exalted: r.suggested, at: Date.now() })
  return null
}

function markBestLabel(labels: ScreenLabel[]): void {
  for (const l of labels) l.best = false
  // Com gema ainda sem preço, a melhor opção pode ser justamente ela.
  if (labels.some((l) => l.pending) || labels.filter((l) => l.exalted > 0).length < 2) return
  const top = Math.max(...labels.map((l) => l.exalted))
  for (const l of labels) l.best = l.exalted === top
}

// ---- Abas especiais do baú (moedas, essências, Abismo, Expedição, Delirium, Ritual, aprimoramentos): quanto valem ----

const icons = new IconStore(
  join(app.getPath('userData'), 'prices'),
  (url, init) => net.fetch(url, init),
  () => APP_UA
)
prices.on('state', ({ snapshot }: { snapshot: PriceSnapshot | null }) => {
  if (snapshot) void icons.sync(snapshot).catch((err) => console.error('Falha ao baixar os ícones', err))
})

type Place = Pick<Capture, 'origin' | 'scale'>
type Shot = ReturnType<typeof toImg>

const toScreen = (at: Place, r: Rect): Rect => ({
  x: at.origin.x + r.x / at.scale,
  y: at.origin.y + r.y / at.scale,
  width: r.width / at.scale,
  height: r.height / at.scale
})

function stashPrices(snap: PriceSnapshot): StashPrices {
  return { index: currentIndex(), divineInExalted: snap.divineInExalted, icons: icons.matcher }
}

/** O total em Exalted, para a linha de baixo; some quando o total já está em Exalted. */
const alsoInEx = (v: number): string | undefined =>
  inUnit(v, currentRates()).unit === 'ex' ? undefined : `${Math.round(v).toLocaleString('pt-BR')} ex`

function stashView(at: Place, img: Shot, fit: TabFit, snap: PriceSnapshot): StashView {
  const report = valueStash(img, fit, stashPrices(snap))
  const { total: a, compact, sub }: TabLayout = TABS[fit.kind]
  const missing = missingText(report)
  return {
    stacks: report.stacks.map((s) => ({
      ...toScreen(at, s.rect),
      text: s.problem ? (s.problem === 'price' ? 'sem preço' : '?') : `${s.approx ? '~' : ''}${stackText(s.exalted!, currentRates())}`,
      ok: !s.problem
    })),
    summary: {
      title: `Total ${missing.length ? 'parcial ' : ''}da ${sub ? 'sub-aba' : 'aba'}`,
      compact,
      area: toScreen(at, { x: fit.x + a.x * fit.scale, y: fit.y + a.y * fit.scale, width: a.width * fit.scale, height: a.height * fit.scale }),
      total: totalText(report.exalted, currentRates()),
      exalted: alsoInEx(report.exalted),
      note: report.stacks.some((s) => s.approx && !s.problem) ? '~ o jogo só mostra os milhares' : undefined,
      missing
    }
  }
}

// ---- Inventário, Ritual e lucro por mapa ----

const maps = new MapStore(join(app.getPath('userData'), 'maps.json'), (log) => win?.webContents.send('maps:state', log))
const unitPrice = (name: string): number | undefined => findPrice(currentIndex(), name)?.exalted

function gridStacks(at: Place, grid: ItemGrid, report: GridReport): StashView['stacks'] {
  return report.items.map((i) => ({
    ...toScreen(at, i.rect),
    // Numa escolha, o que não deu para ler com certeza mostra pelo menos quanto vale.
    text: i.problem && i.least !== undefined && isRewardGrid(grid) ? atLeast(i.least, currentRates()) : i.problem === 'level' ? `Ctrl+${settings.get().priceKey}` : i.problem ? '?' : `${i.average ? '~' : ''}${stackText(i.exalted!, currentRates())}`,
    ok: !i.problem,
    best: i.best,
    fontSize: (grid.cell / at.scale) * 0.21
  }))
}

/** Faixa logo abaixo da grade, à direita (à esquerda fica o ouro do inventário). */
function below(at: Place, grid: ItemGrid): Rect {
  const c = grid.cell
  // Embaixo dos Espólios de Guerra o jogo escreve "Pegue 1 item": a faixa vai depois.
  const gap = grid.kind === 'window' && isRewardGrid(grid) ? 1.1 : 0.16
  return toScreen(at, { x: grid.x + 2.6 * c, y: grid.y + (grid.rows + gap) * c, width: 9.3 * c, height: 0.8 * c })
}

/** Ritual e Espólios de Guerra: o valor de cada recompensa, com a melhor em destaque. */
function rewardView(at: Place, img: Shot, grid: ItemGrid, snap: PriceSnapshot): StashView {
  const report = valueGrid(img, grid, stashPrices(snap))
  markBest(report)
  const stacks = gridStacks(at, grid, report)
  // Diz por que não há estrela: a melhor recompensa pode ser a não reconhecida.
  const warning = rewardNote(report, `Ctrl+${settings.get().priceKey}`)
  if (!warning) return { stacks }
  return { stacks, summary: { ...warning, compact: true, area: below(at, grid), missing: [] } }
}

function inventoryView(at: Place, grid: ItemGrid, report: GridReport, title: string, mapLine?: string): StashView {
  const unread = report.items.filter((i) => i.problem === 'count').length
  const unsure = report.items.filter((i) => i.problem === 'item').length
  const uncut = report.items.filter((i) => i.problem === 'level').length
  const others = [
    report.items.some((i) => i.average) ? `~ é preço médio: confira com Ctrl+${settings.get().priceKey}` : '',
    report.unknownCells ? 'raros e itens sem preço de tabela não entram' : ''
  ]
  return {
    stacks: gridStacks(at, grid, report),
    summary: {
      title,
      compact: true,
      area: below(at, grid),
      total: totalText(report.exalted, currentRates()),
      exalted: alsoInEx(report.exalted),
      note: [mapLine, ...others].filter(Boolean).join(' · ') || undefined,
      missing: [
        ...(unread ? [unread === 1 ? '1 quantidade não lida' : `${unread} quantidades não lidas`] : []),
        ...(uncut ? [`${uncut === 1 ? '1 gema bruta' : `${uncut} gemas brutas`} (veja com Ctrl+${settings.get().priceKey})`] : []),
        ...(unsure ? [unsure === 1 ? '1 item parecido demais com outro' : `${unsure} itens parecidos demais com outros`] : [])
      ]
    }
  }
}

/** Inventário lido com Ctrl+Shift+D: mostra o total e o lucro desde o começo do mapa. */
function readInventoryView(at: Place, img: Shot, grid: ItemGrid, snap: PriceSnapshot): StashView {
  const report = valueGrid(img, grid, stashPrices(snap))
  const during = readDuringMap(maps.value, readInventory(report, new Date().toISOString()), unitPrice, snap.divineInExalted)
  let line: string | undefined
  if (during) {
    void maps.set(during.log).catch((err) => console.error('Falha ao salvar os mapas', err))
    const map = during.log.maps[0]
    const cost = costOf(during.log, map, currentRates())
    const net = during.exalted - cost
    line = `Mapa ${map.number}: ${net < 0 ? '−' : '+'}${stackText(Math.abs(net), currentRates())}${cost ? ', já sem o custo' : ''}${during.partial ? ' (parcial)' : ''}`
  }
  return inventoryView(at, grid, report, 'Inventário', line)
}

/** Tudo que está aberto no print, cada grade com a sua leitura. */
function gridView(at: Place, img: Shot, grid: ItemGrid, snap: PriceSnapshot): StashView {
  if (isRewardGrid(grid)) return rewardView(at, img, grid, snap)
  if (grid.kind === 'inventory') return readInventoryView(at, img, grid, snap)
  return inventoryView(at, grid, valueGrid(img, grid, stashPrices(snap)), 'Aba do baú')
}

/** O lote do mapa que acabou de ser encerrado e a média dele até aqui. */
function batchLine(log: MapLog, map: MapRecord): string {
  const batch = batchOf(log, map)
  if (!batch) return ''
  const sum = summarize(log, mapsOf(log, batch), currentRates())
  return `${batch.name}: média de ${signedPrice(sum.exalted / sum.maps, currentRates())} em ${sum.maps} ${sum.maps === 1 ? 'mapa' : 'mapas'}`
}

/** Ctrl+Shift+M: começa um mapa com o inventário deste print ou, se já há um em andamento, encerra ele. */
async function onMapKey(): Promise<void> {
  const capture = await cleanCapture()
  const snap = prices.state.snapshot
  const fail = (status: string): Promise<void> => screenOverlay.show({ labels: [], status }, 6)
  if (!capture) return fail(NO_CAPTURE)
  if (!snap || !icons.matcher) return fail('Ainda sem preços ou ícones: espere um pouco e tente de novo.')
  const img = toImg(capture.full)
  const grid = findItemGrids(img, cellFor(img.height)).find((g) => g.kind === 'inventory')
  const at = new Date().toISOString()
  const current = openMap(maps.value, at)
  if (!grid) return fail(`Abra o inventário, com o mouse fora dos itens, para ${current ? `encerrar o mapa ${current.number}` : 'começar o mapa'}.`)
  const report = valueGrid(img, grid, stashPrices(snap))
  const read = readInventory(report, at)
  const ended = endMap(maps.value, read, unitPrice, snap.divineInExalted)
  if (ended) {
    await maps.set(ended.log)
    const view = inventoryView(capture, grid, report, `Mapa ${ended.map.number} encerrado: lucro`)
    const profit = netOf(ended.log, ended.map, currentRates()) ?? 0
    view.summary = {
      ...view.summary!,
      total: signedPrice(profit, currentRates()),
      exalted: undefined,
      note: [
        ended.map.partial ? 'lucro parcial' : '',
        batchLine(ended.log, ended.map),
        `Ctrl+Shift+${settings.get().mapKey} de novo começa o próximo mapa`
      ].filter(Boolean).join(' · ')
    }
    await screenOverlay.show({ labels: [], views: [view] }, 10)
    return
  }
  const log = startMap(maps.value, read)
  await maps.set(log)
  const batch = batchOf(log, log.maps[0])
  await screenOverlay.show({ labels: [], views: [inventoryView(capture, grid, report, `Mapa ${log.maps[0].number} começou com`, batch && `Lote ${batch.name}`)] }, 6)
}

async function onScreenKey(): Promise<void> {
  const seconds = Math.max(12, settings.get().popupSeconds * 2)
  const before = dismissals
  const capture = await cleanCapture()
  if (dismissals !== before) return
  if (!capture) {
    await screenOverlay.show({ labels: [], status: NO_CAPTURE }, 6)
    return
  }
  // Abas especiais, inventário, baú e janelas de recompensa têm leitura própria; as outras telas seguem para o OCR.
  const img = toImg(capture.full)
  const snap = prices.state.snapshot
  const fit = findStashTabs(img, img.height / 1080).find((f) => tabHasItems(img, f, icons.matcher)) ?? null
  const grids = findItemGrids(img, cellFor(img.height))
  if (!snap && (fit || grids.length)) {
    await screenOverlay.show({ labels: [], status: 'Ainda sem preços: abra o app e atualize.' }, 6)
    return
  }
  // Uma aba do baú cheia leva alguns segundos: avisa antes de começar.
  if (grids.some((g) => g.kind === 'window')) {
    await screenOverlay.show({ labels: [], status: 'Lendo os preços…' }, seconds)
    // Tempo para o aviso ser desenhado: a leitura ocupa o processo principal.
    await new Promise((r) => setTimeout(r, 60))
    if (dismissals !== before) return
  }
  const views: StashView[] = []
  if (snap) {
    if (fit) views.push(stashView(capture, img, fit, snap))
    for (const g of grids) views.push(gridView(capture, img, g, snap))
  }
  if (views.length) await screenOverlay.show({ labels: [], views }, seconds)
  // Só o inventário aberto e o mouse longe dele: pode haver uma tela de escolha do lado.
  const bag = grids.find((g) => g.kind === 'inventory')
  const mouseX = (capture.cursor.x - capture.origin.x) * capture.scale
  if (fit || grids.some((g) => g.kind !== 'inventory') || (bag && mouseX > bag.x - bag.cell)) return
  if (!views.length) await screenOverlay.show({ labels: [], region: capture.region, status: 'Lendo a tela…' }, seconds)
  await trade.ensureData('pt').catch(() => undefined)
  // Nas combinações da Expedição cada nome é lido sozinho, na tela inteira; nas outras telas, tudo em volta do mouse.
  const names = choiceNames(img, img.height / 1080)
  const lines = names.length ? await ocr.readNames(names) : await ocr.read(prepareForOcr(capture.crop))
  if (dismissals !== before) return
  const from = names.length ? capture.origin : capture.region
  const idx = currentIndex()
  const labels: ScreenLabel[] = []
  // Logo depois do nome lido (não do fim da linha do OCR, que pode pegar a tela ao lado).
  const place = ({ x1, y0, y1 }: Box): Pick<ScreenLabel, 'x' | 'y' | 'height'> => ({
    x: from.x + x1 / capture.scale + 8,
    y: from.y + y0 / capture.scale,
    height: (y1 - y0) / capture.scale
  })
  const gems = lines
    .map((l) => matchGemLine(l, currentGemMatcher()))
    .filter((g): g is GemMatch => g !== null)
    .map((gem) => ({ gem, label: { ...place(gem.match.bbox), ...gemLabel(gem) } as ScreenLabel }))
  labels.push(...gems.map((g) => g.label))
  for (const m of currentMatcher().matchLines(lines.filter((l) => !isGemLine(l)))) {
    const entry = findPrice(idx, m.candidate.en)
    labels.push({
      ...place(m.bbox),
      name: m.candidate.en,
      // Preço da unidade em destaque: o OCR às vezes lê "1" como "7" na quantidade.
      price: entry ? gamePrice(entry.exalted, currentRates()) : 'sem preço',
      total: entry && m.quantity > 1 ? `×${m.quantity} = ${gamePrice(entry.exalted * m.quantity, currentRates())}` : undefined,
      exalted: entry ? entry.exalted * m.quantity : 0,
      quantity: m.quantity
    })
  }
  // As gemas ainda sem preço mais perto do mouse. As que passarem do limite ficam para o próximo aperto.
  const mouse = (l: ScreenLabel): number => Math.abs(l.y + l.height / 2 - capture.cursor.y)
  const next = gems.filter((g) => g.label.pending).sort((a, b) => mouse(a.label) - mouse(b.label)).slice(0, GEMS_PER_PRESS)
  for (const g of next) g.label.price = 'buscando…'
  markBestLabel(labels)
  // Sem o texto do item, que só o Ctrl+letra copia, não dá para avaliar as opções do Poço.
  if (!labels.length && findWellOptions(lines, img.height / 1080)) {
    const status = `No Poço das Almas, ponha o mouse sobre o item e aperte Ctrl+${settings.get().priceKey}.`
    return screenOverlay.show({ labels, views, status }, seconds)
  }
  if (!labels.length && views.length) return
  await screenOverlay.show(
    labels.length
      ? { labels, views }
      : { labels, region: capture.region, status: 'Nenhum item com preço reconhecido perto do mouse.' },
    labels.length ? seconds : 5
  )
  for (const g of next) {
    const failure = await searchGem(g.gem)
    if (failure) g.label.price = failure
    else Object.assign(g.label, { pending: false }, gemLabel(g.gem))
    markBestLabel(labels)
    // Se o jogador já escondeu as etiquetas com Esc, para de buscar; o que já veio fica guardado.
    if (!screenOverlay.visible) return
    await screenOverlay.show({ labels, views }, seconds)
  }
}

/** Tira da tela tudo que saiu de um atalho de preço e larga a leitura em andamento, para ela não reaparecer depois. */
function dismiss(): void {
  stopReading()
  pressId++
  dismissals++
  popup.hide()
  screenOverlay.hide()
  adjustWindow.hide()
  ringOverlay.endAdjust()
}

const hotkey = new PriceHotkey(
  () => settings.get().priceKey,
  (text) => void onItemText(text),
  dismiss,
  onScreenKey,
  () => settings.get().mapKey,
  onMapKey,
  (text) => void onAdjustText(text)
)

/** Atalhos do item sob o mouse: procurar iguais no baú ou abrir a página dele no navegador. */
async function onQuickItem(text: string, action: ItemAction): Promise<void> {
  const item = parseItemText(text)
  if (!item) return
  // Sem os dados do trade ainda dá para usar o nome como o jogo mostra.
  await trade.ensureData(item.lang).catch(() => undefined)
  const baseType = item.rarity === 'Magic' ? trade.describe(item).baseType : undefined
  if (action === 'same') {
    const search = sameItemSearch(item, baseType)
    if (search) return searchStash(search)
  } else {
    const url = itemPage(action, item, (n) => trade.translate(n), baseType)
    if (url) return shell.openExternal(url)
  }
  await screenOverlay.show({ labels: [], status: 'Não reconheci o nome deste item.' }, 5)
}

const quickKeys = new QuickKeys(() => quickActions(settings.get().quick), onQuickItem, onRingKey, () => settings.get().hideKey, (key) => {
  // Digitando na janela do Ctrl+Alt+letra, uma letra solta é texto, não atalho.
  if (adjustWindow.focused && !normalizeHotkey(key)) return
  dismiss()
})

/**
 * Autoteste do OCR no app instalado (usado pelo CI no Windows):
 * "Vaalet.exe --ocr-selftest <imagem.png> <saida.json>".
 */
async function ocrSelfTest(input: string, output: string): Promise<void> {
  const started = Date.now()
  try {
    const shot = nativeImage.createFromBuffer(await readFile(input))
    // O print do teste é só o painel, já no tamanho da tela de 1080 linhas.
    const names = choiceNames(toImg(shot), 1)
    const lines = names.length ? await ocr.readNames(names) : await ocr.read(prepareForOcr(shot))
    await writeFile(output, JSON.stringify({ ok: true, ms: Date.now() - started, lines }, null, 2))
  } catch (err) {
    await writeFile(output, JSON.stringify({ ok: false, error: String(err instanceof Error ? err.stack : err) }, null, 2))
  }
  await ocr.stop().catch(() => undefined)
  app.exit(0)
}

/**
 * Autoteste dos atalhos no Windows (usado pelo CI): "--quick-selftest <saida.json>".
 * Uma janela faz o papel do jogo e anota o que recebe; com outro título, nada pode chegar nela.
 */
async function quickSelfTest(output: string): Promise<void> {
  const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
  const item = 'Item Class: Stackable Currency\nRarity: Currency\nDivine Orb\n--------\nStack Size: 1/20'
  const page = `<textarea autofocus></textarea><script>
    window.got = []
    document.addEventListener('keydown', (e) => { if (!['Control', 'Alt', 'Shift'].includes(e.key)) got.push([e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.key.toUpperCase()].filter(Boolean).join('+')) })
    document.addEventListener('paste', (e) => got.push(e.clipboardData.getData('text')))
    document.addEventListener('copy', (e) => { e.clipboardData.setData('text', ${JSON.stringify(item)}); e.preventDefault() })
  </script>`
  try {
    const actions = quickActions({ ...DEFAULT_QUICK, searches: [{ name: '', text: 'corrompido', hotkey: 'Ctrl+Alt+H' }] })
    const keys = new QuickKeys(() => actions, onQuickItem, onRingKey, () => 'Q', dismiss)
    // Baixados antes: o atalho "same" espera estes dados, e com a rede lenta a leitura abaixo chegava no meio da colagem.
    await trade.ensureData('en').catch(() => undefined)
    keys.listen()
    uIOhook.start()
    const game = new BrowserWindow({ width: 500, height: 300, alwaysOnTop: true })
    game.removeMenu()
    game.on('page-title-updated', (e) => e.preventDefault())
    await game.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`)
    game.focus()
    const press = async (title: string, key: number, mods: number[] = []): Promise<string[]> => {
      game.setTitle(title)
      await game.webContents.executeJavaScript('document.querySelector("textarea").focus(); got.length = 0')
      await clipboard.writeText('guardado')
      await wait(300)
      uIOhook.keyTap(key, mods)
      await wait(1500)
      return [...((await game.webContents.executeJavaScript('got')) as string[]), `área de transferência: ${await clipboard.readText()}`]
    }
    const ctrlAlt = [UiohookKey.Ctrl, UiohookKey.Alt]
    // O anel liga primeiro: com ele na tela, o jogo tem que continuar recebendo os atalhos seguintes.
    const ringOn = [...(await press('Path of Exile 2', UiohookKey.F6)), `anel: ${ringOverlay.visible}`]
    await screenOverlay.show({ labels: [], status: 'Teste' }, 60)
    const shown = screenOverlay.visible
    // Uma tecla solta esconde os preços, chega ao jogo e deixa o anel.
    const hide = [`preços: ${shown}`, ...(await press('Path of Exile 2', UiohookKey.Q)), `preços: ${screenOverlay.visible}`, `anel: ${ringOverlay.visible}`]
    // O aviso de versão nova não pode tirar o jogo da frente nem minimizar a janela dele.
    game.setTitle('Path of Exile 2')
    await wait(300)
    const before = gameInFront()
    showNotice('0.0.0')
    const during: boolean[] = []
    for (let i = 0; i < 12; i++) {
      await wait(500)
      during.push(gameInFront() && game.isFocused() && !game.isMinimized())
    }
    updateNotice?.close()
    const notified = { supported: Notification.isSupported(), before, kept: during.every(Boolean) }
    const out = {
      notified,
      ringOn,
      hide,
      chat: await press('Path of Exile 2', UiohookKey.F5),
      search: await press('Path of Exile 2', UiohookKey.H, ctrlAlt),
      same: await press('Path of Exile 2', UiohookKey.F, ctrlAlt),
      outside: await press('Outro programa', UiohookKey.F5),
      ringOutside: `anel: ${ringOverlay.visible}`,
      ringAgain: [...(await press('Path of Exile 2', UiohookKey.F5)).slice(0, 1), `anel: ${ringOverlay.visible}`],
      ringOff: [...(await press('Path of Exile 2', UiohookKey.F6)), `anel: ${ringOverlay.visible}`]
    }
    await writeFile(output, JSON.stringify({ ok: true, ...out }, null, 1))
  } catch (err) {
    await writeFile(output, JSON.stringify({ ok: false, error: String(err instanceof Error ? err.stack : err) }, null, 2))
  }
  uIOhook.stop()
  app.exit(0)
}

/**
 * Autoteste das abas especiais do baú com preços e ícones reais (teste manual do CI):
 * "electron . --stash-selftest <recorte de tela 1080p.png> <saida.json> [desenho.png]".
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
    const fits = findStashTabs(img, 1)
    if (!fits.length) throw new Error('nenhuma aba conhecida encontrada')
    const fit = fits.find((f) => tabHasItems(img, f, icons.matcher))
    if (!fit) throw new Error(`os ícones não são os da aba ${fits.map((f) => f.kind).join(', ')}`)
    const report = valueStash(img, fit, { index: currentIndex(), divineInExalted: snap.divineInExalted, icons: icons.matcher })
    const ms = Date.now() - started
    // Confere também os espaços fixos: o ícone de lá tem que ser o do item esperado.
    const slots = report.stacks.map((s) => ({
      item: s.item,
      count: s.count,
      value: s.problem ?? stackText(s.exalted!, currentRates()),
      icons: icons.matcher?.rank(img, s.rect).slice(0, 3).map((h) => `${h.ref.name} ${h.score.toFixed(3)}`)
    }))
    if (shot) {
      const origin = screen.getPrimaryDisplay().bounds
      await screenOverlay.show({ labels: [], views: [stashView({ origin, scale: 1 }, img, fit, snap)] }, 60)
      await new Promise((r) => setTimeout(r, 800))
      await writeFile(shot, (await screenOverlay.snapshot()).toPNG())
    }
    const out = { ok: true, ms, syncMs, icons: icons.matcher?.size, fit, total: totalText(report.exalted, currentRates()), missing: missingText(report), slots }
    await writeFile(output, JSON.stringify(out, null, 1))
  } catch (err) {
    await writeFile(output, JSON.stringify({ ok: false, error: String(err instanceof Error ? err.stack : err) }, null, 2))
  }
  app.exit(0)
}

/**
 * Autoteste do inventário e do Ritual com preços e ícones reais (teste manual do CI):
 * "electron . --grid-selftest <recorte de tela 1080p.png> <saida.json>".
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
    const foundMs = Date.now() - started
    const at: Place = { origin: { x: 0, y: 0 }, scale: 1 }
    const views = grids.map((g) => gridView(at, img, g, snap))
    const ms = Date.now() - started
    const items = grids.flatMap((g) =>
      valueGrid(img, g, stashPrices(snap)).items.map((i) => `${g.kind}: ${i.count ?? '?'}x ${i.name} = ${i.problem ?? stackText(i.exalted!, currentRates())}`)
    )
    // O que cada espaço parece, no tamanho de item que melhor encaixa, para entender o que não foi reconhecido.
    const cells = grids.flatMap((g) =>
      Array.from({ length: g.rows * g.cols }, (_, n) => [n % g.cols, Math.floor(n / g.cols)] as const)
        .filter(([c, r]) => cellLook(img, itemRect(g, c, r)).filled)
        .map(([c, r]) => {
          const [hits, size] = SHAPES.filter(([w, h]) => c + w <= g.cols && r + h <= g.rows)
            .map(([w, h]) => [rankAt(img, g, c, r, w, h, icons.matcher!).slice(0, 3), `${w}x${h}`] as const)
            .reduce((a, b) => ((b[0][0]?.score ?? 0) > (a[0][0]?.score ?? 0) ? b : a))
          return `${g.kind} ${c},${r} ${size}: ${hits.map((h) => `${h.ref.name} (${h.ref.category}) ${h.score.toFixed(3)}`).join(' | ')}`
        })
    )
    // Gemas brutas: nota sem o numeral, da melhor e do primeiro item de outro tipo.
    const gems = grids.flatMap((g) =>
      Array.from({ length: g.rows * g.cols }, (_, n) => [n % g.cols, Math.floor(n / g.cols)] as const)
        .filter(([c, r]) => cellLook(img, itemRect(g, c, r)).filled)
        .map(([c, r]) => ({ c, r, hits: rankUncut(img, g, c, r, icons.matcher!) }))
        .filter(({ hits }) => hits.length)
        .map(({ c, r, hits }) => `${g.kind} ${c},${r}: ${[hits[0], hits.find((h) => h.ref.category !== hits[0].ref.category)].map((h) => (h ? `${h.ref.name} ${h.score.toFixed(3)}` : '-')).join(' | ')}`)
    )
    await writeFile(output, JSON.stringify({ ok: grids.length > 0, foundMs, ms, icons: icons.matcher?.size, items, gems, cells, views: JSON.stringify(views) }, null, 1))
  } catch (err) {
    await writeFile(output, JSON.stringify({ ok: false, error: String(err instanceof Error ? err.stack : err) }, null, 2))
  }
  app.exit(0)
}

function createWindow(show: boolean): void {
  win = new BrowserWindow({
    show,
    width: 1080,
    height: 720,
    minWidth: 720,
    minHeight: 480,
    title: 'Vaalet',
    backgroundColor: '#18191d',
    icon: resource('window.png'),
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
    if (webLink(url)) void shell.openExternal(url)
    return { action: 'deny' }
  })
  if (process.env['ELECTRON_RENDERER_URL']) void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
}

function showWindow(): void {
  if (!win) createWindow(true)
  win!.show()
  win!.focus()
}

/** Durante o jogo, nada aparece: o aviso do Windows espera o jogador sair dele. Um clique leva até as novidades. */
function lookForNotice(): void {
  if (updater.state.state !== 'ready') return
  const { version } = updater.state
  const now = notice.look(version, {
    playing: gameInFront() || adjustWindow.focused,
    inApp: win?.isFocused() ?? false,
    snoozed: isSnoozed(settings.get().updateSnooze, version, Date.now())
  })
  if (now) showNotice(version)
}

function showNotice(version: string): void {
  if (!Notification.isSupported()) return
  updateNotice = new Notification({ title: `Vaalet ${version} está pronto`, body: 'Clique para ver o que mudou.', silent: true })
  updateNotice.on('click', showWindow)
  updateNotice.show()
}

function openTab(tab: TabId): void {
  showWindow()
  win?.webContents.send('window:tab', tab)
}

function createTray(): void {
  tray = new Tray(nativeImage.createFromPath(resource('tray.png')))
  tray.setToolTip('Vaalet')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir tabela de preços', click: () => openTab('prices') },
      { label: 'Ver comandos e atalhos', click: () => openTab('commands') },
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
  ipcMain.handle('names:get', () => trade.portugueseNames)
  ipcMain.handle('maps:get', () => maps.value)
  ipcMain.handle('maps:change', async (_e, action: MapAction) => {
    await maps.set(changeMaps(maps.value, action, currencyValue(prices.state.snapshot)))
    return maps.value
  })
  ipcMain.handle('character:get', () => character.state)
  ipcMain.handle('character:change', (_e, action: CharacterAction) => onCharacterAction(action))
  ipcMain.handle('settings:get', () => settings.get())
  ipcMain.handle('settings:set', async (_e, patch: Partial<Settings>) => {
    const before = settings.get()
    const next = await settings.set(patch)
    if (next.refreshMinutes !== before.refreshMinutes) prices.schedule(next.refreshMinutes)
    if (next.openAtLogin !== before.openAtLogin) setOpenAtLogin(next.openAtLogin)
    ringOverlay.refresh()
    if (next.league !== before.league) void prices.refresh()
    return next
  })
  ipcMain.handle('ring:end', async (_e, ring: unknown) => {
    if (ring) win?.webContents.send('settings:state', await settings.set({ ring: sanitizeRing(ring) }))
    ringOverlay.endAdjust(ring ? true : undefined)
  })
  ipcMain.handle('adjust:start', (_e, id: number) => onAdjustStart(id))
  ipcMain.handle('adjust:search', (_e, search: AdjustSearch) => onAdjustSearch(search))
  ipcMain.handle('adjust:upgrade', (_e, search: UpgradeSearch) => onUpgradeSearch(search))
  ipcMain.handle('adjust:site', (_e, mode: unknown) => adjustWindow.openSite((mode === 'upgrade' ? adjusting?.upgradeUrl : adjusting?.url) ?? null))
  ipcMain.handle('adjust:close', () => adjustWindow.hide())
  ipcMain.handle('app:version', () => app.getVersion())
  ipcMain.handle('update:get', () => updater.state)
  ipcMain.handle('update:check', () => updater.check())
  ipcMain.handle('update:install', () => {
    quitting = true
    updater.install()
  })
  prices.on('state', (state: PriceState) => {
    win?.webContents.send('prices:state', state)
    if (state.status.state === 'idle') void loadNames()
    void maps.set(fillCosts(maps.value, currencyValue(state.snapshot))).catch((err) => console.error('Falha ao salvar os mapas', err))
  })
  updater.on('state', (state: UpdateState) => {
    win?.webContents.send('update:state', state)
  })
}

/** Logo que o Windows liga, a rede pode demorar. Sem esperar, a primeira busca falharia e a próxima só viria em 30 minutos. */
async function networkReady(): Promise<void> {
  for (let i = 0; i < 60 && !net.isOnline(); i++) await new Promise((r) => setTimeout(r, 2000))
}

const selfTest = process.argv.indexOf('--ocr-selftest')
const gridTest = process.argv.indexOf('--grid-selftest')
const quickTest = process.argv.indexOf('--quick-selftest')
const stashTest = process.argv.indexOf('--stash-selftest')
if (quickTest >= 0) {
  void app.whenReady().then(() => quickSelfTest(process.argv[quickTest + 1]))
} else if (gridTest >= 0) {
  app.on('window-all-closed', () => undefined)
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
  const hidden = process.argv.includes(HIDDEN_ARG)
  app.on('second-instance', (_e, argv) => {
    if (!argv.includes(HIDDEN_ARG)) showWindow()
  })
  app.whenReady().then(async () => {
    // O appId fica com o nome antigo: é por ele que o instalador reconhece a versão já instalada.
    app.setAppUserModelId('io.github.matheus2-andrade.poe2-trade-overlay')
    const { openAtLogin } = await settings.load()
    const opens = syncOpenAtLogin(openAtLogin)
    if (opens !== openAtLogin) await settings.set({ openAtLogin: opens }).catch((err) => console.error('Falha ao salvar a opção de abrir na inicialização', err))
    await prices.loadFromDisk()
    await maps.load()
    await character.load()
    registerIpc()
    createTray()
    createWindow(!hidden)
    void (hidden ? networkReady() : Promise.resolve()).then(() => {
      prices.schedule(settings.get().refreshMinutes)
      // Dados do trade (tradução e mods) ficam prontos antes do primeiro atalho.
      void loadNames()
      void trade.ensureData('en').catch(() => undefined)
      // Procura atualização ao abrir e de tempos em tempos durante o uso.
      setTimeout(() => void updater.check(), 10_000)
      setInterval(() => void updater.check(), CHECK_EVERY_MS)
      setInterval(lookForNotice, LOOK_EVERY_MS)
    })
    try {
      quickKeys.listen()
      hotkey.start()
    } catch (err) {
      console.error('Falha ao iniciar o atalho global', err)
    }
    ocr.warmUp()
  })
  app.on('before-quit', () => {
    quitting = true
    prices.stop()
    hotkey.stop()
    ringOverlay.stop()
    void ocr.stop()
  })
  app.on('window-all-closed', () => {
    /* continua na bandeja */
  })
}
