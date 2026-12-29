/* Preço de cada item do inventário, do baú e das recompensas (Ritual, Espólios de Guerra), reconhecidos pelo ícone.
 * Mesma regra da aba de moedas: o que não der para ler com segurança fica fora e é avisado. */
import type { IconHit, IconMatcher } from './iconMatch'
import { cellLook, itemRect, type CellLook, type ItemGrid } from './itemGrid'
import { findPrice } from './lookup'
import { countPatch, readCount, readTier, type Img, type Rect } from './stashTab'
import { sureHit, type StashPrices } from './stashValue'
import type { PriceEntry } from './types'

export interface GridItem {
  rect: Rect
  name: string
  count?: number
  exalted?: number
  divine?: number
  /** Fora da soma: quantidade ilegível, ou desenho igual ao de outro item. */
  problem?: 'count' | 'item'
  best?: boolean
  /** Único ou tábua: o preço é a média da tabela, e o deste depende dos atributos e dos usos. */
  average?: boolean
}

export interface GridReport {
  items: GridItem[]
  exalted: number
  divine: number
  /** Espaços ocupados por itens que não têm preço de tabela (raros, mágicos, bases…). */
  unknownCells: number
}

/** Tamanhos de item do jogo, em espaços. Os maiores primeiro. */
export const SHAPES: [w: number, h: number][] = [
  [2, 4],
  [2, 3],
  [1, 4],
  [2, 2],
  [1, 3],
  [1, 2],
  [2, 1],
  [1, 1]
]

/** Itens que nunca empilham. */
const SINGLE = /^(Unique|PrecursorTablets$|UncutGems$|LineageSupportGems$)/
/** Itens que sempre mostram a quantidade, até quando é 1: sem número legível, algo está errado. */
const NUMBERED = /^(Currency|Essences|Runes|Ritual)$/
/** Abaixo disso não há número no canto; um número sujo ou cortado dá mais que isso. */
const NO_NUMBER = 0.55

function countOf(img: Img, slot: Rect, category: string): number | null {
  if (SINGLE.test(category)) return 1
  const read = readCount(countPatch(img, slot))
  // O lucro por mapa subtrai quantidades: uma arredondada em milhares inventaria ganho ou perda.
  if (read.approx) return null
  return read.value ?? (!NUMBERED.test(category) && read.score < NO_NUMBER ? 1 : null)
}

/** Orbes com três versões de desenho idêntico: só o numeral no canto diz qual é. */
const TIERED = /^(?:Greater |Perfect )?(Orb of Transmutation|Orb of Augmentation|Regal Orb|Exalted Orb|Chaos Orb)$/

/** Deixa só a versão certa do orbe na lista; sem certeza do numeral, nenhuma. */
export function pickTier(hits: IconHit<PriceEntry>[], tier: () => 1 | 2 | 3 | null): IconHit<PriceEntry>[] {
  const base = hits[0] && TIERED.exec(hits[0].ref.name)?.[1]
  if (!base) return hits
  const t = tier()
  if (!t) return []
  const name = ['', 'Greater ', 'Perfect '][t - 1] + base
  return hits.filter((h) => TIERED.exec(h.ref.name)?.[1] !== base || h.ref.name === name)
}

export function valueGrid(img: Img, grid: ItemGrid, prices: StashPrices): GridReport {
  const looks: CellLook[][] = []
  for (let row = 0; row < grid.rows; row++) {
    looks.push(Array.from({ length: grid.cols }, (_, col) => cellLook(img, itemRect(grid, col, row))))
  }
  const taken = looks.map((r) => r.map((c) => !c.filled))
  const items: GridItem[] = []
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      if (taken[row][col]) continue
      const hit = identify(img, grid, col, row, looks, taken, prices.icons)
      if (!hit) continue
      for (let y = row; y < row + hit.h; y++) for (let x = col; x < col + hit.w; x++) taken[y][x] = true
      const rect = itemRect(grid, col, row, hit.w, hit.h)
      const item: GridItem = { rect, name: hit.ref.name }
      if (/^(Unique|PrecursorTablets$)/.test(hit.ref.category)) item.average = true
      if (hit.unsure) {
        items.push({ ...item, problem: 'item' })
        continue
      }
      const count = countOf(img, itemRect(grid, col, row), hit.ref.category)
      if (count === null) item.problem = 'count'
      else {
        item.count = count
        item.exalted = count * (findPrice(prices.index, hit.ref.name) ?? hit.ref).exalted
        item.divine = item.exalted / prices.divineInExalted
      }
      items.push(item)
    }
  }
  const exalted = items.reduce((t, i) => t + (i.exalted ?? 0), 0)
  return { items, exalted, divine: exalted / prices.divineInExalted, unknownCells: taken.flat().filter((t) => !t).length }
}

