/* Acha no print as grades de itens do jogo (inventário e recompensas do Ritual) e separa os
 * espaços ocupados. Como em stashTab.ts, só aritmética de pixels. */
import type { Img, Rect } from './stashTab'

/** Lado de um espaço, linha incluída, numa tela de 1080 de altura. A interface cresce com a altura. */
const CELL_1080 = 52.6
export const cellFor = (screenHeight: number): number => (CELL_1080 * screenHeight) / 1080

const COLS = 12
export type GridKind = 'inventory' | 'ritual'
const kindOf = (rows: number): GridKind | null => (rows === 5 ? 'inventory' : rows === 10 ? 'ritual' : null)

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
/** Parte de cada lado do espaço em que a linha precisa aparecer. */
const MIN_EDGE = 0.55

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

/** Grades de 12 colunas do print. `cell` vem da altura da tela (cellFor). */
export function findItemGrids(img: Img, cell: number): ItemGrid[] {
  const { width, height } = img
  const { v, h } = lineSums(img, cell)
  const a = Math.round(cell * 0.12)
  const len = Math.round(cell * 0.76)
  const c = Math.round(cell)

  /** O pior dos quatro lados do espaço que começa em (x, y): 1 = linha inteira. */
  const cellness = (x: number, y: number): number => {
    if (x < 0 || y < 0 || x + c >= width || y + c >= height) return 0
    const vert = (px: number): number => v[(y + a + len) * width + px] - v[(y + a) * width + px]
    const horz = (py: number): number => h[py * (width + 1) + x + a + len] - h[py * (width + 1) + x + a]
    const top = horz(y)
    if (top < MIN_EDGE * len) return 0
    return Math.min(top, horz(y + c), vert(x), vert(x + c)) / len
  }
  /** Melhor posição em volta do ponto esperado. */
  const snap = (x: number, y: number): { x: number; y: number; score: number } => {
    let best = { x, y, score: 0 }
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const score = cellness(x + dx, y + dy) - 0.01 * (Math.abs(dx) + Math.abs(dy))
        if (score > best.score) best = { x: x + dx, y: y + dy, score }
      }
    return best
  }

  const used = new Uint8Array(width * height)
  const grids: ItemGrid[] = []
  for (let y0 = 0; y0 + c < height; y0++) {
    for (let x0 = 0; x0 + c < width; x0++) {
      if (used[y0 * width + x0] || cellness(x0, y0) < 0.75) continue
      // Segue de espaço em espaço enquanto houver linhas em volta.
      const found = new Map<string, { i: number; j: number; x: number; y: number }>()
      const first = snap(x0, y0)
      const queue = [{ i: 0, j: 0, x: first.x, y: first.y }]
      found.set('0,0', queue[0])
      while (queue.length) {
        const p = queue.pop()!
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const i = p.i + di
          const j = p.j + dj
          const key = `${i},${j}`
          if (found.has(key) || Math.abs(i) > 30 || Math.abs(j) > 30) continue
          const s = snap(Math.round(p.x + di * cell), Math.round(p.y + dj * cell))
          if (s.score < MIN_EDGE) continue
          const next = { i, j, x: s.x, y: s.y }
          found.set(key, next)
          queue.push(next)
        }
      }
      const cells = [...found.values()]
      for (const p of cells)
        for (let y = Math.max(0, p.y - 3); y <= Math.min(height - 1, p.y + 3); y++)
          used.fill(1, y * width + Math.max(0, p.x - 3), y * width + Math.min(width, p.x + 4))
      const g = fitGrid(cells, cell, (box) => extend(box, v, h, width, height))
      if (g && !grids.some((o) => Math.abs(o.x - g.x) < cell && Math.abs(o.y - g.y) < cell)) grids.push(g)
    }
  }
  return grids
}

type Lattice = Omit<ItemGrid, 'kind'>

/**
 * Itens grandes cobrem as linhas dos próprios espaços, então a busca espaço a espaço para neles.
 * Aqui a grade cresce por coluna ou linha inteira, enquanto a próxima linha dela existir no print.
 */
