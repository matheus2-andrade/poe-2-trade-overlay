import { clipboard } from 'electron'
import { uIOhook, UiohookKey } from 'uiohook-napi'

/**
 * Atalho global (Ctrl + letra). Cada aperto faz UMA cópia do item sob o mouse
 * (com Alt, para a janela ajustável; com Shift, UM print da região do mouse),
 * como as regras da GGG pedem: nada é lido sem uma tecla apertada pelo jogador.
 */
export class PriceHotkey {
  private busy = false
  private started = false
  /** Último sinal da tecla do mapa: segurá-la repete o aperto, e o segundo encerraria o mapa recém-começado. */
  private lastMapKey = -Infinity

  constructor(
    private readonly key: () => string,
    private readonly onItemText: (text: string) => void,
    private readonly onEscape: () => void,
    private readonly onScreen: () => Promise<void>,
    private readonly mapKey: () => string,
    private readonly onMap: () => Promise<void>,
    private readonly onAdjustText: (text: string) => void
  ) {}

  start(): void {
    if (this.started) return
    uIOhook.on('keydown', (e) => {
      if (e.keycode === UiohookKey.Escape) {
        this.onEscape()
        return
      }
      if (!e.ctrlKey) return
      if (e.altKey) {
        if (!e.shiftKey && e.keycode === UiohookKey[this.key() as keyof typeof UiohookKey]) void this.trigger(this.onAdjustText)
        return
      }
      if (e.shiftKey && e.keycode === UiohookKey[this.mapKey() as keyof typeof UiohookKey]) {
        const repeated = e.time - this.lastMapKey < 1000
        this.lastMapKey = e.time
        if (!repeated) void this.triggerScreen(this.onMap)
        return
      }
      if (e.keycode !== UiohookKey[this.key() as keyof typeof UiohookKey]) return
      if (e.shiftKey) void this.triggerScreen(this.onScreen)
      else void this.trigger(this.onItemText)
    })
    uIOhook.start()
    this.started = true
  }

  stop(): void {
    if (this.started) uIOhook.stop()
    this.started = false
  }

  /** Ctrl+Shift+letra: um print por aperto. */
  private async triggerScreen(read: () => Promise<void>): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      await read()
    } catch (err) {
      console.error('Falha ao ler a tela', err)
    } finally {
      this.busy = false
    }
  }

  private async trigger(done: (text: string) => void): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const text = await copyItemUnderCursor()
      if (text) done(text)
    } finally {
      this.busy = false
    }
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Envia Ctrl+C ao jogo, espera o texto do item e devolve a área de transferência como estava. */
export async function copyItemUnderCursor(): Promise<string | null> {
  const previous = await clipboard.readText()
  await clipboard.writeText('')
  uIOhook.keyTap(UiohookKey.C, [UiohookKey.Ctrl])
  let text = ''
  for (let i = 0; i < 20; i++) {
    await sleep(25)
    text = await clipboard.readText()
    if (text) break
  }
  // Devolve o que o jogador tinha copiado antes.
  await sleep(50)
  await clipboard.writeText(previous)
  return /^(Rarity|Raridade):/m.test(text) ? text : null
}
