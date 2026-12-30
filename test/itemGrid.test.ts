import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { pickByColor, markBest, omenByColor, pickTier, rankAt, rewardNote, valueGrid } from '../src/shared/gridValue'
import { ICON, IconMatcher, type IconTemplate } from '../src/shared/iconMatch'
import { cellFor, cellLook, findItemGrids, isRewardGrid, itemRect, type ItemGrid } from '../src/shared/itemGrid'
import { buildIndex } from '../src/shared/lookup'
import { ABYSS_TAB, countPatch, CURRENCY_TAB, ESSENCE_TAB, findStashTab, readCount, readTier, sample, slotRect, slotState, type Img } from '../src/shared/stashTab'
import type { PriceEntry, PriceSnapshot } from '../src/shared/types'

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

// Print de 1920×1080 com o Ritual e o inventário abertos, recortado.
const shot = load('ritual-inventario-pt.png')
const grids = findItemGrids(shot, cellFor(1080))
const get = (list: ItemGrid[], kind: ItemGrid['kind']): ItemGrid => list.find((g) => g.kind === kind)!
const map = (img: Img, g: ItemGrid): string[] =>
  Array.from({ length: g.rows }, (_, r) =>
    Array.from({ length: g.cols }, (_, c) => (cellLook(img, itemRect(g, c, r)).filled ? '#' : '.')).join('')
  )

const BAG = ['######......', '######......', '#######.....', '####.##.....', '####.##.....']
const RITUAL = [...Array<string>(6).fill('###.........'), '####........', '###.........', '##..........', '##..........']

describe('grades de itens', () => {
  it('acha o Ritual e o inventário e os espaços ocupados', () => {
    expect(grids).toHaveLength(2)
    expect(map(shot, get(grids, 'inventory'))).toEqual(BAG)
    expect(map(shot, get(grids, 'ritual'))).toEqual(RITUAL)
  })

  it('acha também numa tela 1440p', () => {
    const big = resize(shot, 4 / 3)
    const found = findItemGrids(big, cellFor(1440))
    expect(map(big, get(found, 'inventory'))).toEqual(BAG)
    expect(map(big, get(found, 'ritual'))).toEqual(RITUAL)
  })

  it('acha o inventário lotado, onde os itens cobrem quase todas as linhas', () => {
    const full = load('inventario-cheio-pt.png')
    for (const k of [1, 4 / 3]) {
      const img = k === 1 ? full : resize(full, k)
      const found = findItemGrids(img, cellFor(1080 * k))
      expect(found.map((g) => g.kind)).toEqual(['inventory'])
      expect(map(img, found[0])).toEqual(['############', '############', '###########.', '###########.', '###########.'])
      const count = (c: number, r: number): number | null => readCount(countPatch(img, itemRect(found[0], c, r))).value
      expect([count(0, 0), count(3, 0), count(3, 1), count(6, 2), count(8, 3), count(3, 4)]).toEqual([20, 1000, 8, 4, 186, 7])
      expect(readTier(img, itemRect(found[0], 4, 3))).toBe(2)
    }
  })

  it('acha os Espólios de Guerra', () => {
    const spoils = load('espolios-pt.png')
    for (const k of [1, 4 / 3]) {
      const img = k === 1 ? spoils : resize(spoils, k)
      const found = findItemGrids(img, cellFor(1080 * k))
      expect(found.map((g) => [g.kind, isRewardGrid(g)])).toEqual([['window', true]])
      expect(map(img, found[0])).toEqual([...Array<string>(3).fill('####........'), ...Array<string>(9).fill('##..........')])
    }
  })

  it('reconhece uma aba do baú de 12×12, sem confundir com o inventário ou uma recompensa', () => {
    // Grade vazia desenhada com as cores do jogo.
    const cell = cellFor(1080)
    const width = 760
    const data = new Uint8Array(width * width * 4).fill(4)
    for (let k = 0; k <= 12; k++)
      for (let t = 40; t < 40 + 12 * cell; t++) {
        const at = Math.round(40 + k * cell)
        data.set([64, 51, 29, 255], (Math.floor(t) * width + at) * 4)
        data.set([64, 51, 29, 255], (at * width + Math.floor(t)) * 4)
      }
    const found = findItemGrids({ data, width, height: width, order: 'rgba' }, cell)
    expect(found.map((g) => [g.kind, isRewardGrid(g)])).toEqual([['window', false]])
  })

  it('não inventa grade em outras telas', () => {
    for (const f of ['aba-moedas-pt.png', 'runas-pt.png', 'runas2-pt.png']) expect(findItemGrids(load(f), cellFor(1080))).toEqual([])
  })

  it('lê as quantidades das pilhas do inventário', () => {
    const g = get(grids, 'inventory')
    const at = (c: number, r: number): number | null => readCount(countPatch(shot, itemRect(g, c, r))).value
    expect([at(0, 0), at(1, 0), at(2, 0), at(3, 0)]).toEqual([18, 2, 1, 1])
    expect([at(0, 1), at(1, 1), at(2, 1), at(3, 1)]).toEqual([20, 1, 99, 1])
    expect([at(1, 2), at(3, 2), at(4, 2), at(3, 3), at(2, 4), at(3, 4)]).toEqual([1, 1, 1, 1, 2, 2])
    // Anel, joia e gema não têm número.
    expect([at(0, 2), at(0, 3), at(0, 4), at(1, 4)]).toEqual([null, null, null, null])
  })
})

