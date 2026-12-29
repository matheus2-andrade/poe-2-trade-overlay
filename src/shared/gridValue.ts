/* Preço de cada item do inventário, do baú e das recompensas (Ritual, Espólios de Guerra), reconhecidos pelo ícone.
 * Mesma regra da aba de moedas: o que não der para ler com segurança fica fora e é avisado. */
import { readGemLevel } from './gemLevel'
import type { IconHit, IconMatcher } from './iconMatch'
import { cellFor, cellLook, itemRect, type CellLook, type ItemGrid } from './itemGrid'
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
  /** Fora da soma: quantidade ilegível, desenho igual ao de outro item, ou gema bruta, que tem o mesmo desenho em todos os níveis. */
  problem?: 'count' | 'item' | 'level'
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
        // O nível da lista é só o primeiro dos iguais: sem ler o numeral, o nome não diz um.
        items.push(hit.ref.category === UNCUT ? { ...item, name: gemKind(item.name), problem: 'level' } : { ...item, problem: 'item' })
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

const UNCUT = 'UncutGems'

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

const gemKind = (name: string): string => name.replace(/ \(Level \d+\)$/, '')

/**
 * As gemas brutas parecidas com o espaço, da melhor para a pior, sem contar a faixa do numeral. Vazio = não é uma.
 * Os rivais dela são ela mesma em outros níveis; qualquer outro item tem que ficar bem longe.
 */
export function rankUncut(
  img: Img,
  grid: ItemGrid,
  col: number,
  row: number,
  icons: IconMatcher<PriceEntry>,
  bg = cellLook(img, itemRect(grid, col, row)).bg
): IconHit<PriceEntry>[] {
  const area = itemRect(grid, col, row)
  const where = { area, item: area, bg, aspect: 1, numeral: true }
  // Poucos primeiro: a comparação com a lista toda é demorada e quase nenhum espaço precisa dela.
  if (!icons.rank(img, where, 3).some((h) => h.ref.category === UNCUT)) return []
  const hits = icons.rank(img, where, 60)
  const [best] = hits
  if (best.ref.category !== UNCUT || best.score < 0.8) return []
  if (best.score < SAME_ART && hits.some((h) => h.ref.category !== UNCUT && h.score > best.score - 0.15)) return []
  return hits
}

/** O desenho diz só o tipo da gema bruta; o nível está no numeral do canto. */
function uncutOf(hits: IconHit<PriceEntry>[], level: number | null): PriceEntry | undefined {
  const kind = gemKind(hits[0].ref.name)
  if (level === null || hits.some((h) => gemKind(h.ref.name) !== kind && h.score > hits[0].score - 0.03)) return undefined
  return hits.find((h) => h.ref.name === `${kind} (Level ${level})`)?.ref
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

/**
 * Par de presságios com o mesmo desenho e outro brilho (Resurgence e Sinistral Erasure valem 6 e 2.500 ex).
 * Só vale quando o desenho e a cor apontam o mesmo, com folga na cor.
 */
export function omenByColor(hits: IconHit<PriceEntry>[], gap: (ref: PriceEntry) => number): IconHit<PriceEntry> | undefined {
  const isOmen = (h: IconHit<PriceEntry>): boolean => h.ref.name.startsWith('Omen of ')
  const [best, ...others] = hits
  if (!best || best.score < 0.86 || !isOmen(best)) return undefined
  const rivals = others.filter((h) => h.ref.name !== best.ref.name && h.score > best.score - 0.2)
  const own = gap(best.ref)
  return own <= 2 && rivals.every((h) => isOmen(h) && best.score - h.score > 0.02 && own < 0.5 * gap(h.ref)) ? best : undefined
}

/** O jogo desenha algumas recompensas do Ritual em cinza e apagadas. */
export function isGray(img: Img, item: Rect, bg: [number, number, number]): boolean {
  const [ri, bi] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const m = 0.1 * Math.min(item.width, item.height)
  let color = 0
  let n = 0
  for (let y = Math.ceil(item.y + m); y < item.y + item.height - m; y += 2) {
    for (let x = Math.ceil(item.x + m); x < item.x + item.width - m; x += 2) {
      const o = (y * img.width + x) * 4
      const c = [img.data[o + ri], img.data[o + 1], img.data[o + bi]]
      // O item é um pouco transparente, então o azul do fundo não conta como cor.
      if (Math.max(c[0], c[1]) < Math.max(bg[0], bg[1]) + 20) continue
      color += Math.abs(c[0] - c[1])
      n++
    }
  }
  return n > 30 && color / n < 3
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
  bg = cellLook(img, itemRect(grid, col, row)).bg,
  gray = false
): IconHit<PriceEntry>[] {
  const item = itemRect(grid, col, row, w, h)
  const side = Math.max(item.width, item.height)
  const area = { x: item.x + (item.width - side) / 2, y: item.y + (item.height - side) / 2, width: side, height: side }
  return icons.rank(img, { area, item, bg, aspect: w / h, corner: grid.kind === 'ritual' ? grid.cell * 0.28 : 0, gray })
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
    const bg = cells.find((c) => c.bg)?.bg
    const ranked = rankAt(img, grid, col, row, w, h, icons, bg)
    // O numeral derruba a nota da gema bruta, às vezes até para fora da lista: sem outro item claro, compara sem ele.
    const gems = w === 1 && h === 1 && (ranked[0]?.ref.category === UNCUT || !sureHit(ranked)) ? rankUncut(img, grid, col, row, icons, bg) : []
    if (gems.length) {
      const level = readGemLevel(img, grid.x + (col + 1) * grid.cell, grid.y + (row + 1) * grid.cell, grid.cell / cellFor(1080))
      const ref = uncutOf(gems, level)
      const found = { ref: ref ?? gems[0].ref, w, h, score: gems[0].score }
      if (!ref) unsure = { ...found, unsure: true }
      else if (!best || found.score > best.score) best = found
      continue
    }
    const hits = w === 1 && h === 1 ? pickTier(ranked, () => readTier(img, itemRect(grid, col, row))) : ranked
    const rect = itemRect(grid, col, row, w, h)
    const gap = (ref: PriceEntry): number => icons.colorGap(img, rect, ref)
    const hit =
      sureHit(hits) ??
      clearHit(hits) ??
      essenceByColor(hits, gap) ??
      omenByColor(hits, gap) ??
      (grid.kind === 'ritual' && w * h > 1 && bg && isGray(img, rect, bg)
        ? sureHit(rankAt(img, grid, col, row, w, h, icons, bg, true))
        : undefined)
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
