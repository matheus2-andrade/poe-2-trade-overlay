import { readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { buildFilter, FILTER_FILE, FILTER_MARK, planFilter, readBase, type FilterSettings, type FilterState } from '../shared/lootFilter'
import type { PriceSnapshot } from '../shared/types'

export interface LootFilterOptions {
  /** Pasta em que o jogo procura filtros. */
  folder: () => string
  /** Pasta com os filtros do NeverSink que vão no app. */
  bases: string
  settings: () => FilterSettings
  snapshot: () => PriceSnapshot | null
}

/** Grava o Vaalet.filter na pasta do jogo. Nunca mexe em outro arquivo de lá, nem num Vaalet.filter que não foi ele que fez. */
export class LootFilter {
  private working: Promise<void> = Promise.resolve()
  private error: string | undefined
  constructor(private readonly opts: LootFilterOptions) {}

  get folder(): string {
    return this.opts.folder()
  }

  private get path(): string {
    return join(this.folder, FILTER_FILE)
  }

  private base(): Promise<string> {
    return readFile(join(this.opts.bases, `${this.opts.settings().hide}.filter`), 'utf8')
  }

  private async file(): Promise<Pick<FilterState, 'file' | 'writtenAt'>> {
    if (!(await stat(this.folder).catch(() => null))?.isDirectory()) return { file: 'no-game' }
    const info = await stat(this.path).catch(() => null)
    if (!info) return { file: 'none' }
    // Sem conseguir ler, trata como de outra pessoa: o pior seria apagar o que não é do app.
    const text = await readFile(this.path, 'utf8').catch(() => '')
    return text.startsWith(FILTER_MARK) ? { file: 'ready', writtenAt: info.mtime.toISOString() } : { file: 'foreign' }
  }

  async state(): Promise<FilterState> {
    await this.working
    const snap = this.opts.snapshot()
    const tiers = snap ? planFilter(snap, readBase(await this.base())).tiers : []
    return { ...(await this.file()), folder: this.folder, tiers, error: this.error }
  }

  /** O clique em Criar o filtro. */
  create(): Promise<void> {
    return this.write(['none', 'ready'])
  }

  /** Preços ou opções novas: só troca um filtro que já existe, então apagar o arquivo basta para parar. */
  rewrite(): Promise<void> {
    return this.write(['ready'])
  }

  private write(when: FilterState['file'][]): Promise<void> {
    // Um de cada vez: preços novos podem chegar junto com um clique.
    this.working = this.working.then(async () => {
      const tmp = `${this.path}.tmp`
      try {
        if (!when.includes((await this.file()).file)) return
        const snap = this.opts.snapshot()
        if (!snap) throw new Error('ainda não há preços. Espere a primeira coleta terminar.')
        // Grava ao lado e troca: o jogo nunca vê um arquivo pela metade.
        await writeFile(tmp, buildFilter(snap, await this.base(), this.opts.settings()))
        await rename(tmp, this.path)
        this.error = undefined
      } catch (err) {
        this.error = err instanceof Error ? err.message : String(err)
        await rm(tmp, { force: true }).catch(() => undefined)
      }
    })
    return this.working
  }
}