describe('versões dos orbes', () => {
  it('lê o numeral dos orbes da aba de moedas', () => {
    const tab = load('aba-moedas-pt.png')
    const fit = findStashTab(tab)!
    const tiers = CURRENCY_TAB.slice(0, 15)
      .map((s, i) => ({ r: slotRect(fit, s), want: (i % 3) + 1 }))
      .filter((s) => slotState(tab, s.r) === 'filled')
    expect(tiers).toHaveLength(12)
    for (const k of [1, 4 / 3]) {
      const img = k === 1 ? tab : resize(tab, k)
      const read = tiers.map(({ r }) => readTier(img, { x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k }))
      expect(read).toEqual(tiers.map((t) => t.want))
    }
  })

  it('orbes do inventário do print são da versão comum', () => {
    const g = get(grids, 'inventory')
    expect([[3, 0], [0, 1], [3, 1]].map(([c, r]) => readTier(shot, itemRect(g, c, r)))).toEqual([1, 1, 1])
  })

  it('usa o numeral para escolher entre desenhos iguais', () => {
    const hits = ['Exalted Orb', 'Perfect Exalted Orb', 'Greater Exalted Orb', 'Regal Orb'].map((name) => ({ ref: { name } as PriceEntry, score: 0.95 }))
    expect(pickTier(hits, () => 2).map((h) => h.ref.name)).toEqual(['Greater Exalted Orb', 'Regal Orb'])
    expect(pickTier(hits, () => null)).toEqual([])
  })
})

