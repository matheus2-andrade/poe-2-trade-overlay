import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { sanitizeSnooze } from '../shared/changelog'
import { DEFAULT_FILTER, sanitizeFilter } from '../shared/lootFilter'
import { DEFAULT_QUICK, sanitizeHideKey, sanitizeQuick } from '../shared/quick'
import { DEFAULT_RING, sanitizeRing } from '../shared/ring'
import type { Settings } from '../shared/types'
import { MIN_REFRESH_MINUTES } from './prices/service'

export const DEFAULT_SETTINGS: Settings = {
  league: 'auto',
  refreshMinutes: 30,
  contact: '',
  openAtLogin: true,
  priceKey: 'D',
  mapKey: 'M',
  hideKey: '',
  popupSeconds: 8,
  showCraft: false,
  quick: DEFAULT_QUICK,
  ring: DEFAULT_RING,
  filter: DEFAULT_FILTER
}

export class SettingsStore {
  private value: Settings = { ...DEFAULT_SETTINGS }
  constructor(private readonly file: string) {}

  async load(): Promise<Settings> {
    try {
      const saved = JSON.parse(await readFile(this.file, 'utf8'))
      this.value = sanitize({ ...DEFAULT_SETTINGS, ...saved })
      // Até a v0.25.0 o arquivo guardava um token do GitHub, que não serve mais: regrava sem ele.
      if ('updateToken' in saved) await this.set({}).catch((err) => console.error('Falha ao apagar o token antigo', err))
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
  const chosen = letter(s.mapKey, 'M')
  // Os dois usam Ctrl + Shift: a mesma letra não pode servir para ambos.
  const mapKey = chosen !== priceKey ? chosen : priceKey === 'M' ? 'N' : 'M'
  const quick = sanitizeQuick(s.quick, { priceKey, mapKey })
  return {
    league: typeof s.league === 'string' && s.league ? s.league : 'auto',
    refreshMinutes: Math.max(MIN_REFRESH_MINUTES, Number(s.refreshMinutes) || MIN_REFRESH_MINUTES),
    contact: typeof s.contact === 'string' ? s.contact.slice(0, 120) : '',
    openAtLogin: s.openAtLogin !== false,
    priceKey,
    mapKey,
    hideKey: sanitizeHideKey(s.hideKey, { priceKey, mapKey }, quick),
    popupSeconds: Math.min(60, Math.max(2, Number(s.popupSeconds) || 8)),
    showCraft: s.showCraft === true,
    quick,
    ring: sanitizeRing(s.ring),
    filter: sanitizeFilter(s.filter),
    updateSnooze: sanitizeSnooze(s.updateSnooze)
  }
}
