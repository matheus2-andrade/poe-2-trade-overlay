export interface ReleaseNote {
  version: string
  items: { title?: string; text: string }[]
}

function compare(a: string, b: string): number {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]
}

/** Lê o CHANGELOG.md: seções "## 1.2.3" com itens "- **Título.** Texto". O que fugir disso fica de fora. */
export function parseChangelog(md: string): ReleaseNote[] {
  const notes: ReleaseNote[] = []
  for (const line of md.split(/\r?\n/)) {
    const version = /^## v?(\d+\.\d+\.\d+)\s*$/.exec(line)?.[1]
    if (version) {
      notes.push({ version, items: [] })
      continue
    }
    const item = /^- (?:\*\*(.+?)\*\*\s*)?(.*)$/.exec(line)
    if (item) notes.at(-1)?.items.push({ ...(item[1] ? { title: item[1] } : {}), text: item[2].trim() })
  }
  return notes.filter((n) => n.items.length)
}

/** As novidades de todas as versões depois da instalada, para quem pulou alguma. */
export function notesBetween(md: unknown, installed: string, next: string): ReleaseNote[] {
  if (typeof md !== 'string') return []
  return parseChangelog(md)
    .filter((n) => compare(n.version, installed) > 0 && compare(n.version, next) <= 0)
    .sort((a, b) => compare(b.version, a.version))
}

/** Aviso adiado: vale só para a versão adiada; uma mais nova avisa de novo. */
export interface UpdateSnooze {
  version: string
  until: number
}

export const SNOOZE_MS = 24 * 60 * 60_000

export function isSnoozed(snooze: UpdateSnooze | undefined, version: string, now: number): boolean {
  return snooze?.version === version && now < snooze.until
}

/** Um prazo além de um dia (relógio do PC que mudou) não pode calar o aviso para sempre. */
export function sanitizeSnooze(v: unknown, now = Date.now()): UpdateSnooze | undefined {
  const s = v as Partial<UpdateSnooze> | undefined
  if (typeof s?.version !== 'string' || typeof s.until !== 'number' || !(s.until > now && s.until <= now + SNOOZE_MS + 60_000)) return undefined
  return { version: s.version, until: s.until }
}