describe('preço por item', () => {
  const entry = (name: string, category: string, exalted: number): PriceEntry => ({ id: name, name, category, exalted, divine: exalted / 100 })
  /** O próprio desenho do print como ícone, no lugar onde o app o procura. */
  const icon = (g: ItemGrid, ref: PriceEntry, c: number, r: number, w = 1, h = 1): IconTemplate<PriceEntry> => {
    const item = itemRect(g, c, r, w, h)
    const side = Math.max(item.width, item.height)
    const x0 = item.x + (item.width - side) / 2
    const y0 = item.y + (item.height - side) / 2
    const bg = cellLook(shot, itemRect(g, c, r)).bg!
    const rgba = new Uint8Array(ICON * ICON * 4)
    for (let y = 0; y < ICON; y++)
      for (let x = 0; x < ICON; x++) {
        const px = x0 + ((x + 0.5) * side) / ICON - 0.5
        const py = y0 + ((y + 0.5) * side) / ICON - 0.5
        const inside = px >= item.x && py >= item.y && px <= item.x + item.width && py <= item.y + item.height
        const rgb = sample(shot, px, py)
        const empty = Math.max(...rgb.map((v, i) => Math.abs(v - bg[i]))) < 14
        rgba.set([...rgb, inside && !empty ? 255 : 0], (y * ICON + x) * 4)
      }
    return { ref, rgba, aspect: w / h }
  }
  const value = (g: ItemGrid, list: IconTemplate<PriceEntry>[]) =>
    valueGrid(shot, g, { index: new Map(), divineInExalted: 100, icons: new IconMatcher(list) })

  it('soma moedas pela quantidade e únicos por 1; o resto fica de fora', () => {
    const g = get(grids, 'inventory')
    const report = value(g, [
      icon(g, entry('Alquimia', 'Currency', 2), 0, 0),
      icon(g, entry('Fragmento', 'Currency', 1), 2, 1),
      icon(g, entry('Capuz', 'UniqueArmours', 50), 4, 0, 2, 2)
    ])
    expect(report.items.map((i) => [i.name, i.count, i.exalted])).toEqual([
      ['Alquimia', 18, 36],
      ['Capuz', 1, 50],
      ['Fragmento', 99, 99]
    ])
    expect(report.divine).toBeCloseTo(1.85)
    expect(report.unknownCells).toBe(31 - 6)
  })

  it('marca como média o preço de únicos e tábuas', () => {
    const g = get(grids, 'inventory')
    const report = value(g, [icon(g, entry('Tábua', 'PrecursorTablets', 5), 0, 0), icon(g, entry('Capuz', 'UniqueArmours', 50), 4, 0, 2, 2), icon(g, entry('Fragmento', 'Currency', 1), 2, 1)])
    expect(report.items.map((i) => [i.name, !!i.average])).toEqual([['Tábua', true], ['Capuz', true], ['Fragmento', false]])
  })

  // Todos os itens do print, com o canto de cima e o tamanho de cada um.
  const ITEMS: Record<'ritual' | 'inventory', [c: number, r: number, w: number, h: number][]> = {
    ritual: [[0, 0, 1, 1], [1, 0, 2, 3], [0, 1, 1, 4], [1, 3, 2, 3], [0, 5, 1, 1], [0, 6, 2, 4], [2, 6, 2, 1], [2, 7, 1, 1]],
    inventory: [[4, 0, 2, 2], [5, 2, 2, 3], [0, 0, 1, 1], [1, 0, 1, 1], [2, 0, 1, 1], [0, 2, 1, 1], [4, 2, 1, 1], [1, 4, 1, 1]]
  }

  for (const kind of ['ritual', 'inventory'] as const) {
    const g = get(grids, kind)
    const at = (c: number, r: number, w: number, h: number): string => JSON.stringify(itemRect(g, c, r, w, h))

    it(`${kind}: item de vários espaços ganha um preço só, do tamanho dele`, () => {
      const report = value(g, ITEMS[kind].map(([c, r, w, h], i) => icon(g, entry(`Item ${i}`, 'UniqueArmours', i + 1), c, r, w, h)))
      const rects = report.items.map((i) => i.rect)
      for (const i of ITEMS[kind]) expect(rects.map((r) => JSON.stringify(r))).toContain(at(...i))
      for (const [n, a] of rects.entries())
        for (const b of rects.slice(n + 1))
          expect(a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height).toBe(false)
    })

    it(`${kind}: item grande sem preço de tabela não ganha preço nos pedaços`, () => {
      const small = ITEMS[kind].filter(([, , w, h]) => w * h === 1)
      const report = value(g, small.map(([c, r, w, h], i) => icon(g, entry(`Item ${i}`, 'UniqueArmours', i + 1), c, r, w, h)))
      expect(report.items.length).toBeGreaterThanOrEqual(small.length)
      for (const [c, r, w, h] of ITEMS[kind].filter(([, , w, h]) => w * h > 1)) {
        const big = itemRect(g, c, r, w, h)
        expect(report.items.filter((i) => i.rect.x >= big.x - 1 && i.rect.x < big.x + big.width && i.rect.y >= big.y - 1 && i.rect.y < big.y + big.height)).toEqual([])
      }
    })
  }

  it('moeda sem número legível não vira 1', () => {
    const g = get(grids, 'inventory')
    const report = value(g, [icon(g, entry('Anel como moeda', 'Currency', 5), 0, 2)])
    expect(report.items.find((i) => i.rect.y === itemRect(g, 0, 2).y)).toMatchObject({ problem: 'count' })
    expect(report.exalted).toBe(0)
  })

  it('dois itens com o mesmo desenho viram "?" e ficam fora da soma', () => {
    const g = get(grids, 'inventory')
    const report = value(g, [icon(g, entry('Runa A', 'Runes', 5), 3, 3), icon(g, entry('Runa B', 'Runes', 90), 3, 3)])
    // As duas runas azuis do print.
    expect(report.items.map((i) => i.problem)).toEqual(['item', 'item'])
    expect(report.exalted).toBe(0)
  })

  it('Ritual: estrela só na recompensa mais valiosa', () => {
    const g = get(grids, 'ritual')
    const report = value(g, [
      icon(g, entry('Presságio', 'Ritual', 30), 2, 7),
      icon(g, entry('Peitoral', 'UniqueArmours', 20), 1, 0, 2, 3),
      icon(g, entry('Arco', 'UniqueWeapons', 10), 0, 6, 2, 4)
    ])
    // Os outros espaços do print não têm preço nesta lista: a melhor pode ser um deles.
    markBest(report)
    expect(report.items.some((i) => i.best)).toBe(false)
    for (const i of report.items) i.average = false
    markBest({ ...report, unknownCells: 0 })
    expect(report.items.map((i) => [i.name, i.best ?? false])).toEqual([
      ['Peitoral', false],
      ['Arco', false],
      ['Presságio', true]
    ])
  })

  it('Ritual: sem estrela quando um preço médio chega perto do maior', () => {
    const item = (exalted: number, average?: boolean) => ({ rect: { x: 0, y: 0, width: 1, height: 1 }, name: 'x', count: 1, exalted, average, best: false })
    const starred = (...items: ReturnType<typeof item>[]): boolean => {
      markBest({ items, exalted: 0, divine: 0, unknownCells: 0 })
      return items.some((i) => i.best)
    }
    expect(starred(item(10), item(6, true))).toBe(false)
    expect(starred(item(10), item(1, true))).toBe(true)
  })

  it('Ritual: sem estrela quando o mais caro é só uma média, e com aviso', () => {
    const item = (exalted: number, average?: boolean) => ({ rect: { x: 0, y: 0, width: 1, height: 1 }, name: 'x', count: 1, exalted, average })
    const report = { items: [item(40, true), item(12)], exalted: 52, divine: 0.2, unknownCells: 0 }
    markBest(report)
    expect(report.items.some((i) => (i as { best?: boolean }).best)).toBe(false)
    expect(rewardNote(report, 'Ctrl+D')).toEqual({ title: 'O ~ é só o preço médio do item', note: 'Depende dos atributos: confira com Ctrl+D' })
    expect(rewardNote({ ...report, unknownCells: 2 }, 'Ctrl+D')?.note).toBe('Sem ★: confira com Ctrl+D as que estão sem preço ou com ~')
    expect(rewardNote({ ...report, items: [item(12)] }, 'Ctrl+D')).toBeNull()
    const doubt = { ...item(0), exalted: undefined, problem: 'item' as const, least: 46 }
    expect(rewardNote({ ...report, items: [item(12), doubt] }, 'Ctrl+N')).toEqual({ title: 'O + é o valor mínimo: pode valer bem mais', note: 'Sem ★: confira com Ctrl+N as que estão com +' })
    expect(rewardNote({ ...report, items: [item(12, true), doubt], unknownCells: 1 }, 'Ctrl+N')?.note).toBe('Sem ★: confira com Ctrl+N as que estão sem preço, com + ou com ~')
    expect(rewardNote({ ...report, items: [], unknownCells: 1 }, 'Ctrl+D')?.title).toBe('Nenhuma recompensa com preço de tabela')
  })
})

