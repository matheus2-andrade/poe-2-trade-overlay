import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { EventEmitter } from 'node:events'
import { notesBetween } from '../shared/changelog'
import type { UpdateState } from '../shared/types'

const OWNER = 'matheus2-andrade'
const REPO = 'poe-2-trade-overlay'

/**
 * "Checar atualizações": procura uma release nova no GitHub, baixa em segundo
 * plano e instala só quando o jogador manda. As releases são públicas: não precisa de conta nem de token.
 */
export class Updater extends EventEmitter {
  state: UpdateState = { state: 'idle' }

  constructor() {
    super()
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = false
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking' }))
    autoUpdater.on('update-not-available', () => this.set({ state: 'none', checkedAt: new Date().toISOString() }))
    autoUpdater.on('update-available', (info) => this.set({ state: 'downloading', version: info.version, percent: 0 }))
    autoUpdater.on('download-progress', (p) => {
      if (this.state.state === 'downloading') this.set({ ...this.state, percent: Math.round(p.percent) })
    })
    autoUpdater.on('update-downloaded', (info) =>
      // O latest.yml traz o CHANGELOG.md inteiro (releaseInfo no package.json).
      this.set({ state: 'ready', version: info.version, notes: notesBetween(info.releaseNotes, app.getVersion(), info.version) })
    )
    autoUpdater.on('error', (err) => this.set({ state: 'error', message: friendly(err) }))
  }

  private set(s: UpdateState): void {
    this.state = s
    this.emit('state', s)
  }

  async check(): Promise<UpdateState> {
    if (!app.isPackaged) {
      this.set({ state: 'disabled', reason: 'Atualizações só funcionam no app instalado.' })
      return this.state
    }
    if (this.state.state === 'downloading' || this.state.state === 'ready' || this.state.state === 'checking') return this.state
    autoUpdater.setFeedURL({ provider: 'github', owner: OWNER, repo: REPO })
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      this.set({ state: 'error', message: friendly(err) })
    }
    return this.state
  }

  /** Instala sem mostrar o instalador e abre o app de novo no fim. */
  install(): void {
    if (this.state.state === 'ready') autoUpdater.quitAndInstall(true, true)
  }
}

function friendly(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ENOTFOUND/.test(msg)) return 'sem conexão com o GitHub.'
  if (/\b(404|406)\b/.test(msg)) return 'nenhuma versão publicada foi encontrada no GitHub.'
  return msg.split('\n')[0].slice(0, 200)
}
