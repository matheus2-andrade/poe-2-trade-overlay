import { app } from 'electron'

/** Argumento de quem foi aberto pelo Windows ao ligar o computador: o app fica na bandeja, sem mostrar a janela. */
export const HIDDEN_ARG = '--hidden'
/** Nome do registro em HKCU\...\Run. O desinstalador (build/installer.nsh) apaga pelo mesmo nome. */
const NAME = 'Vaalet'

// Em desenvolvimento, o registro apontaria para o Electron do node_modules.
const supported = (): boolean => process.platform === 'win32' && app.isPackaged

export function setOpenAtLogin(open: boolean): void {
  if (supported()) app.setLoginItemSettings({ openAtLogin: open, name: NAME, args: [HIDDEN_ARG] })
}

/**
 * Ao abrir: registra o app no Windows se a opção estiver ligada e devolve como ela ficou.
 * Se o registro já existe, vale o que está no Windows: quem desligou o Vaalet no Gerenciador de Tarefas
 * não pode vê-lo religado sozinho.
 */
export function syncOpenAtLogin(wanted: boolean): boolean {
  if (!supported()) return wanted
  const item = app.getLoginItemSettings().launchItems.find((i) => i.name === NAME && i.scope === 'user')
  if (item) return item.enabled
  if (wanted) setOpenAtLogin(true)
  return wanted
}
