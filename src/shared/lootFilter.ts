/* Filtro de itens do jogo: regras com o preço do dia na frente do filtro do NeverSink (MIT, em resources/filters).
 * O jogo usa a primeira regra que serve no item, então as daqui valem antes das dele. */
import type { PriceEntry, PriceSnapshot } from './types'

/** Quanto esconder, do mais folgado ao mais rígido. O nome é o do arquivo em resources/filters. */
export const HIDE_LEVELS = ['soft', 'semi', 'very', 'uber'] as const
export type HideLevel = (typeof HIDE_LEVELS)[number]

/** A partir de qual faixa de preço o item faz barulho. */
export const SOUND_LEVELS = ['div', 'high', 'caos', 'none'] as const
export type SoundLevel = (typeof SOUND_LEVELS)[number]

export interface FilterSettings {
  hide: HideLevel
  sound: SoundLevel
  /** Regrava o arquivo, se ele existir, a cada coleta de preços. */
  auto: boolean
}

export const DEFAULT_FILTER: FilterSettings = { hide: 'soft', sound: 'caos', auto: true }

export function sanitizeFilter(v: unknown): FilterSettings {
  const f = (v && typeof v === 'object' ? v : {}) as Partial<FilterSettings>
  return {
    hide: HIDE_LEVELS.includes(f.hide as HideLevel) ? f.hide! : DEFAULT_FILTER.hide,
    sound: SOUND_LEVELS.includes(f.sound as SoundLevel) ? f.sound! : DEFAULT_FILTER.sound,
    auto: f.auto !== false
  }
}

export type FilterTierId = 'div' | 'high' | 'caos'

export interface FilterTier {
  id: FilterTierId
  label: string
  /** Valem isso sozinhos, do mais caro ao mais barato, com o nome em inglês. */
  items: string[]
  /** Só chegam lá numa pilha: a menor quantidade que basta. */
  stacks: { name: string; count: number }[]
}

export interface FilterState {
  /** none: ainda não criado; ready: criado; foreign: há um arquivo com esse nome que não é do Vaalet; no-game: sem a pasta do jogo. */
  file: 'none' | 'ready' | 'foreign' | 'no-game'
  folder: string
  /** Quando o arquivo foi gravado. */
  writtenAt?: string
  /** Faixas com os preços de agora; vazio sem preços. */
  tiers: FilterTier[]
  error?: string
}

export const FILTER_FILE = 'Vaalet.filter'
/** Primeira linha do arquivo: é por ela que o app sabe que pode regravar. */
export const FILTER_MARK = '# Vaalet: filtro de itens com o preço do dia'

interface BaseNames {
  /** Nomes que o filtro cita por inteiro. Um nome que o jogo não conhece faz o filtro todo ser recusado, então só estes são usados. */
  known: Set<string>
  /** Os que o NeverSink destaca (faixas S, A e B). */
  praised: Set<string>
}

export function readBase(text: string): BaseNames {
  const known = new Set<string>()
  const praised = new Set<string>()
  let high = false
  for (const line of text.split(/\r?\n/)) {
    if (/^(Show|Hide)\b/.test(line)) high = /^Show\b.*\$tier->[sab]\b/.test(line)
    const names = /^\s+BaseType == (.+)$/.exec(line)?.[1]
    for (const m of names?.matchAll(/"([^"]+)"/g) ?? []) {
      known.add(m[1])
      if (high) praised.add(m[1])
    }
  }
  return { known, praised }
}

/** Quantidades que viram regra. Arredondar para cima nunca destaca uma pilha que vale menos. */
const COUNTS = [2, 3, 4, 5, 6, 8, 10, 15, 20, 30, 40, 50]
/** Com menos que isto negociado, um preço pedido sozinho decidiria o destaque; fica o do NeverSink. */
export const MIN_VOLUME = 3

export interface FilterPlan {
  tiers: FilterTier[]
  /** Destacados pelo NeverSink, mas que hoje valem menos de 1 Caos. */
  cheap: string[]
}

