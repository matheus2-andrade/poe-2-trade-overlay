import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { readGemLevel } from '../src/shared/gemLevel'
import { valueGrid, type GridReport } from '../src/shared/gridValue'
import { ICON, IconMatcher, type IconTemplate } from '../src/shared/iconMatch'
import { cellFor, findItemGrids, itemRect, type ItemGrid } from '../src/shared/itemGrid'
import { sample, type Img } from '../src/shared/stashTab'
import type { PriceEntry } from '../src/shared/types'

function load(file: string): Img {
  const png = PNG.sync.read(readFileSync(join(__dirname, 'fixtures', file)))
  return { data: new Uint8Array(png.data), width: png.width, height: png.height, order: 'rgba' }
}

function resize(img: Img, k: number): Img {
  const width = Math.round(img.width * k)
  const height = Math.round(img.height * k)
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) data.set([...sample(img, (x + 0.5) / k - 0.5, (y + 0.5) / k - 0.5), 255], (y * width + x) * 4)
  return { data, width, height, order: 'rgba' }
}

// Aba de gemas do Matheus: linha de baixo de cada fileira e os níveis nela (null = gema já lapidada, sem numeral).
const tab = load('aba-gemas-pt.png')
const ROWS: [bottom: number, levels: (number | null)[]][] = [
  [80, [null, null, null]],
  [160, Array<number>(12).fill(18)],
  [208, Array<number>(4).fill(18)],
  [288, [null, 17, 17, 17, 17]],
  [368, [16, 16, 16]],
  [448, [15, 15, 15, 15]],
  [529, [14, 14, 14]]
]
const right = (col: number): number => 57 + 48.05 * col

describe('nível da gema bruta', () => {
  for (const k of [0.9, 1, 4 / 3, 2]) {
    it(`lê os numerais da aba de gemas numa tela de ${Math.round(1080 * k)}`, () => {
      const img = k === 1 ? tab : resize(tab, k)
      for (const [bottom, levels] of ROWS) expect(levels.map((_, c) => readGemLevel(img, right(c) * k, bottom * k, k))).toEqual(levels)
    })
  }

  it('"XX" com outro espaço entre as letras nunca vira "X"', () => {
    // O X do primeiro "XV", com o contorno, copiado duas vezes sobre preto.
    const seen = [0, 1, 2, 3, 4].map((gap) => {
      const img: Img = { ...tab, data: Uint8Array.from(tab.data) }
      const at = (x: number, y: number): number => (y * tab.width + x) * 4
      const [x0, y0] = [10, 401]
      for (let y = 0; y < 47; y++) for (let x = 0; x < 47; x++) img.data.set([0, 0, 0, 255], at(x0 + x, y0 + y))
      for (const left of [36, 28 - gap])
        for (let y = 29; y < 41; y++)
          for (let x = 0; x < 8; x++) img.data.set(tab.data.subarray(at(x0 + 26 + x, y0 + y), at(x0 + 26 + x, y0 + y) + 4), at(x0 + left + x, y0 + y))
      return readGemLevel(img, 57, 448, 1)
    })
    expect(seen.slice(0, 3)).toEqual([20, 20, 20])
    for (const level of seen) expect([20, null]).toContain(level)
  })
})

describe('gemas brutas no inventário', () => {
  // Inventário real com gemas da aba coladas nele; o "XX" da última é montado.
  const bag = load('inventario-gemas-pt.png')
  const grid = findItemGrids(bag, cellFor(1080))[0] as ItemGrid
  const art = (col: number): Uint8Array => {
    const r = itemRect(grid, col, 1)
    const rgba = new Uint8Array(ICON * ICON * 4)
    for (let y = 0; y < ICON; y++)
      for (let x = 0; x < ICON; x++) rgba.set([...sample(bag, r.x + ((x + 0.5) * r.width) / ICON - 0.5, r.y + ((y + 0.5) * r.height) / ICON - 0.5), 255], (y * ICON + x) * 4)
    return rgba
  }
  const list = (['Skill', 'Spirit'] as const).flatMap((kind) =>
    Array.from({ length: 20 }, (_, i): IconTemplate<PriceEntry> => {
      const name = `Uncut ${kind} Gem (Level ${i + 1})`
      return { ref: { id: name, name, category: 'UncutGems', exalted: i + 1, divine: 0 }, rgba: art(kind === 'Skill' ? 6 : 8) }
    })
  )
  const value = (img: Img, icons = list): GridReport => valueGrid(img, grid, { index: new Map(), divineInExalted: 300, icons: new IconMatcher(icons) })

  it('cada gema ganha o preço do seu tipo e nível, e entra na soma', () => {
    const report = value(bag)
    expect(report.items.map((i) => [i.name, i.exalted])).toEqual([
      ['Uncut Skill Gem (Level 18)', 18],
      ['Uncut Skill Gem (Level 17)', 17],
      ['Uncut Spirit Gem (Level 17)', 17],
      ['Uncut Skill Gem (Level 16)', 16],
      ['Uncut Skill Gem (Level 15)', 15],
      ['Uncut Skill Gem (Level 14)', 14],
      ['Uncut Spirit Gem (Level 14)', 14],
      ['Uncut Skill Gem (Level 20)', 20]
    ])
    expect(report.exalted).toBe(131)
  })

  it('sem ler o nível, ou sem preço para ele, fica fora da soma e não diz um nível', () => {
    const img: Img = { ...bag, data: Uint8Array.from(bag.data) }
    const r = itemRect(grid, 2, 1)
    for (let y = Math.round(r.y + 30); y < r.y + 45; y++) for (let x = Math.round(r.x + 8); x < r.x + 48; x++) img.data.set([90, 80, 60], (y * img.width + x) * 4)
    expect(value(img).items[0]).toMatchObject({ name: 'Uncut Skill Gem', problem: 'level' })
    const noTwenty = value(bag, list.filter((i) => !i.ref.name.endsWith('(Level 20)')))
    expect(noTwenty.items.at(-1)).toMatchObject({ name: 'Uncut Skill Gem', problem: 'level' })
    expect(noTwenty.exalted).toBe(111)
  })
})
