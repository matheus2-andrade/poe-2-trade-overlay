import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Settings } from '../shared/types'
import { MIN_REFRESH_MINUTES } from './prices/service'

export const DEFAULT_SETTINGS: Settings = {
  league: 'auto',
  refreshMinutes: 30,
  contact: '',
  priceKey: 'D',
  mapKey: 'M',
  popupSeconds: 8,
  updateToken: ''
}

export class SettingsStore {
  private value: Settings = { ...DEFAULT_SETTINGS }
  constructor(private readonly file: string) {}

  async load(): Promise<Settings> {
    try {
      this.value = sanitize({ ...DEFAULT_SETTINGS, ...JSON.parse(await readFile(this.file, 'utf8')) })
    } catch {
      this.value = { ...DEFAULT_SETTINGS }
    }
    return this.value
  }

  get(): Settings {
    return this.value
  }

  async set(patch: Partial<Settings>): Promise<Settings> {
    this.value = sanitize({ ...this.value, ...patch })
    await mkdir(dirname(this.file), { recursive: true })
    await writeFile(this.file, JSON.stringify(this.value, null, 2))
    return this.value
  }
}

function sanitize(s: Settings): Settings {
  const letter = (v: unknown, fallback: string): string => (typeof v === 'string' && /^[A-Z]$/i.test(v) ? v.toUpperCase() : fallback)
  const priceKey = letter(s.priceKey, 'D')
  const mapKey = letter(s.mapKey, 'M')
  return {
    league: typeof s.league === 'string' && s.league ? s.league : 'auto',
    refreshMinutes: Math.max(MIN_REFRESH_MINUTES, Number(s.refreshMinutes) || MIN_REFRESH_MINUTES),
    contact: typeof s.contact === 'string' ? s.contact.slice(0, 120) : '',
    priceKey,
    // Os dois usam Ctrl + Shift: a mesma letra não pode servir para ambos.
    mapKey: mapKey !== priceKey ? mapKey : priceKey === 'M' ? 'N' : 'M',
    popupSeconds: Math.min(60, Math.max(2, Number(s.popupSeconds) || 8)),
    updateToken: typeof s.updateToken === 'string' ? s.updateToken.trim() : ''
  }
}
