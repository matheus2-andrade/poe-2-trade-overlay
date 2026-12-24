import koffi from 'koffi'

/** O jogo usa este título em todas as línguas. */
const GAME_TITLE = 'Path of Exile 2'

let readTitle: (() => string) | null = null

function windowsTitle(): () => string {
  const user32 = koffi.load('user32.dll')
  const getWindow = user32.func('void* __stdcall GetForegroundWindow()')
  const getText = user32.func('int __stdcall GetWindowTextW(void* hWnd, _Out_ uint8_t* text, int max)')
  return () => {
    const hwnd = getWindow()
    if (!hwnd) return ''
    const text = Buffer.alloc(512)
    return text.toString('utf16le', 0, getText(hwnd, text, 256) * 2)
  }
}

/** Só com o jogo na frente: em outro programa, o atalho digitaria o comando lá. Fora do Windows não dá para saber. */
export function gameInFront(): boolean {
  if (process.platform !== 'win32') return false
  readTitle ??= windowsTitle()
  return readTitle() === GAME_TITLE
}
