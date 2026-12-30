/* Acha no print as grades de itens do jogo (inventário, recompensas do Ritual e janelas de 12×12,
 * como os Espólios de Guerra e as abas comuns do baú) e separa os espaços ocupados. Como em stashTab.ts, só aritmética de pixels. */
import type { Img, Rect } from './stashTab'

/** Lado de um espaço, linha incluída, numa tela de 1080 de altura. A interface cresce com a altura. */
const CELL_1080 = 52.67
export const cellFor = (screenHeight: number): number => (CELL_1080 * screenHeight) / 1080

const COLS = 12
/** `window`: 12×12, a grade dos Espólios de Guerra e das abas comuns do baú. */
export type GridKind = 'inventory' | 'ritual' | 'window'
const ROWS: Record<GridKind, number> = { window: 12, ritual: 10, inventory: 5 }

export interface ItemGrid {
  kind: GridKind
  /** Canto da grade, em pixels do print. */
  x: number
  y: number
  cell: number
  cols: number
  rows: number
}

/** Quanto a linha da grade é mais clara que os dois lados dela. */
const MIN_CONTRAST = 9
/**
 * Parte de todas as linhas da grade que precisa aparecer. Inventário lotado dá cerca de 0,7, porque
 * os itens cobrem as linhas; telas sem grade não passam de 0,4.
 */
const MIN_SCORE = 0.45
/** Uma linha "existe" quando aparece ao menos nesta parte; quase todas têm que existir. */
const MIN_LINE = 0.25
const MIN_LINES = 0.8

/**
 * A linha é dourada; o menor entre vermelho e verde some com o fundo azul, verde ou vermelho dos itens.
 * Somas acumuladas dos pixels de linha: `v` ao longo das colunas (linhas verticais) e `h` ao longo
 * das linhas (linhas horizontais). Cada pixel de linha é alargado em 1 para tolerar arredondamento.
 */
function lineSums(img: Img, cell: number): { v: Uint16Array; h: Uint16Array } {
  const { data, width, height } = img
  const r = img.order === 'rgba' ? 0 : 2
  const d = Math.max(2, Math.round((cell * 4) / 52.6))
  const lum = new Uint8Array(width * height)
  for (let i = 0, o = 0; i < lum.length; i++, o += 4) lum[i] = Math.min(data[o + r], data[o + 1])
  const isLine = (i: number, step: number): boolean => {
    const c = lum[i]
    return c < 130 && c - lum[i - step] >= MIN_CONTRAST && c - lum[i + step] >= MIN_CONTRAST
  }
  const v = new Uint16Array(width * (height + 1))
  const h = new Uint16Array((width + 1) * height)
  for (let y = 0; y < height; y++) {
    let run = 0
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      let on = 0
      if (x > d && x < width - d - 1 && (isLine(i, d) || isLine(i - 1, d) || isLine(i + 1, d))) on = 1
      v[i + width] = v[i] + on
      on = 0
      if (y > d && y < height - d - 1 && (isLine(i, d * width) || isLine(i - width, d * width) || isLine(i + width, d * width))) on = 1
      run += on
      h[y * (width + 1) + x + 1] = run
    }
  }
  return { v, h }
}

interface Lines {
  v: Uint16Array
  h: Uint16Array
  width: number
  height: number
}

/** Quanto aparece de cada linha da grade; `k` de -1 a cols/rows + 1 olha também uma linha para fora. */
function lineShare({ v, h, width, height }: Lines, g: Lattice, axis: 'v' | 'h', k: number): number {
  const vertical = axis === 'v'
  const at = Math.round((vertical ? g.x : g.y) + k * g.cell)
  const a = Math.max(0, Math.round(vertical ? g.y : g.x))
  const b = Math.min(vertical ? height : width, Math.round((vertical ? g.y : g.x) + (vertical ? g.rows : g.cols) * g.cell))
  let best = 0
  for (let p = at - 1; p <= at + 1; p++) {
    if (p < 0 || p >= (vertical ? width : height)) continue
    const on = vertical ? v[b * width + p] - v[a * width + p] : h[p * (width + 1) + b] - h[p * (width + 1) + a]
    best = Math.max(best, on / (b - a))
  }
  return best
}

/** Grades de 12 colunas do print. `cell` vem da altura da tela (cellFor). */
export function findItemGrids(img: Img, cell: number): ItemGrid[] {
  const lines: Lines = { ...lineSums(img, cell), width: img.width, height: img.height }
  // A escala da interface pode fugir um pouco da conta; as outras só são tentadas se a exata falhar.
  for (const k of [1, 0.99, 1.01]) {
    const grids = findAt(lines, cell * k)
    if (grids.length) return grids
  }
  return []
}

interface Fit {
  kind: GridKind
  x: number
  y: number
  score: number
}

/**
 * Encaixa a grade inteira em cada ponto do print. Olhar a grade
 * toda, e não espaço por espaço, é o que funciona com o inventário lotado: lá quase nenhum espaço
 * tem as quatro linhas à vista.
 */
