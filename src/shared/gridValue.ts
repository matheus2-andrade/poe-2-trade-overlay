/* Preço de cada item do inventário, do baú e das recompensas (Ritual, Espólios de Guerra), reconhecidos pelo ícone.
 * Mesma regra da aba de moedas: o que não der para ler com segurança fica fora e é avisado. */
import { readGemLevel } from './gemLevel'
import type { IconArea, IconHit, IconMatcher } from './iconMatch'
import { cellFor, cellLook, isFramed, itemRect, type CellLook, type ItemGrid } from './itemGrid'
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
  /** Com `problem`: o menor valor possível em Exalted, entre os itens que este pode ser. */
  least?: number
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
const NUMBERED = /^(Currency|Essences|Runes|Ritual|Abyss|Delirium)$/
/** Abaixo disso não há número no canto; um número sujo ou cortado dá mais que isso. */
const NO_NUMBER = 0.55

function countOf(img: Img, slot: Rect, category: string): number | null {
  if (SINGLE.test(category)) return 1
  const read = readCount(countPatch(img, slot))
  // O lucro por mapa subtrai quantidades: uma arredondada em milhares inventaria ganho ou perda.
  if (read.approx) return null
  if (read.value !== null) return read.value
  if (NUMBERED.test(category)) return null
  // O convite do Kulemak tem um brilho no canto que lembra um algarismo, só que mais apagado.
  return read.score < NO_NUMBER || (category === 'Fragments' && read.blank) ? 1 : null
}

/** Os mesmos espaços um pouco para os lados: a grade pode ficar um ou dois pixels fora do lugar. */
function nudged(r: Rect, grid: ItemGrid): Rect[] {
  const px = grid.cell / cellFor(1080)
  const steps = [-2, -1, 0, 1, 2]
  return steps.flatMap((y) => steps.map((x) => ({ ...r, x: r.x + x * px, y: r.y + y * px }))).filter((n) => n.x !== r.x || n.y !== r.y)
}

