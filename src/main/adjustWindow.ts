import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'node:path'
import type { AdjustData } from '../shared/adjust'

const WIDTH = 470
const HEIGHT = 720

/** Janela de preço em que dá para clicar. Fecha com Esc, no X ou ao voltar a clicar no jogo. */
export class AdjustWindow {
  private win: BrowserWindow | null = null
  private ready: Promise<void> | null = null

  private create(): Promise<void> {
    this.win = new BrowserWindow({
      width: WIDTH,
      height: HEIGHT,
      frame: false,
      resizable: false,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      backgroundColor: '#18191d',
      webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true }
    })
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.on('blur', () => this.hide())
    this.win.on('closed', () => {
      this.win = null
      this.ready = null
    })
    const url = process.env['ELECTRON_RENDERER_URL']
    const load = url
      ? this.win.loadURL(`${url}#adjust`)
      : this.win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'adjust' })
    return load.then(() => undefined)
  }

  /** `focus`: aberta por um clique na janela do app, e não por um atalho no jogo. */
  async show(data: AdjustData, focus = false): Promise<void> {
    if (!this.win) this.ready = this.create()
    // A posição é a do mouse no aperto, mesmo que a janela demore a abrir.
    const cursor = screen.getCursorScreenPoint()
    const area = screen.getDisplayNearestPoint(cursor).workArea
    await this.ready
    const win = this.win
    if (!win) return
    const height = Math.min(HEIGHT, area.height)
    // Ao lado do item, sem cobri-lo e sem sair da tela.
    let x = cursor.x + 40
    if (x + WIDTH > area.x + area.width) x = Math.max(area.x, cursor.x - WIDTH - 40)
    const y = Math.min(Math.max(area.y, cursor.y - height / 2), area.y + area.height - height)
    win.setBounds({ x: Math.round(x), y: Math.round(y), width: WIDTH, height })
    win.webContents.send('adjust:show', data)
    // Sem tomar o foco: com Ctrl e Alt ainda apertados, o jogo não veria as teclas serem soltas.
    if (focus) win.show()
    else win.showInactive()
  }

  /** O jogador clicou nela, e as teclas vão para os campos. */
  get focused(): boolean {
    return this.win?.isFocused() ?? false
  }

  hide(): void {
    if (this.win?.isVisible()) this.win.hide()
  }

  openSite(url: string | null): void {
    if (url) void shell.openExternal(url)
  }
}