function fitsOf({ v, h, width, height }: Lines, cell: number, kind: GridKind): Fit[] {
  const rows = ROWS[kind]
  const w = Math.round(COLS * cell)
  const tall = Math.round(rows * cell)
  const dx = Array.from({ length: COLS + 1 }, (_, k) => Math.round(k * cell))
  const dy = Array.from({ length: rows + 1 }, (_, k) => Math.round(k * cell))
  const near = 6
  const fits: Fit[] = []
  for (let y = 0; y + tall < height; y++) {
    for (let x = 0; x + w < width; x++) {
      let vert = 0
      for (const d of dx) vert += v[(y + tall) * width + x + d] - v[y * width + x + d]
      vert /= dx.length * tall
      if (vert < MIN_SCORE) continue
      let horz = 0
      for (const d of dy) horz += h[(y + d) * (width + 1) + x + w] - h[(y + d) * (width + 1) + x]
      horz /= dy.length * w
      if (horz < MIN_SCORE) continue
      const score = vert + horz
      const i = fits.findIndex((f) => Math.abs(f.x - x) <= near && Math.abs(f.y - y) <= near)
      if (i < 0) fits.push({ kind, x, y, score })
      else if (score > fits[i].score) fits[i] = { kind, x, y, score }
    }
  }
  return fits
}

/** Os melhores encaixes que não se sobrepõem, disputados entre os tipos de grade. */
function findAt(lines: Lines, cell: number): ItemGrid[] {
  const { v, h, width, height } = lines
  const kinds = Object.keys(ROWS) as GridKind[]
  const fits = kinds.flatMap((k) => fitsOf(lines, cell, k)).sort((a, b) => b.score - a.score)
  const out: ItemGrid[] = []
  const area = (g: Lattice): Rect => ({ x: g.x, y: g.y, width: g.cols * g.cell, height: g.rows * g.cell })
  for (const { kind, x, y } of fits) {
    const g: Lattice = { x, y, cell, cols: COLS, rows: ROWS[kind] }
    // O mesmo lugar deslocado de uma ou mais colunas também encaixa em parte; vale só o melhor.
    if (out.some((o) => overlap(area(o), area(g)) > cell * cell) || !isWhole(lines, g)) continue
    out.push({ kind, ...align(align(g, v, h, width, height, 3), v, h, width, height, 2) })
  }
  return out
}

/** Quase todas as linhas existem e a grade termina ali (a de 12×12 continua para fora de um encaixe de 10 ou 5 linhas). */
function isWhole(lines: Lines, g: Lattice): boolean {
  for (const [axis, n] of [['v', g.cols], ['h', g.rows]] as const) {
    const shares = Array.from({ length: n + 1 }, (_, k) => lineShare(lines, g, axis, k))
    if (shares.filter((s) => s >= MIN_LINE).length < MIN_LINES * shares.length) return false
    const mean = shares.reduce((t, s) => t + s, 0) / shares.length
    if (Math.max(lineShare(lines, g, axis, -1), lineShare(lines, g, axis, n + 1)) > 0.8 * mean) return false
  }
  return true
}

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return w > 0 && h > 0 ? w * h : 0
}

type Lattice = Omit<ItemGrid, 'kind'>

/** Ajuste final: cada linha da grade no seu melhor ponto e uma reta por todas elas. */
function align(g: Lattice, v: Uint16Array, h: Uint16Array, width: number, height: number, reach: number): Lattice {
  const pts: { k: number; at: number; axis: 0 | 1; w: number }[] = []
  for (const axis of [0, 1] as const) {
    const [n, start, from, to] = axis === 0
      ? [g.cols, g.x, g.y, g.y + g.rows * g.cell]
      : [g.rows, g.y, g.x, g.x + g.cols * g.cell]
    const a = Math.max(0, Math.round(from))
    const b = Math.min(axis === 0 ? height : width, Math.round(to))
    for (let k = 0; k <= n; k++) {
      const mid = Math.round(start + k * g.cell)
      let top = 0
      let sum = 0
      let hits = 0
      for (let p = Math.max(0, mid - reach); p <= Math.min((axis === 0 ? width : height) - 1, mid + reach); p++) {
        const on = axis === 0 ? v[b * width + p] - v[a * width + p] : h[p * (width + 1) + b] - h[p * (width + 1) + a]
        if (on > top * 1.1) [top, sum, hits] = [on, 0, 0]
        if (on >= top * 0.9) [sum, hits] = [sum + p, hits + 1]
      }
      if (top >= 0.4 * (b - a)) pts.push({ k, at: sum / hits, axis, w: top / (b - a) })
    }
  }
  const stat = ([0, 1] as const).map((axis) => {
    const own = pts.filter((p) => p.axis === axis)
    const w = own.reduce((t, p) => t + p.w, 0)
    return { own, k: own.reduce((t, p) => t + p.k * p.w, 0) / w, at: own.reduce((t, p) => t + p.at * p.w, 0) / w }
  })
  if (stat.some((s) => s.own.length < 3)) return g
  let num = 0
  let den = 0
  for (const s of stat)
    for (const p of s.own) {
      num += p.w * (p.k - s.k) * (p.at - s.at)
      den += p.w * (p.k - s.k) ** 2
    }
  const cell = num / den
  return { ...g, cell, x: stat[0].at - stat[0].k * cell, y: stat[1].at - stat[1].k * cell }
}

