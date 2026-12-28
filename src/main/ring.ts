import { BrowserWindow, type Rectangle } from 'electron'
import { join } from 'node:path'
import type { RingSettings, RingView } from '../shared/ring'

/** De quanto em quanto tempo confere se o jogo continua na frente. */
const WATCH_MS = 400

/** Janela transparente que deixa o anel sobre o jogo até o jogador desligar. */
export class RingOverlay {
  private win: BrowserWindow | null = null
  private ready: Promise<void> | null = null
  private on = false
  private shot: string | undefined
  private paused = false
  private watch: NodeJS.Timeout | null = null

  constructor(
    private readonly ring: () => RingSettings,
    private readonly adjustKey: () => string,
    private readonly gameInFront: () => boolean
  ) {}

  private create(): Promise<void> {
    this.win = new BrowserWindow({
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
      ? this.win.loadURL(`${url}#ring`)
      : this.win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'ring' })
    return load.then(() => undefined)
  }

  get visible(): boolean {
    return this.win?.isVisible() ?? false
  }

  get adjusting(): boolean {
    return this.shot !== undefined
  }

  /** Liga ou desliga, na tela indicada. */
  async toggle(bounds: Rectangle): Promise<void> {
    if (this.adjusting) return
    this.on = !this.on
    if (this.on) await this.place(bounds)
    this.sync()
  }

  /** Abre o ajuste sobre um print congelado; só aqui a janela recebe o mouse. */
  async adjust(bounds: Rectangle, shot: string): Promise<void> {
    this.shot = shot
    await this.place(bounds)
    this.win?.setIgnoreMouseEvents(false)
    this.sync()
  }

  /** Fecha o ajuste. Depois de salvar, o anel fica ligado para o jogador conferir. */
  endAdjust(keepOn = this.on): void {
    if (!this.adjusting) return
    this.shot = undefined
    this.on = keepOn
    this.win?.setIgnoreMouseEvents(true)
    this.refresh()
    this.sync()
  }

  /** Redesenha com as configurações de agora. */
  refresh(): void {
    const view: RingView = { ring: this.ring(), adjustKey: this.adjustKey(), shot: this.shot }
    this.win?.webContents.send('ring:show', view)
  }

  /** Tira o anel da tela enquanto um print é feito, para ele não atrapalhar a leitura. */
  async hiddenWhile<T>(task: () => Promise<T>): Promise<T> {
    this.paused = true
    this.sync()
    try {
      return await task()
    } finally {
      this.paused = false
      this.sync()
    }
  }

  stop(): void {
    if (this.watch) clearInterval(this.watch)
    this.watch = null
  }

  private async place(bounds: Rectangle): Promise<void> {
    if (!this.win) this.ready = this.create()
    await this.ready
    this.win?.setBounds(bounds)
    this.refresh()
  }

  private sync(): void {
    const show = !this.paused && (this.adjusting || (this.on && this.gameInFront()))
    if (show && !this.visible) this.win?.showInactive()
    else if (!show && this.visible) this.win?.hide()
    if (this.on && !this.watch) this.watch = setInterval(() => this.sync(), WATCH_MS)
    else if (!this.on) this.stop()
  }
}
