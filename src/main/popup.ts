import { BrowserWindow, screen } from 'electron'
import { join } from 'node:path'
import type { CraftPopup } from '../shared/craft'
import type { PopupData } from '../shared/types'

/** `craft` vem na avaliação de crafting; sem ele, é a etiqueta de preço. */
export type PopupContent = PopupData | { craft: CraftPopup }

const WIDTH = 340
const HEIGHT = 440

/** Janela pequena e transparente ao lado do mouse, que não rouba o foco do jogo. */
export class PricePopup {
  private win: BrowserWindow | null = null
  private ready: Promise<void> | null = null
  private hideTimer: NodeJS.Timeout | null = null
  private watchTimer: NodeJS.Timeout | null = null
  /** A janela está acima do mouse: a etiqueta encosta embaixo dela, perto do item. */
  private above = true

  private create(): Promise<void> {
    this.win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      focusable: false,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      hasShadow: false,
      webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true }
    })
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.setIgnoreMouseEvents(true)
    this.win.on('closed', () => {
      this.win = null
      this.ready = null
    })
    const url = process.env['ELECTRON_RENDERER_URL']
    const load = url
      ? this.win.loadURL(`${url}#popup`)
      : this.win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'popup' })
    return load.then(() => undefined)
  }

  /** `stay`: não some quando o mouse se afasta (contas que demoram). */
  async show(data: PopupContent, seconds: number, stay = false): Promise<void> {
    if (!this.win) this.ready = this.create()
    await this.ready
    const win = this.win!
    const cursor = screen.getCursorScreenPoint()
    const area = screen.getDisplayNearestPoint(cursor).workArea
    // À direita e acima do mouse, sem sair da tela.
    let x = cursor.x + 24
    let y = cursor.y - HEIGHT - 12
    if (x + WIDTH > area.x + area.width) x = cursor.x - WIDTH - 24
    this.above = y >= area.y
    if (!this.above) y = Math.min(cursor.y + 24, area.y + area.height - HEIGHT)
    win.setBounds({ x: Math.round(x), y: Math.round(y), width: WIDTH, height: HEIGHT })
    win.webContents.send('popup:show', { ...data, above: this.above })
    win.showInactive()

    this.clearTimers()
    this.hideTimer = setTimeout(() => this.hide(), seconds * 1000)
    if (stay) return
    // Some quando o mouse se afasta bastante (o jogador foi para outro item).
    this.watchTimer = setInterval(() => {
      const p = screen.getCursorScreenPoint()
      if (Math.hypot(p.x - cursor.x, p.y - cursor.y) > 250) this.hide()
    }, 150)
  }

  /** Atualiza o conteúdo sem mexer na posição (ex.: quando a busca no trade termina). */
  update(data: PopupContent): void {
    if (this.visible) this.win!.webContents.send('popup:show', { ...data, above: this.above })
  }

  get visible(): boolean {
    return !!this.win?.isVisible()
  }

  /** Recomeça a contagem para sumir. */
  keep(seconds: number): void {
    if (this.hideTimer) clearTimeout(this.hideTimer)
    this.hideTimer = setTimeout(() => this.hide(), seconds * 1000)
  }

  hide(): void {
    this.clearTimers()
    this.win?.hide()
  }

  private clearTimers(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer)
    if (this.watchTimer) clearInterval(this.watchTimer)
    this.hideTimer = this.watchTimer = null
  }
}