/**
 * As abas comuns do baú também são 12×12, mas ficam encostadas na esquerda da tela; a janela de
 * escolher uma recompensa (Espólios de Guerra) abre no meio. Numa se soma tudo, na outra só um item é levado.
 */
export const isRewardGrid = (g: ItemGrid): boolean => g.kind === 'ritual' || (g.kind === 'window' && g.x > 3 * g.cell)

/** Área de um item de w × h espaços, sem as linhas de fora. */
export function itemRect(g: ItemGrid, col: number, row: number, w = 1, h = 1): Rect {
  const line = g.cell * 0.035
  return { x: g.x + col * g.cell + line, y: g.y + row * g.cell + line, width: w * g.cell - line, height: h * g.cell - line }
}

export type Tint = 'blue' | 'green' | 'red'
export interface CellLook {
  filled: boolean
  /** Cor de fundo (BGR do print já convertido para RGB), quando dá para ver. */
  bg?: [number, number, number]
  tint?: Tint
}

/**
 * Espaço vazio é cinza ou preto. Ocupado tem fundo azul; verde com o mouse em cima; vermelho
 * quando o personagem não pode usar o item.
 */
export function cellLook(img: Img, r: Rect): CellLook {
  const [ri, bi] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const edge = 0.14 * r.width
  const sums = { blue: [0, 0, 0, 0], green: [0, 0, 0, 0], red: [0, 0, 0, 0] }
  let plain = 0
  let n = 0
  for (let y = Math.ceil(r.y + 2); y < r.y + r.height - 2; y++) {
    if (y < 0 || y >= img.height) continue
    for (let x = Math.ceil(r.x + 2); x < r.x + r.width - 2; x++) {
      if (x < 0 || x >= img.width) continue
      if (x > r.x + edge && x < r.x + r.width - edge && y > r.y + edge && y < r.y + r.height - edge) continue
      const o = (y * img.width + x) * 4
      const c = [img.data[o + ri], img.data[o + 1], img.data[o + bi]]
      const max = Math.max(...c)
      n++
      if (max < 45 && max - Math.min(...c) < 10) plain++
      if (max > 100) continue
      const [k, tint] = c[2] === max ? [2, 'blue' as const] : c[1] === max ? [1, 'green' as const] : [0, 'red' as const]
      const others = Math.max(c[(k + 1) % 3], c[(k + 2) % 3])
      if (max - others < 14 || others > 45) continue
      const s = sums[tint]
      s[3]++
      for (let i = 0; i < 3; i++) s[i] += c[i]
    }
  }
  if (!n) return { filled: false }
  const [tint, s] = (Object.entries(sums) as [Tint, number[]][]).sort((a, b) => b[1][3] - a[1][3])[0]
  if (s[3] / n > 0.25) return { filled: true, tint, bg: [s[0] / s[3], s[1] / s[3], s[2] / s[3]] }
  return { filled: plain / n < 0.6 }
}

/** Quanto da moldura precisa aparecer em cada lado; desenho ou enfeite no canto não chega perto. */
const MIN_FRAME = 0.85

/**
 * O jogo põe uma moldura dourada em volta de cada recompensa adiada do Ritual (vermelha, quando ela vai sumir).
 * Os quatro lados têm que aparecer, então isto também diz o tamanho do item.
 */
export function isFramed(img: Img, g: ItemGrid, col: number, row: number, w: number, h: number): boolean {
  const [ri, bi] = img.order === 'rgba' ? [0, 2] : [2, 0]
  const r = itemRect(g, col, row, w, h)
  const reach = Math.max(3, Math.round(g.cell * 0.1))
  const bright = (x: number, y: number): boolean => {
    const o = (Math.round(y) * img.width + Math.round(x)) * 4
    const [red, green, blue] = [img.data[o + ri], img.data[o + 1], img.data[o + bi]]
    return red > 100 && red >= green && red > 1.4 * blue
  }
  const side = (length: number, at: (along: number, deep: number) => [number, number]): boolean => {
    let on = 0
    let n = 0
    for (let a = reach; a < length - reach; a++, n++) {
      for (let d = 0; d < reach; d++) {
        if (!bright(...at(a, d))) continue
        on++
        break
      }
    }
    return on >= MIN_FRAME * n
  }
  const [right, bottom] = [r.x + r.width - 1, r.y + r.height - 1]
  return (
    side(r.height, (a, d) => [r.x + d, r.y + a]) &&
    side(r.height, (a, d) => [right - d, r.y + a]) &&
    side(r.width, (a, d) => [r.x + a, r.y + d]) &&
    side(r.width, (a, d) => [r.x + a, bottom - d])
  )
}