/** A partir daqui o desenho é de algum item da tabela, mesmo sem dar para dizer qual. */
const SAME_ART = 0.9

/**
 * Número de quatro algarismos, numeral ou enfeite por cima do ícone baixam a nota do item certo
 * para perto de 0,83. Ainda vale quando nenhum outro item chega perto (errados ficam até 0,6).
 */
function clearHit(hits: IconHit<PriceEntry>[]): IconHit<PriceEntry> | undefined {
  const [best, ...rest] = hits
  if (!best || best.score < 0.82) return undefined
  const rival = rest.find((h) => h.ref.name !== best.ref.name)
  return !rival || rival.score < 0.65 ? best : undefined
}

/**
 * As essências de um mesmo nível têm o mesmo desenho em outra cor, e a comparação de desenhos quase não vê
 * a diferença. Entre as mais parecidas vale a de cor mais próxima, se nenhuma outra chegar perto dela.
 */
export function essenceByColor(hits: IconHit<PriceEntry>[], gap: (ref: PriceEntry) => number): IconHit<PriceEntry> | undefined {
  const top = hits[0]
  if (!top || top.score < SAME_ART || top.ref.category !== 'Essences') return undefined
  const [best, ...rest] = hits
    .filter((h) => h.score > top.score - 0.06)
    .map((h) => ({ ...h, gap: gap(h.ref) }))
    .sort((a, b) => a.gap - b.gap)
  // Mais longe que isso no desenho, basta a cor não ser melhor que a da escolhida.
  const near = (h: IconHit<PriceEntry>): boolean => h.score > top.score - 0.03
  if (best.ref.category !== 'Essences' || !near(best) || best.gap > 3.5) return undefined
  return rest.some((h) => near(h) && best.gap > 0.7 * h.gap) ? undefined : { ref: best.ref, score: best.score }
}

/** Ícones mais parecidos com o que está em w × h espaços a partir deste. */
export function rankAt(
  img: Img,
  grid: ItemGrid,
  col: number,
  row: number,
  w: number,
  h: number,
  icons: IconMatcher<PriceEntry>,
  bg = cellLook(img, itemRect(grid, col, row)).bg
): IconHit<PriceEntry>[] {
  const item = itemRect(grid, col, row, w, h)
  const side = Math.max(item.width, item.height)
  const area = { x: item.x + (item.width - side) / 2, y: item.y + (item.height - side) / 2, width: side, height: side }
  return icons.rank(img, { area, item, bg, aspect: w / h, corner: grid.kind === 'ritual' ? grid.cell * 0.28 : 0 })
}

interface Found {
  /** Parecido demais com outro item para escolher. */
  unsure?: boolean
  ref: PriceEntry
  w: number
  h: number
}

/** Item cujo canto de cima à esquerda está neste espaço, testando cada tamanho que cabe. */
function identify(
  img: Img,
  grid: ItemGrid,
  col: number,
  row: number,
  looks: CellLook[][],
  taken: boolean[][],
  icons: IconMatcher<PriceEntry> | null
): Found | null {
  if (!icons) return null
  let best: (Found & { score: number }) | null = null
  let unsure: (Found & { score: number }) | null = null
  for (const [w, h] of SHAPES) {
    if (col + w > grid.cols || row + h > grid.rows) continue
    const cells: CellLook[] = []
    let free = true
    for (let y = row; y < row + h; y++)
      for (let x = col; x < col + w; x++) {
        if (taken[y][x]) free = false
        cells.push(looks[y][x])
      }
    // Um item só tem uma cor de fundo.
    const tints = new Set(cells.flatMap((c) => c.tint ?? []))
    if (!free || tints.size > 1) continue
    const ranked = rankAt(img, grid, col, row, w, h, icons, cells.find((c) => c.bg)?.bg)
    const hits = w === 1 && h === 1 ? pickTier(ranked, () => readTier(img, itemRect(grid, col, row))) : ranked
    const hit = sureHit(hits) ?? clearHit(hits) ?? essenceByColor(hits, (ref) => icons.colorGap(img, itemRect(grid, col, row, w, h), ref))
    if (!hit && ranked[0]?.score >= SAME_ART && ranked[0].score > (unsure?.score ?? 0)) {
      unsure = { ref: ranked[0].ref, w, h, score: ranked[0].score, unsure: true }
    }
    if (hit && (!best || hit.score > best.score)) best = { ref: hit.ref, w, h, score: hit.score }
  }
  return best ?? unsure
}

/** Marca a recompensa mais valiosa, quando há mais de uma com preço. */
export function markBest(report: GridReport): void {
  const priced = report.items.filter((i) => i.exalted !== undefined)
  if (priced.length < 2) return
  priced.reduce((a, b) => (b.exalted! > a.exalted! ? b : a)).best = true
}
