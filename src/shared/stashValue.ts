/* Soma em Divine o que está na aba de moedas. O que não der para ler ou precificar com
 * segurança fica fora da soma e é contado à parte: o total nunca inventa quantidade. */
import type { IconHit, IconMatcher } from './iconMatch'
import { findPrice } from './lookup'
import { countPatch, CURRENCY_TAB, readCount, slotRect, slotState, type Img, type Rect, type TabFit } from './stashTab'
import type { PriceEntry } from './types'

export type StackProblem = 'hidden' | 'count' | 'item' | 'price'

export interface StashStack {
  rect: Rect
  item?: string
  count?: number
  /** Valor da pilha inteira. */
  divine?: number
  exalted?: number
  /** Por que ficou fora da soma. */
  problem?: StackProblem
}

export interface StashReport {
  stacks: StashStack[]
  divine: number
  exalted: number
  counted: number
}

/** 10 fragmentos formam 1 orbe; vale quando o poe.ninja não tem preço para o fragmento. */
const SHARDS: Record<string, string> = {
  'Transmutation Shard': 'Orb of Transmutation',
  'Regal Shard': 'Regal Orb',
  'Chance Shard': 'Orb of Chance',
  "Artificer's Shard": "Artificer's Orb"
}

/** Item certo dá de 0,93 para cima; parecido, mas errado, chega a 0,87. */
const MIN_ICON = 0.9
/**
 * A diferença para o ícone tem que ser bem menor que a do segundo colocado. Proporção, e não
 * distância fixa, porque frascos de cores diferentes (Ire e Guilt) já são 0,96 iguais.
 */
const MAX_ICON_RATIO = 0.6

export interface StashPrices {
  index: Map<string, PriceEntry[]>
  divineInExalted: number
  /** Ícones do poe.ninja; null enquanto ainda estão sendo baixados. */
  icons: IconMatcher<PriceEntry> | null
}

export function valueStash(img: Img, fit: TabFit, prices: StashPrices): StashReport {
  const stacks: StashStack[] = []
  for (const slot of CURRENCY_TAB) {
    const rect = slotRect(fit, slot)
    const state = slotState(img, rect)
    if (state === 'empty') continue
    if (state === 'hidden') {
      stacks.push({ rect, item: slot.item, problem: 'hidden' })
      continue
    }
    const item = slot.item ?? identify(img, rect, prices.icons)
    const count = readCount(countPatch(img, rect)).value
    const unit = item === undefined ? undefined : unitPrice(prices.index, item)
    const stack: StashStack = { rect, item, count: count ?? undefined }
    if (!item) stack.problem = 'item'
    else if (count === null) stack.problem = 'count'
    else if (unit === undefined) stack.problem = 'price'
    else {
      stack.exalted = unit * count
      stack.divine = stack.exalted / prices.divineInExalted
    }
    stacks.push(stack)
  }
  const ok = stacks.filter((s) => !s.problem)
  const exalted = ok.reduce((t, s) => t + s.exalted!, 0)
  return { stacks, exalted, divine: exalted / prices.divineInExalted, counted: ok.length }
}

function unitPrice(index: Map<string, PriceEntry[]>, name: string): number | undefined {
  const own = findPrice(index, name)
  if (own) return own.exalted
  const orb = SHARDS[name] && findPrice(index, SHARDS[name])
  return orb ? orb.exalted / 10 : undefined
}

/** Item dos espaços livres, pelo ícone. */
function identify(img: Img, rect: Rect, icons: IconMatcher<PriceEntry> | null): string | undefined {
  return sureHit(icons?.rank(img, rect) ?? [])?.ref.name
}

/** O melhor ícone, se der para confiar nele. Dois ícones quase iguais = não reconhecido. */
export function sureHit(hits: IconHit<PriceEntry>[]): IconHit<PriceEntry> | undefined {
  const [best, ...rest] = hits
  if (!best || best.score < MIN_ICON) return undefined
  const rival = rest.find((h) => h.ref.name !== best.ref.name)
  return rival && 1 - best.score > MAX_ICON_RATIO * (1 - rival.score) ? undefined : best
}

const num = (v: number, digits: number): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

/** Valor curto para caber no espaço: "1,59 div", "12 ex", "0,4 ex". */
export function stackText(s: Pick<StashStack, 'divine' | 'exalted'>): string {
  const div = s.divine ?? 0
  const ex = s.exalted ?? 0
  if (div >= 1) return `${num(div, div >= 100 ? 0 : div >= 10 ? 1 : 2)} div`
  if (ex >= 10) return `${num(ex, 0)} ex`
  return ex < 0.05 ? '< 0,1 ex' : `${num(ex, 1)} ex`
}

export const totalText = (r: Pick<StashReport, 'divine'>): string => `${num(r.divine, r.divine >= 1000 ? 0 : 2)} div`

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`

/** Avisos do que ficou fora da soma, um por linha; vazio = total completo. */
export function missingText(r: StashReport): string[] {
  const n = (p: StackProblem): number => r.stacks.filter((s) => s.problem === p).length
  const out: string[] = []
  if (n('count')) out.push(plural(n('count'), 'quantidade não lida', 'quantidades não lidas'))
  if (n('item')) out.push(plural(n('item'), 'item não reconhecido', 'itens não reconhecidos'))
  if (n('price')) out.push(`${n('price')} sem preço`)
  if (n('hidden')) out.push(plural(n('hidden'), 'espaço encoberto', 'espaços encobertos'))
  return out
}