describe('essências de mesmo desenho e cores diferentes', () => {
  // Ícones do poe.ninja já reduzidos, 16 por linha, na ordem dos nomes do .json.
  const sheet = load('icones-essencias.png')
  const names = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'icones-essencias.json'), 'utf8')) as string[]
  const icons = new IconMatcher<PriceEntry>(
    names.map((name, n) => {
      const rgba = new Uint8Array(ICON * ICON * 4)
      for (let y = 0; y < ICON; y++) {
        const o = ((Math.floor(n / 16) * ICON + y) * sheet.width + (n % 16) * ICON) * 4
        rgba.set(sheet.data.subarray(o, o + ICON * 4), y * ICON * 4)
      }
      return { ref: { id: name, name, category: 'Essences', exalted: 1, divine: 0 } as PriceEntry, rgba }
    })
  )

  it('reconhece as duas do print do inventário', () => {
    const bag = load('inventario-essencias-pt.png')
    const grid = findItemGrids(bag, cellFor(1080))[0]
    const at = (col: number, row: number): string | undefined =>
      pickByColor(rankAt(bag, grid, col, row, 1, 1, icons), (ref) => icons.colorGap(bag, itemRect(grid, col, row), ref))?.ref.name
    expect(at(2, 0)).toBe('Greater Essence of Enhancement')
    expect(at(1, 3)).toBe('Perfect Essence of Flames')
  })

  it('acerta as 40 da aba de essências que estão sem etiqueta por cima', () => {
    const tab = load('aba-essencias-pt.png')
    const fit = findStashTab(tab)!
    let known = 0
    for (const s of ESSENCE_TAB) {
      const rect = slotRect(fit, s)
      if (!s.item || slotState(tab, rect) !== 'filled') continue
      const hits = icons.rank(tab, rect)
      // Etiquetas de preço por cima do ícone derrubam a nota: essas nem chegam à comparação de cores.
      if (hits[0].score < 0.9) continue
      const found = pickByColor(hits, (ref) => icons.colorGap(tab, rect, ref))
      expect(found?.ref.name).toBe(s.item)
      known++
    }
    expect(known).toBe(40)
  })
})

