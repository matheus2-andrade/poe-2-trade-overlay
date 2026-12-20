import { clipboard } from 'electron'
import { uIOhook, UiohookKey } from 'uiohook-napi'

/**
 * Atalho global (Ctrl + letra). Cada aperto faz UMA cópia do item sob o mouse,
 * como as regras da GGG pedem: nada é lido sem uma tecla apertada pelo jogador.
 */
export class PriceHotkey {
  private busy = false
  private started = false

  constructor(
    private readonly key: () => string,
    private readonly onItemText: (text: string) => void,
    private readonly onEscape: () => void
  ) {}

  start(): void {
    if (this.started) return
    uIOhook.on('keydown', (e) => {
      if (e.keycode === UiohookKey.Escape) {
        this.onEscape()
        return
      }
      const letter = this.key() as keyof typeof UiohookKey
      if (e.ctrlKey && !e.altKey && !e.shiftKey && e.keycode === UiohookKey[letter]) void this.trigger()
    })
    uIOhook.start()
    this.started = true
  }

  stop(): void {
    if (this.started) uIOhook.stop()
    this.started = false
  }

  private async trigger(): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const text = await copyItemUnderCursor()
      if (text) this.onItemText(text)
    } finally {
      this.busy = false
    }
  }
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** Envia Ctrl+C ao jogo, espera o texto do item e devolve a área de transferência como estava. */
async function copyItemUnderCursor(): Promise<string | null> {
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
  setTimeout(() => void clipboard.writeText(previous), 50)
  return /^(Rarity|Raridade):/m.test(text) ? text : null
}
