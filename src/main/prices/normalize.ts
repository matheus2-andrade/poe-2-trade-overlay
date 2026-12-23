import type { League, PriceEntry } from '../../shared/types'

/* Formatos das respostas do poe.ninja. Todos os campos são opcionais porque a API
 * não tem garantia de estabilidade: o código aceita o que vier e ignora o resto. */

export interface NinjaCoreItem {
  id?: string
  name?: string
  image?: string
  icon?: string
  category?: string
  detailsId?: string
}

export interface NinjaCore {
  primary?: string
  secondary?: string
  rates?: Record<string, number>
  items?: NinjaCoreItem[] | Record<string, NinjaCoreItem>
}

export interface NinjaExchangeLine {
  id?: string
  primaryValue?: number
  volumePrimaryValue?: number
}

export interface NinjaExchangeOverview {
  core?: NinjaCore
  lines?: NinjaExchangeLine[]
  items?: NinjaCoreItem[]
}

export interface NinjaStashLine {
  id?: string | number
  detailsId?: string
  name?: string
  baseType?: string
  variant?: string | null
  category?: string
  primaryValue?: number
  listingCount?: number
  icon?: string
  corrupted?: boolean
}

export interface NinjaStashOverview {
  core?: NinjaCore
  lines?: NinjaStashLine[]
}

const POE_CDN = 'https://web.poecdn.com'

export function absoluteIcon(url: string | undefined): string | undefined {
  if (!url) return undefined
  if (/^https?:\/\//i.test(url)) return url
  if (url.startsWith('//')) return `https:${url}`
  if (url.startsWith('/')) return `${POE_CDN}${url}`
  return url
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

export function parseLeagues(body: unknown): League[] {
  const arr = Array.isArray(body) ? body : (body as { leagues?: unknown })?.leagues
  if (!Array.isArray(arr)) return []
  return arr
    .map((l) => ({ id: String(l?.id ?? l?.name ?? ''), name: String(l?.name ?? l?.id ?? '') }))
    .filter((l) => l.id)
}

/** Conversão da moeda de referência ("primary") para Exalted e Divine. */
export interface Conversion {
  primary: string
  exaltedPerPrimary: number
  divinePerPrimary: number
}

/**
 * Descobre quanto 1 unidade da moeda "primary" vale em Exalted e em Divine.
 * Usa core.rates (id -> taxa contra a primary). A documentação não diz a direção
 * da taxa, então conferimos com um fato estável do jogo: 1 Divine vale mais de
 * 1 Exalted. Se a conta der o contrário, invertemos as taxas.
 */
export function conversionFromCore(core: NinjaCore | undefined, lines: NinjaExchangeLine[] = []): Conversion | null {
  const primary = core?.primary
  if (!primary) return null
  const rates = core?.rates ?? {}
  const lineValue = (id: string): number | undefined => {
    const l = lines.find((x) => x.id === id)
    return isNum(l?.primaryValue) && l!.primaryValue! > 0 ? l!.primaryValue : undefined
  }

  // Taxa "unidades de X por 1 primary".
  const perPrimary = (id: string, invert: boolean): number | undefined => {
    if (id === primary) return 1
    const r = rates[id]
    if (isNum(r) && r > 0) return invert ? 1 / r : r
    const v = lineValue(id) // linha diz quanto 1 X vale em primary
    return v ? 1 / v : undefined
  }

  for (const invert of [false, true]) {
    const ex = perPrimary('exalted', invert)
    const div = perPrimary('divine', invert)
    if (ex && div) {
      const divineInExalted = ex / div
      if (divineInExalted > 1) return { primary, exaltedPerPrimary: ex, divinePerPrimary: div }
    }
  }
  return null
}

function coreItemsById(core: NinjaCore | undefined, extra: NinjaCoreItem[] | undefined): Map<string, NinjaCoreItem> {
  const map = new Map<string, NinjaCoreItem>()
  const add = (it: NinjaCoreItem | undefined, key?: string): void => {
    const id = it?.id ?? key
    if (id) map.set(id, { ...it, id })
  }
  const items = core?.items
  if (Array.isArray(items)) items.forEach((it) => add(it))
  else if (items && typeof items === 'object') Object.entries(items).forEach(([k, it]) => add(it, k))
  extra?.forEach((it) => add(it))
  return map
}

// Seis casas: uma pilha grande de item barato (0,00005 div) ainda precisa somar certo.
const round = (v: number): number => (v >= 100 ? Math.round(v * 10) / 10 : Math.round(v * 1e6) / 1e6)

export function normalizeExchange(category: string, body: NinjaExchangeOverview, conv: Conversion): PriceEntry[] {
  const meta = coreItemsById(body.core, body.items)
  const out: PriceEntry[] = []
  for (const line of body.lines ?? []) {
    if (!line.id || !isNum(line.primaryValue) || line.primaryValue <= 0) continue
    const m = meta.get(line.id)
    out.push({
      id: line.id,
      name: m?.name ?? line.id,
      category,
      icon: absoluteIcon(m?.image ?? m?.icon),
      // As moedas de referência valem exatamente 1 delas mesmas.
      exalted: line.id === 'exalted' ? 1 : round(line.primaryValue * conv.exaltedPerPrimary),
      divine: line.id === 'divine' ? 1 : round(line.primaryValue * conv.divinePerPrimary),
      volume: isNum(line.volumePrimaryValue) ? Math.round(line.volumePrimaryValue) : undefined
    })
  }
  // A moeda de referência às vezes não aparece em "lines"; garante que ela exista.
  if (!out.some((e) => e.id === conv.primary) && meta.has(conv.primary)) {
    const m = meta.get(conv.primary)!
    out.push({
      id: conv.primary,
      name: m.name ?? conv.primary,
      category,
      icon: absoluteIcon(m.image ?? m.icon),
      exalted: round(conv.exaltedPerPrimary),
      divine: round(conv.divinePerPrimary)
    })
  }
  return out
}

export function normalizeStash(category: string, body: NinjaStashOverview, conv: Conversion): PriceEntry[] {
  const out: PriceEntry[] = []
  for (const line of body.lines ?? []) {
    if (!line.name || !isNum(line.primaryValue) || line.primaryValue <= 0) continue
    // O mesmo único aparece em várias linhas (ex.: corrompido ou não); a variação diferencia.
    const variant = [line.variant, line.corrupted ? 'corrompido' : ''].filter(Boolean).join(', ')
    out.push({
      id: String(line.detailsId ?? line.id ?? line.name),
      name: line.name,
      category,
      icon: absoluteIcon(line.icon),
      exalted: round(line.primaryValue * conv.exaltedPerPrimary),
      divine: round(line.primaryValue * conv.divinePerPrimary),
      volume: isNum(line.listingCount) ? line.listingCount : undefined,
      variant: variant || undefined
    })
  }
  return out
}