describe('recompensas do Ritual difíceis de distinguir', () => {
  // Todos os presságios e os únicos de 2×3 e 2×4, com os ícones do poe.ninja.
  const sheet = load('icones-ritual.png')
  const list = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'icones-ritual.json'), 'utf8')) as [string, number, string][]
  const items = list.map(([name, , category]) => ({ id: name, name, category, exalted: { 'Chaos Orb': 20, 'Greater Chaos Orb': 60, 'Perfect Chaos Orb': 1200 }[name] ?? 1, divine: 0 }) as PriceEntry)
  const icons = new IconMatcher<PriceEntry>(
    list.map(([, aspect], n) => {
      const rgba = new Uint8Array(ICON * ICON * 4)
      for (let y = 0; y < ICON; y++) {
        const o = ((Math.floor(n / 16) * ICON + y) * sheet.width + (n % 16) * ICON) * 4
        rgba.set(sheet.data.subarray(o, o + ICON * 4), y * ICON * 4)
      }
      return { ref: items[n], aspect, rgba }
    })
  )
  const names = (img: Img): string[] => {
    const grid = findItemGrids(img, cellFor(1080)).find((g) => g.kind === 'ritual')!
    return valueGrid(img, grid, { index: buildIndex({ items } as unknown as PriceSnapshot), divineInExalted: 300, icons }).items.map((i) => i.name + (i.problem ? '?' : ''))
  }

  it('separa os presságios de mesmo desenho pela cor', () => {
    expect(names(load('ritual-pressagios-pt.png')).filter((n) => n === 'Omen of Resurgence')).toHaveLength(2)
    expect(names(shot)).toContain('Omen of Amelioration')
  })

  it('reconhece as recompensas adiadas, com moldura e selo por cima', () => {
    const print = load('ritual-adiadas-pt.png')
    for (const k of [1, 4 / 3]) {
      const img = k === 1 ? print : resize(print, k)
      const grid = findItemGrids(img, cellFor(1080 * k)).find((g) => g.kind === 'ritual')!
      const report = valueGrid(img, grid, { index: buildIndex({ items } as unknown as PriceSnapshot), divineInExalted: 300, icons })
      const at = (c: number, r: number) => report.items.find((i) => Math.hypot(i.rect.x - itemRect(grid, c, r).x, i.rect.y - itemRect(grid, c, r).y) < 1)
      expect(at(0, 0)).toMatchObject({ name: 'Omen of Dextral Annulment', count: 1 })
      expect(at(0, 1)).toMatchObject({ name: 'Omen of Whittling', count: 1 })
      expect(at(0, 3)).toMatchObject({ name: 'The Brass Dome', count: 1, average: true })
      // O selo cobre o lugar do numeral: pode ser o Perfect.
      expect(at(0, 2)).toMatchObject({ problem: 'item', least: 8 * 20 })
      markBest(report)
      expect(report.items.some((i) => i.best)).toBe(false)
    }
  })

  it('na dúvida entre dois presságios não escolhe', () => {
    const hit = (name: string, score: number): { ref: PriceEntry; score: number } => ({ ref: items.find((i) => i.name === name)!, score })
    const hits = [hit('Omen of Resurgence', 0.93), hit('Omen of Sinistral Erasure', 0.89)]
    const gaps = (a: number, b: number) => (ref: PriceEntry): number => (ref.name === 'Omen of Resurgence' ? a : b)
    expect(omenByColor(hits, gaps(0.5, 3.2))?.ref.name).toBe('Omen of Resurgence')
    expect(omenByColor(hits, gaps(1.8, 2.5))).toBeUndefined()
    expect(omenByColor(hits, gaps(3, 0.5))).toBeUndefined()
    // Notas do print em que o Dextral Erasure ficou com "?": o Annulment tem cor próxima, mas outro desenho.
    const seen = [hit('Omen of Dextral Erasure', 0.912), hit('Omen of Amelioration', 0.868), hit('Omen of Dextral Annulment', 0.808)]
    const gap = (ref: PriceEntry): number => ({ 'Omen of Dextral Erasure': 2.3, 'Omen of Amelioration': 8.1 })[ref.name] ?? 3.4
    expect(omenByColor(seen, gap)?.ref.name).toBe('Omen of Dextral Erasure')
  })

  it('reconhece recompensas em cinza e apagadas', () => {
    const img: Img = { ...shot, data: Uint8Array.from(shot.data) }
    const g = get(grids, 'ritual')
    for (let y = Math.floor(g.y); y < g.y + g.rows * g.cell; y++) {
      for (let x = Math.floor(g.x); x < g.x + g.cols * g.cell; x++) {
        const o = (y * img.width + x) * 4
        const [r, green, b] = img.data.subarray(o, o + 3)
        if (Math.max(r, green) <= 14) continue
        const light = (0.3 * r + 0.59 * green + 0.11 * b) * 0.45
        img.data.set([light, light, Math.max(29, light)], o)
      }
    }
    expect(names(img)).toEqual(expect.arrayContaining(['Bramblejack', 'Enfolding Dawn', "Fairgraves' Curse"]))
  })
})

