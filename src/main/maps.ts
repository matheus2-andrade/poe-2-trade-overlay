import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { withCostIds } from '../shared/mapBatch'
import { EMPTY_LOG, type MapLog } from '../shared/mapSession'

/** Histórico de lucro por mapa, guardado em maps.json. */
export class MapStore {
  value: MapLog = EMPTY_LOG
  private saving: Promise<void> = Promise.resolve()
  constructor(
    private readonly file: string,
    private readonly onChange: (log: MapLog) => void
  ) {}

  async load(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.file, 'utf8')) as MapLog
      if (Array.isArray(saved.maps)) {
        // Até a 0.28 o arquivo não tinha lotes.
        this.value = { start: saved.start ?? null, maps: saved.maps, batches: withCostIds(saved.batches ?? []), activeBatch: saved.activeBatch ?? null }
      }
    } catch {
      this.value = EMPTY_LOG
    }
  }

  async set(log: MapLog): Promise<void> {
    if (log === this.value) return
    this.value = log
    this.onChange(log)
    // Uma gravação de cada vez: sair de um campo clicando num botão muda duas coisas seguidas.
    this.saving = this.saving.catch(() => undefined).then(() => this.write(log))
    return this.saving
  }

  private async write(log: MapLog): Promise<void> {
    await mkdir(dirname(this.file), { recursive: true })
    await writeFile(`${this.file}.tmp`, JSON.stringify(log))
    await rename(`${this.file}.tmp`, this.file)
  }
}
