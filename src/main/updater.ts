import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { EventEmitter } from 'node:events'
import type { UpdateState } from '../shared/types'

const OWNER = 'matheus2-andrade'
const REPO = 'poe-2-trade-overlay'

/**
 * "Checar atualizações": procura uma release nova no GitHub, baixa em segundo
 * plano e instala ao reiniciar. Como o repositório é privado, precisa de um
 * token do GitHub só de leitura, que o jogador cola nas configurações.
 */
export class Updater extends EventEmitter {
  state: UpdateState = { state: 'idle' }

  constructor(private readonly token: () => string) {
    super()
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking' }))
    autoUpdater.on('update-not-available', () => this.set({ state: 'none', checkedAt: new Date().toISOString() }))
    autoUpdater.on('update-available', (info) => this.set({ state: 'downloading', version: info.version, percent: 0 }))
    autoUpdater.on('download-progress', (p) => {
      if (this.state.state === 'downloading') this.set({ ...this.state, percent: Math.round(p.percent) })
    })
    autoUpdater.on('update-downloaded', (info) => this.set({ state: 'ready', version: info.version }))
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
    const token = this.token()
    if (!token) {
      this.set({ state: 'disabled', reason: 'Cole um token do GitHub nas configurações para ativar.' })
      return this.state
    }
    if (this.state.state === 'downloading' || this.state.state === 'ready' || this.state.state === 'checking') return this.state
    autoUpdater.setFeedURL({ provider: 'github', owner: OWNER, repo: REPO, private: true, token })
    try {
      await autoUpdater.checkForUpdates()
    } catch (err) {
      this.set({ state: 'error', message: friendly(err) })
    }
    return this.state
  }

  install(): void {
    if (this.state.state === 'ready') autoUpdater.quitAndInstall()
  }
}

function friendly(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (/401|403|Bad credentials/i.test(msg)) return 'O GitHub recusou o token. Confira se ele tem acesso de leitura ao repositório.'
  if (/404/.test(msg)) return 'Nenhuma release encontrada no GitHub ainda.'
  return msg.split('\n')[0].slice(0, 200)
}