export function planFilter(snap: PriceSnapshot, base: BaseNames): FilterPlan {
  const currency = (id: string): number | undefined => snap.items.find((i) => i.category === 'Currency' && i.id === id)?.exalted
  const caos = currency('chaos')
  const div = currency('divine') ?? snap.divineInExalted
  if (!caos || !div) return { tiers: [], cheap: [] }
  const limits: { id: FilterTierId; label: string; min: number }[] = [
    { id: 'div', label: '1 Divine ou mais', min: div },
    { id: 'high', label: '5 Caos ou mais', min: 5 * caos },
    { id: 'caos', label: '1 Caos ou mais', min: caos }
  ]

  // Só o que se troca no mercado de moedas: o filtro não vê qual é o único, só a base dele.
  const best = new Map<string, PriceEntry>()
  for (const i of snap.items) {
    if (i.category.startsWith('Unique') || i.category === 'PrecursorTablets' || !base.known.has(i.name)) continue
    if (i.id !== 'divine' && (i.volume ?? 0) < MIN_VOLUME) continue
    const old = best.get(i.name)
    if (!old || (i.volume ?? 0) > (old.volume ?? 0)) best.set(i.name, i)
  }
  const items = [...best.values()].sort((a, b) => b.exalted - a.exalted || a.name.localeCompare(b.name))

  const tiers = limits.map((t, n): FilterTier => {
    // No começo da liga 1 Divine pode valer menos de 5 Caos: a faixa de cima fica com o item.
    const above = Math.min(...limits.slice(0, n).map((l) => l.min), Infinity)
    const stacks: FilterTier['stacks'] = []
    for (const i of items) {
      // Gemas de linhagem não empilham.
      if (i.exalted >= t.min || i.category === 'LineageSupportGems') continue
      const count = COUNTS.find((c) => c * i.exalted >= t.min)
      if (count) stacks.push({ name: i.name, count })
    }
    return { id: t.id, label: t.label, items: items.filter((i) => i.exalted >= t.min && i.exalted < above).map((i) => i.name), stacks }
  })
  return { tiers, cheap: items.filter((i) => i.exalted < caos && base.praised.has(i.name)).map((i) => i.name) }
}

/** Aparência de cada faixa. As cores são as mesmas do exemplo na aba (styles.css, .drop). */
const STYLES: Record<FilterTierId | 'cheap', string[]> = {
  div: ['SetFontSize 45', 'SetTextColor 160 0 0 255', 'SetBorderColor 160 0 0 255', 'SetBackgroundColor 255 255 255 255', 'PlayAlertSound 6 300', 'PlayEffect Red', 'MinimapIcon 0 Red Star'],
  high: ['SetFontSize 45', 'SetTextColor 255 255 255 255', 'SetBorderColor 255 255 255 255', 'SetBackgroundColor 190 50 40 255', 'PlayAlertSound 1 300', 'PlayEffect Red', 'MinimapIcon 0 Red Circle'],
  caos: ['SetFontSize 42', 'SetTextColor 0 0 0 255', 'SetBorderColor 0 0 0 255', 'SetBackgroundColor 245 140 85 255', 'PlayAlertSound 2 300', 'PlayEffect Yellow', 'MinimapIcon 1 Yellow Circle'],
  cheap: ['SetFontSize 38', 'SetTextColor 240 207 132 255', 'SetBorderColor 240 207 132 255', 'SetBackgroundColor 20 20 0 255']
}

export function buildFilter(snap: PriceSnapshot, baseText: string, settings: Pick<FilterSettings, 'sound'>): string {
  const plan = planFilter(snap, readBase(baseText))
  if (!plan.tiers.length) throw new Error('faltam os preços das moedas principais.')
  const loud = settings.sound === 'none' ? [] : SOUND_LEVELS.slice(0, SOUND_LEVELS.indexOf(settings.sound) + 1)
  const rule = (title: string, names: string[], id: FilterTierId | 'cheap', count?: number): string => {
    const style = STYLES[id].filter((l) => !l.startsWith('PlayAlertSound') || loud.includes(id as SoundLevel))
    const lines = [...(count ? [`StackSize >= ${count}`] : []), `BaseType == ${names.map((n) => `"${n}"`).join(' ')}`, ...style]
    return `Show # Vaalet: ${title}\n${lines.map((l) => `\t${l}\n`).join('')}`
  }

  const rules: string[] = []
  for (const t of plan.tiers) {
    if (t.items.length) rules.push(rule(t.label, t.items, t.id))
    for (const count of COUNTS) {
      const names = t.stacks.filter((s) => s.count === count).map((s) => s.name)
      if (names.length) rules.push(rule(`pilha de ${t.label}`, names, t.id, count))
    }
  }
  if (plan.cheap.length) rules.push(rule('hoje vale menos de 1 Caos', plan.cheap, 'cheap'))

  const base = settings.sound === 'none' ? baseText.replace(/^\s+(PlayAlertSound|CustomAlertSound)\w* .*\r?\n/gm, '') : baseText
  return [
    FILTER_MARK,
    '# O Vaalet regrava este arquivo. Para mudar algo à mão, salve uma cópia com outro nome.',
    `# Preços do poe.ninja: ${snap.league.name}, ${snap.fetchedAt}`,
    '# Depois destas regras vem o filtro do NeverSink, com esta licença:',
    ...MIT.map((l) => `# ${l}`.trimEnd()),
    '',
    ...rules,
    base
  ].join('\n')
}

const MIT = `MIT License

Copyright (c) 2026 NeverSink

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`.split('\n')