function extend(g: Lattice, v: Uint16Array, h: Uint16Array, width: number, height: number): Lattice {
  const share = (at: number, from: number, to: number, vertical: boolean): number => {
    const a = Math.round(from)
    const b = Math.round(to)
    const limit = vertical ? [width, height] : [height, width]
    let best = 0
    for (let p = Math.round(at) - 2; p <= Math.round(at) + 2; p++) {
      if (p < 0 || p >= limit[0] || a < 0 || b > limit[1]) continue
      const on = vertical ? v[b * width + p] - v[a * width + p] : h[p * (width + 1) + b] - h[p * (width + 1) + a]
      best = Math.max(best, on / (b - a))
    }
    return best
  }
  /** Linha vertical (ou horizontal) número `k` da grade, contando da primeira. */
  const vLine = (o: Lattice, k: number): number => share(o.x + k * o.cell, o.y, o.y + o.rows * o.cell, true)
  const hLine = (o: Lattice, k: number): number => share(o.y + k * o.cell, o.x, o.x + o.cols * o.cell, false)
  const mean = (n: number, f: (k: number) => number): number => Array.from({ length: n }, (_, k) => f(k)).reduce((t, x) => t + x, 0) / n
  const out = { ...g }
  const left = (): void => void ((out.x -= out.cell), out.cols++)
  const up = (): void => void ((out.y -= out.cell), out.rows++)
  while (out.cols <= COLS && out.rows <= COLS) {
    if (vLine(out, -1) >= MIN_EDGE) left()
    else if (vLine(out, out.cols + 1) >= MIN_EDGE) out.cols++
    else if (hLine(out, -1) >= MIN_EDGE) up()
    else if (hLine(out, out.rows + 1) >= MIN_EDGE) out.rows++
    else break
  }
  // A borda de fora pode se misturar com a moldura da janela. Se só falta uma coluna (ou linha),
  // ela fica do lado onde as linhas que a atravessam continuam.
  if (out.cols === COLS - 1) {
    const across = (x: number): number =>
      mean(out.rows + 1, (k) => share(out.y + k * out.cell, x + 0.1 * out.cell, x + 0.9 * out.cell, false))
    const l = across(out.x - out.cell) + vLine(out, -1)
    const r = across(out.x + out.cols * out.cell) + vLine(out, out.cols + 1)
    if (Math.max(l, r) >= MIN_EDGE) {
      if (l > r) left()
      else out.cols++
    }
  }
  if (kindOf(out.rows + 1)) {
    const across = (y: number): number =>
      mean(out.cols + 1, (k) => share(out.x + k * out.cell, y + 0.1 * out.cell, y + 0.9 * out.cell, true))
    const u = across(out.y - out.cell) + hLine(out, -1)
    const d = across(out.y + out.rows * out.cell) + hLine(out, out.rows + 1)
    if (Math.max(u, d) >= MIN_EDGE) {
      if (u > d) up()
      else out.rows++
    }
  }
  return align(align(out, v, h, width, height, 4), v, h, width, height, 2)
}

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

function fitGrid(
  cells: { i: number; j: number; x: number; y: number }[],
  cell: number,
  grow: (g: Lattice) => Lattice
): ItemGrid | null {
  if (cells.length < 6) return null
  const i0 = Math.min(...cells.map((p) => p.i))
  const j0 = Math.min(...cells.map((p) => p.j))
  const cols = Math.max(...cells.map((p) => p.i)) - i0 + 1
  const rows = Math.max(...cells.map((p) => p.j)) - j0 + 1
  // Mínimos quadrados: o lado do espaço quase nunca é um número inteiro de pixels.
  const n = cells.length
  const mi = cells.reduce((t, p) => t + p.i, 0) / n
  const mj = cells.reduce((t, p) => t + p.j, 0) / n
  const mx = cells.reduce((t, p) => t + p.x, 0) / n
  const my = cells.reduce((t, p) => t + p.y, 0) / n
  let num = 0
  let den = 0
  for (const p of cells) {
    num += (p.i - mi) * (p.x - mx) + (p.j - mj) * (p.y - my)
    den += (p.i - mi) ** 2 + (p.j - mj) ** 2
  }
  const k = den ? num / den : cell
  if (Math.abs(k / cell - 1) > 0.04) return null
  const g = grow({ x: mx - (mi - i0) * k, y: my - (mj - j0) * k, cell: k, cols, rows })
  const kind = kindOf(g.rows)
  return g.cols === COLS && kind ? { kind, ...g } : null
}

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
