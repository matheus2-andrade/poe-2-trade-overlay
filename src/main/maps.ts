import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { EMPTY_LOG, type MapLog } from '../shared/mapSession'

/** Histórico de lucro por mapa, guardado em maps.json. */
export class MapStore {
  value: MapLog = EMPTY_LOG
  constructor(
    private readonly file: string,
    private readonly onChange: (log: MapLog) => void
  ) {}

  async load(): Promise<void> {
    try {
      const saved = JSON.parse(await readFile(this.file, 'utf8')) as MapLog
      if (Array.isArray(saved.maps)) this.value = { start: saved.start ?? null, maps: saved.maps }
    } catch {
      this.value = EMPTY_LOG
    }
  }

  async set(log: MapLog): Promise<void> {
    if (log === this.value) return
    this.value = log
    this.onChange(log)
    await mkdir(dirname(this.file), { recursive: true })
    await writeFile(`${this.file}.tmp`, JSON.stringify(log))
    await rename(`${this.file}.tmp`, this.file)
  }
}