/** Número que só aparece inteiro com o espaço um pouco para o lado; vale se todas as leituras derem o mesmo. */
function nudgedCount(img: Img, slot: Rect, grid: ItemGrid): number | null {
  const reads = nudged(slot, grid).map((r) => readCount(countPatch(img, r))).filter((r) => r.value !== null)
  return reads.length > 1 && reads.every((r) => !r.approx && r.value === reads[0].value) ? reads[0].value : null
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

/** O selo da recompensa adiada fica em cima do numeral: não ver nenhum ali não prova que o orbe é o comum. */
function tierOf(img: Img, slot: Rect, framed: boolean): 1 | 2 | 3 | null {
  const tier = readTier(img, slot)
  return framed && tier === 1 ? null : tier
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
      const priceOf = (ref: PriceEntry): number => (findPrice(prices.index, ref.name) ?? ref).exalted
      if (hit.unsure) {
        // Quantidade ilegível conta como 1: o valor é o mínimo.
        const some = countOf(img, itemRect(grid, col, row), hit.ref.category) ?? 1
        item.least = some * Math.min(...(hit.like?.length ? hit.like : [hit.ref]).map(priceOf))
        // O nível da lista é só o primeiro dos iguais: sem ler o numeral, o nome não diz um.
        items.push(hit.ref.category === UNCUT ? { ...item, name: gemKind(item.name), problem: 'level' } : { ...item, problem: 'item' })
        continue
      }
      const slot = itemRect(grid, col, row)
      const count = countOf(img, slot, hit.ref.category) ?? nudgedCount(img, slot, grid)
      if (count === null) {
        item.problem = 'count'
        item.least = priceOf(hit.ref)
      } else {
        item.count = count
        item.exalted = count * priceOf(hit.ref)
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

/** Até esta distância da melhor nota, um item ainda pode ser o do espaço. */
const NEAR_ART = 0.08

/**
 * Número de quatro algarismos, numeral ou enfeite por cima do ícone baixam a nota do item certo
 * para perto de 0,83. Ainda vale quando nenhum outro item chega perto (errados ficam até 0,6).
 */
function clearHit(hits: IconHit<PriceEntry>[], framedGear = false): IconHit<PriceEntry> | undefined {
  const [best, ...rest] = hits
  if (!best || best.score < 0.82) return undefined
  const rival = rest.find((h) => h.ref.name !== best.ref.name)
  // Sem a parte coberta pela moldura todas as notas sobem um pouco, e os engastes cobrem mais um tanto do certo.
  if (framedGear && best.score >= 0.86 && (!rival || best.score - rival.score > 0.17)) return best
  return !rival || rival.score < 0.65 ? best : undefined
}

const AROUND = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => [x, y])).filter(([x, y]) => x || y)

/** Abaixo disso o desenho não é de nenhum item da tabela, e mexer no encaixe não ajuda. */
const MIN_NUDGE = 0.72

/**
 * Itens de desenho parecido (Preserved Rib e Gnawed Rib) empatam quando a grade fica um pixel fora do lugar.
 * Procura em volta onde o mais parecido (`like`) encaixa melhor e só então escolhe.
 */
function nudgedHit(
  img: Img,
  rect: Rect,
  grid: ItemGrid,
  icons: IconMatcher<PriceEntry>,
  like: PriceEntry,
  bg?: CellLook['bg'],
  framed?: IconArea['framed']
): IconHit<PriceEntry> | undefined {
  const px = grid.cell / cellFor(1080)
  const corner = grid.kind === 'ritual' ? grid.cell * 0.28 : 0
  const areaOf = (r: Rect): IconArea => ({ area: r, item: r, bg, aspect: 1, corner, framed })
  let at = rect
  let score = 0
  // Dois passos de um pixel, cada um para o lado que mais melhora.
  for (let step = 0; step < 2; step++) {
    const from = at
    for (const [x, y] of AROUND) {
      const r = { ...from, x: from.x + x * px, y: from.y + y * px }
      const s = icons.scoreOf(img, areaOf(r), like)
      if (s > score) [score, at] = [s, r]
    }
    if (at === from) break
  }
  const hits = icons.rank(img, areaOf(at))
  const hit = sureHit(hits) ?? omenByColor(hits, (ref) => icons.colorGap(img, at, ref, framed))
  return hit && !TIERED.test(hit.ref.name) && hit.ref.category !== UNCUT ? hit : undefined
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

const COLORED = /^(Essences|Delirium)$/

/**
 * As essências de um mesmo nível têm o mesmo desenho em outra cor, assim como os líquidos do Delirium, e a comparação de desenhos quase não vê
 * a diferença. Entre as mais parecidas vale a de cor mais próxima, se nenhuma outra chegar perto dela.
 */
export function pickByColor(hits: IconHit<PriceEntry>[], gap: (ref: PriceEntry) => number): IconHit<PriceEntry> | undefined {
  const top = hits[0]
  if (!top || top.score < SAME_ART || !COLORED.test(top.ref.category)) return undefined
  const [best, ...rest] = hits
    .filter((h) => h.score > top.score - 0.06)
    .map((h) => ({ ...h, gap: gap(h.ref) }))
    .sort((a, b) => a.gap - b.gap)
  // Mais longe que isso no desenho, basta a cor não ser melhor que a da escolhida.
  const near = (h: IconHit<PriceEntry>): boolean => h.score > top.score - 0.03
  if (best.ref.category !== top.ref.category || !near(best) || best.gap > 3.5) return undefined
  return rest.some((h) => near(h) && best.gap > 0.7 * h.gap) ? undefined : { ref: best.ref, score: best.score }
}

/**
 * Par de presságios com o mesmo desenho e outro brilho (Resurgence e Sinistral Erasure valem 6 e 2.500 ex).
 * Só vale quando o desenho e a cor apontam o mesmo, com folga na cor. Dos que o desenho já separa sozinho, a cor não precisa.
 */
export function omenByColor(hits: IconHit<PriceEntry>[], gap: (ref: PriceEntry) => number): IconHit<PriceEntry> | undefined {
  const isOmen = (h: IconHit<PriceEntry>): boolean => h.ref.name.startsWith('Omen of ')
  const [best, ...others] = hits
  if (!best || best.score < 0.86 || !isOmen(best)) return undefined
  const rivals = others.filter((h) => h.ref.name !== best.ref.name && h.score > best.score - 0.2)
  const own = gap(best.ref)
  const apart = (h: IconHit<PriceEntry>): boolean => !!sureHit([{ ...best, score: Math.max(best.score, 0.9) }, h]) && best.score - h.score > 0.08
  return own <= 3 && rivals.every((h) => isOmen(h) && (apart(h) || (best.score - h.score > 0.02 && own < 0.5 * gap(h.ref)))) ? best : undefined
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
  gray = false,
  framed = false
): IconHit<PriceEntry>[] {
  const item = itemRect(grid, col, row, w, h)
  const side = Math.max(item.width, item.height)
  const area = { x: item.x + (item.width - side) / 2, y: item.y + (item.height - side) / 2, width: side, height: side }
  return icons.rank(img, { area, item, bg, aspect: w / h, corner: grid.kind === 'ritual' ? grid.cell * 0.28 : 0, gray, framed: framed ? [w, h] : undefined })
}

interface Found {
  /** Parecido demais com outro item para escolher. */
  unsure?: boolean
  /** Em dúvida: os itens que podem ser este. */
  like?: PriceEntry[]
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
  // Do menor para o maior: duas recompensas adiadas encostadas também fecham uma moldura em volta das duas.
  const frame = grid.kind === 'ritual' ? SHAPES.findLast(([w, h]) => col + w <= grid.cols && row + h <= grid.rows && isFramed(img, grid, col, row, w, h)) : undefined
  for (const [w, h] of SHAPES) {
    if (col + w > grid.cols || row + h > grid.rows) continue
    if (frame && (w !== frame[0] || h !== frame[1])) continue
    const cells: CellLook[] = []
    let free = true
    for (let y = row; y < row + h; y++)
      for (let x = col; x < col + w; x++) {
        if (taken[y][x]) free = false
        cells.push(looks[y][x])
      }
    // Um item só tem uma cor de fundo.
    const tints = new Set(cells.flatMap((c) => c.tint ?? []))
    if (!free || (tints.size > 1 && !frame)) continue
    // O dourado da moldura passa por fundo vermelho: vale o azul.
    const bg = (frame ? cells.find((c) => c.tint === 'blue') : cells.find((c) => c.bg))?.bg
    const ranked = rankAt(img, grid, col, row, w, h, icons, bg, false, !!frame)
    // O numeral derruba a nota da gema bruta, às vezes até para fora da lista: sem outro item claro, compara sem ele.
    const gems = w === 1 && h === 1 && (ranked[0]?.ref.category === UNCUT || !sureHit(ranked)) ? rankUncut(img, grid, col, row, icons, bg) : []
    if (gems.length) {
      const level = readGemLevel(img, grid.x + (col + 1) * grid.cell, grid.y + (row + 1) * grid.cell, grid.cell / cellFor(1080))
      const ref = uncutOf(gems, level)
      const found = { ref: ref ?? gems[0].ref, w, h, score: gems[0].score }
      if (!ref) unsure = { ...found, unsure: true, like: gems.filter((g) => g.score > gems[0].score - NEAR_ART).map((g) => g.ref) }
      else if (!best || found.score > best.score) best = found
      continue
    }
    const hits = w === 1 && h === 1 ? pickTier(ranked, () => tierOf(img, itemRect(grid, col, row), !!frame)) : ranked
    const rect = itemRect(grid, col, row, w, h)
    const gap = (ref: PriceEntry): number => icons.colorGap(img, rect, ref, frame)
    const hit =
      sureHit(hits) ??
      clearHit(hits, !!frame && w * h > 1) ??
      pickByColor(hits, gap) ??
      omenByColor(hits, gap) ??
      (w * h === 1 && ranked[0]?.score >= MIN_NUDGE && hits.length ? nudgedHit(img, rect, grid, icons, ranked[0].ref, bg, frame) : undefined) ??
      (grid.kind === 'ritual' && w * h > 1 && bg && isGray(img, rect, bg)
        ? sureHit(rankAt(img, grid, col, row, w, h, icons, bg, true, !!frame))
        : undefined)
    if (!hit && ranked[0]?.score >= (frame ? 0.86 : SAME_ART) && ranked[0].score > (unsure?.score ?? 0)) {
      unsure = { ref: ranked[0].ref, w, h, score: ranked[0].score, unsure: true, like: ranked.filter((r) => r.score > ranked[0].score - NEAR_ART).map((r) => r.ref) }
    }
    if (hit && (!best || hit.score > best.score)) best = { ref: hit.ref, w, h, score: hit.score }
  }
  return best ?? unsure
}

/** Falta o preço de alguma recompensa: não reconhecida, ou com a quantidade ou o tipo em dúvida. */
const isMissing = (report: GridReport): boolean => report.unknownCells > 0 || !report.items.length || report.items.some((i) => i.problem)

/** Um preço médio até esta parte do maior ainda pode ser o melhor: um único bem rolado passa fácil da média. */
const NEAR_BEST = 0.5

/**
 * Marca a recompensa mais valiosa, quando há mais de uma com preço. Faltando o preço de alguma, ninguém ganha a estrela:
 * a sem preço pode ser a melhor (um presságio de 3.000 ex já ficou sem etiqueta ao lado de um de 9 ex com ★).
 * O mesmo se a mais cara, ou uma perto dela, for um único ou uma tábua: a média pode ser muitas vezes o valor deste
 * (a Aposta de Ventor tem média de 3 caos, e uma comum sai por 8 ex) ou bem menos que ele.
 */
export function markBest(report: GridReport): void {
  const priced = report.items.filter((i) => i.exalted !== undefined)
  if (priced.length < 2 || isMissing(report)) return
  const top = priced.reduce((a, b) => (b.exalted! > a.exalted! ? b : a))
  if (!priced.some((i) => i.average && i.exalted! >= NEAR_BEST * top.exalted!)) top.best = true
}

/** Aviso embaixo das recompensas quando algum preço falta, é o mínimo (+) ou só uma média (~). */
export function rewardNote(report: GridReport, key: string): { title: string; note: string } | null {
  const average = report.items.some((i) => i.average && !i.problem)
  if (isMissing(report)) {
    if (!report.items.length) return { title: 'Nenhuma recompensa com preço de tabela', note: `Confira com ${key} as que estão sem preço` }
    const least = report.items.some((i) => i.problem)
    const doubts = [report.unknownCells ? 'sem preço' : '', least ? 'com +' : '', average ? 'com ~' : ''].filter(Boolean)
    const list = doubts.length > 1 ? `${doubts.slice(0, -1).join(', ')} ou ${doubts[doubts.length - 1]}` : doubts[0]
    return {
      title: report.unknownCells ? 'Tem recompensa sem preço de tabela' : 'O + é o valor mínimo: pode valer bem mais',
      note: `Sem ★: confira com ${key} as que estão ${list}`
    }
  }
  return average ? { title: 'O ~ é só o preço médio do item', note: `Depende dos atributos: confira com ${key}` } : null
}
