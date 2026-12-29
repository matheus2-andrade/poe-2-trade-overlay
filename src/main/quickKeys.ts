import { clipboard } from 'electron'
import { uIOhook, UiohookKey as Key, type UiohookKeyboardEvent } from 'uiohook-napi'
import { SPACE, type QuickAction, type RingAction } from '../shared/quick'
import { gameInFront } from './foreground'
import { copyItemUnderCursor } from './hotkey'

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** O jogo lê a área de transferência um pouco depois do Ctrl+V. */
const PASTE_MS = 200
/** Segurando a tecla, o Windows repete o aperto: conta como um só. */
const REPEAT_MS = 1100

const NAMES = new Map<number, string>([[Key.Space, SPACE], ...Object.entries(Key).filter(([k]) => /^([A-Z]|\d|F\d+)$/.test(k)).map(([k, code]): [number, string] => [code as number, k])])

export function pressedHotkey(e: Pick<UiohookKeyboardEvent, 'keycode' | 'ctrlKey' | 'shiftKey' | 'altKey'>): string | null {
  const key = NAMES.get(e.keycode)
  if (!key) return null
  return [...(e.ctrlKey ? ['Ctrl'] : []), ...(e.shiftKey ? ['Shift'] : []), ...(e.altKey ? ['Alt'] : []), key].join('+')
}

/** Atalhos escolhidos pelo jogador: cada aperto faz uma ação só, e apenas com o jogo na frente. */
export class QuickKeys {
  private busy = false
  private readonly lastDown = new Map<number, number>()

  constructor(
    private readonly actions: () => Map<string, QuickAction>,
    private readonly onItem: (text: string, action: Extract<QuickAction, { kind: 'item' }>['action']) => Promise<void>,
    private readonly onRing: (action: RingAction) => Promise<void>,
    private readonly hideKey: () => string,
    private readonly onHide: (hotkey: string) => void
  ) {}

  /** Quem liga o uIOhook é o PriceHotkey. */
  listen(): void {
    uIOhook.on('keyup', (e) => this.lastDown.delete(e.keycode))
    uIOhook.on('keydown', (e) => {
      const before = this.lastDown.get(e.keycode)
      this.lastDown.set(e.keycode, Date.now())
      if (before !== undefined && Date.now() - before < REPEAT_MS) return
      const hotkey = pressedHotkey(e)
      // Só tira da tela o que é do app: vale mesmo sem o jogo na frente ou com outro atalho em andamento.
      if (hotkey && hotkey === this.hideKey()) return this.onHide(hotkey)
      const action = hotkey && this.actions().get(hotkey)
      if (action) void this.run(action, e)
    })
  }

  private async run(action: QuickAction, held: UiohookKeyboardEvent): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      if (!gameInFront()) return
      // Antes de soltar as teclas: o círculo de Presença some da tela sem o Alt.
      if (action.kind === 'ring') return await this.onRing(action.action)
      releaseModifiers(held)
      if (action.kind === 'chat') await sendChat(action.text)
      else if (action.kind === 'search') await searchStash(action.text)
      else {
        const text = await copyItemUnderCursor()
        if (text) await this.onItem(text, action.action)
      }
    } catch (err) {
      console.error('Falha no atalho', err)
    } finally {
      this.busy = false
    }
  }
}

/** Com o Ctrl do atalho ainda apertado, Enter viraria Ctrl+Enter no jogo. */
function releaseModifiers(e: UiohookKeyboardEvent): void {
  const keys = [...(e.ctrlKey ? [Key.Ctrl, Key.CtrlRight] : []), ...(e.shiftKey ? [Key.Shift, Key.ShiftRight] : []), ...(e.altKey ? [Key.Alt, Key.AltRight] : [])]
  for (const k of keys) uIOhook.keyToggle(k, 'up')
}

async function pasting(text: string, keys: () => void): Promise<void> {
  const previous = await clipboard.readText()
  await clipboard.writeText(text)
  try {
    keys()
    await sleep(PASTE_MS)
  } finally {
    await clipboard.writeText(previous)
  }
}

/** Abre o chat, cola e envia: uma mensagem por aperto. */
export async function sendChat(text: string): Promise<void> {
  await pasting(text, () => {
    uIOhook.keyTap(Key.Enter)
    // O que já estivesse escrito no chat iria junto.
    uIOhook.keyTap(Key.A, [Key.Ctrl])
    uIOhook.keyTap(Key.V, [Key.Ctrl])
    uIOhook.keyTap(Key.Enter)
  })
}

/** Ctrl+F põe o cursor na busca do baú ou do vendedor aberto. */
export async function searchStash(text: string): Promise<void> {
  await pasting(text, () => {
    uIOhook.keyTap(Key.F, [Key.Ctrl])
    uIOhook.keyTap(Key.V, [Key.Ctrl])
    uIOhook.keyTap(Key.Enter)
  })
}