describe('ossos do Abismo e convite do Kulemak no inventário', () => {
  const sheet = load('icones-abismo-delirium.png')
  const list = JSON.parse(readFileSync(join(__dirname, 'fixtures', 'icones-abismo-delirium.json'), 'utf8')) as [string, string][]
  const icons = new IconMatcher(
    list.map(([name, category], i) => {
      const rgba = new Uint8Array(ICON * ICON * 4)
      for (let y = 0; y < ICON; y++) {
        const from = ((Math.floor(i / 16) * ICON + y) * sheet.width + (i % 16) * ICON) * 4
        rgba.set(sheet.data.subarray(from, from + ICON * 4), y * ICON * 4)
      }
      return { ref: { id: name, name, category, exalted: 1, divine: 0 } as PriceEntry, rgba }
    })
  )
  const prices = { index: new Map(), divineInExalted: 200, icons }
  const one = (img: Img, x: number, y: number, cell: number): ReturnType<typeof valueGrid>['items'][number] | undefined =>
    valueGrid(img, { kind: 'inventory', x, y, cell, cols: 1, rows: 1 }, prices).items[0]

  /** O espaço da aba do Abismo colado no canto do inventário. */
  const abyss = load('aba-abismo-pt.png')
  const fit = findStashTab(abyss)!
  const bag = get(grids, 'inventory')
  const withBone = (name: string): Img => {
    const from = slotRect(fit, ABYSS_TAB.find((s) => s.item === name)!)
    const to = itemRect(bag, 0, 0)
    const data = new Uint8Array(shot.data)
    for (let y = 0; y < to.height; y++)
      for (let x = 0; x < to.width; x++) {
        const c = sample(abyss, from.x + (x * from.width) / to.width, from.y + (y * from.width) / to.width)
        data.set([...c.map(Math.round), 255], ((Math.round(to.y) + y) * shot.width + Math.round(to.x) + x) * 4)
      }
    return { ...shot, data }
  }

  it.each([['Preserved Rib', 8], ['Gnawed Rib', 3], ['Preserved Jawbone', 6]] as const)('lê %s até com a grade um pixel fora do lugar', (name, count) => {
    const img = withBone(name)
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) expect(one(img, bag.x + dx, bag.y + dy, bag.cell)).toMatchObject({ name, count })
    }
  })

  it('número ilegível fica como não lido, nunca como 1', () => {
    const img = withBone('Preserved Rib')
    for (const dx of [-2, 2]) for (const dy of [-2, 2]) expect(one(img, bag.x + dx, bag.y + dy, bag.cell)?.count ?? 8).toBe(8)
  })

  it('conta 1 no convite, que não mostra número', () => {
    const img = load('convite-kulemak-en.png')
    // O brilho do desenho passa por algarismo ou não conforme o encaixe.
    for (const dy of [-1, 0, 1]) {
      const item = one(img, 0.5, 0.5 + dy, 62)
      expect(item).toMatchObject({ name: "Kulemak's Invitation", count: 1 })
    }
  })
})
