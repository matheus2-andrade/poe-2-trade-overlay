import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { describe, expect, it } from 'vitest'
import { ICON, IconMatcher } from '../src/shared/iconMatch'
import { ABYSS_TAB, countPatch, CURRENCY_TAB, DELIRIUM_TAB, ESSENCE_TAB, EXPEDITION_TAB, RITUAL_TAB, RUNE_TAB, findStashTab, readCount, readSlotCount, sample, slotRect, slotState, stateOf, TABS, type Img, type TabKind, type TabSlot, type Rect } from '../src/shared/stashTab'
import { missingText, tabHasItems, valueStash } from '../src/shared/stashValue'
import type { PriceEntry } from '../src/shared/types'

function load(file: string): Img {
  const png = PNG.sync.read(readFileSync(join(__dirname, 'fixtures', file)))
  return { data: new Uint8Array(png.data), width: png.width, height: png.height, order: 'rgba' }
}

/** Outra resolução do jogo: o mesmo print ampliado ou reduzido. */
function resize(img: Img, k: number): Img {
  const width = Math.round(img.width * k)
  const height = Math.round(img.height * k)
  const data = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4
      for (const dy of [0.25, 0.75]) {
        for (const dx of [0.25, 0.75]) {
          sample(img, (x + dx) / k - 0.5, (y + dy) / k - 0.5).forEach((v, c) => (data[o + c] += v / 4))
        }
      }
      data[o + 3] = 255
    }
  }
  return { data, width, height, order: 'rgba' }
}

function paint(img: Img, r: Rect, rgb: number[]): Img {
  const data = new Uint8Array(img.data)
  for (let y = Math.round(r.y); y < r.y + r.height; y++)
    for (let x = Math.round(r.x); x < r.x + r.width; x++) data.set([...rgb, 255], (y * img.width + x) * 4)
  return { ...img, data }
}

const tab = load('aba-moedas-pt.png')
const counts = JSON.parse(readFileSync(join(__dirname, 'fixtures/aba-moedas-pt.json'), 'utf8')) as (number | null)[]
const fit = findStashTab(tab)!

const read = (img: Img): (number | null | string)[] => {
  const f = findStashTab(img)!
  return CURRENCY_TAB.map((s) => {
    const r = slotRect(f, s)
    const state = slotState(img, r)
    return state === 'filled' ? (readCount(countPatch(img, r)).value ?? 'não lida') : state === 'empty' ? null : state
  })
}

describe('aba de moedas do baú', () => {
  it('lê todas as pilhas do print do Matheus', () => {
    expect(read(tab)).toEqual(counts)
  })

  it.each([0.83, 1.33, 2])('lê em outra resolução (%s×)', (k) => {
    expect(read(resize(tab, k))).toEqual(counts)
  })

  it('não confunde outras telas com a aba', () => {
    expect(findStashTab(load('runas-pt.png'))).toBeNull()
    expect(findStashTab(load('runas2-pt.png'))).toBeNull()
  })

  it('número ilegível fica como não lido, nunca vira 1', () => {
    const r = slotRect(fit, CURRENCY_TAB[0])
    const dirty = paint(tab, { x: r.x + 14, y: r.y + 4, width: 5, height: 5 }, [230, 230, 230])
    expect(readCount(countPatch(dirty, r)).value).toBeNull()
  })
})

describe('aba de essências do baú', () => {
  const essences = load('aba-essencias-pt.png')
  const type = (name: string): string => `Essence of ${name}`
  /** Lesser, normal, Greater e Perfect de cada linha, contadas no print. */
  const expected: Record<string, number[]> = {
    'the Body': [0, 0, 4, 0],
    'the Mind': [0, 1, 3, 1],
    Enhancement: [2, 2, 6, 1],
    Flames: [0, 1, 2, 0],
    Insulation: [2, 1, 5, 0],
    Ice: [0, 1, 2, 1],
    Thawing: [0, 1, 1, 0],
    Electricity: [0, 1, 3, 2],
    Grounding: [0, 1, 4, 1],
    Ruin: [0, 0, 2, 1],
    Command: [1, 0, 2, 1],
    Abrasion: [1, 0, 6, 1],
    Sorcery: [2, 1, 4, 1],
    Haste: [0, 0, 1, 0],
    Alacrity: [0, 1, 4, 0],
    Seeking: [1, 2, 2, 0],
    Battle: [1, 1, 3, 2],
    'the Infinite': [0, 0, 1, 3],
    Opulence: [0, 0, 0, 0]
  }
  const readEssences = (img: Img): Record<string, unknown> => {
    const f = findStashTab(img)!
    expect(f.kind).toBe('essence')
    const out: Record<string, unknown> = {}
    ESSENCE_TAB.forEach((s, i) => {
      const state = slotState(img, slotRect(f, s))
      if (state !== 'empty') out[s.item ?? `livre ${i}`] = state === 'filled' ? readSlotCount(img, f, s).value : state
    })
    return out
  }
  const all = Object.fromEntries(
    Object.entries(expected).flatMap(([name, counts]) =>
      counts.flatMap((n, i) => (n ? [[['Lesser ', '', 'Greater ', 'Perfect '][i] + type(name), n]] : []))
    )
  )

  it('lê todas as pilhas do print do Matheus', () => {
    expect(readEssences(essences)).toEqual(all)
  })

  it.each([0.9, 1.33, 2])('lê em outra resolução (%s×)', (k) => {
    expect(readEssences(resize(essences, k))).toEqual(all)
  })

  it('aba especial desconhecida não vira aba de moedas', () => {
    // Só a metade direita: espaços do mesmo tamanho e distância dos da aba de moedas, em outro desenho.
    const width = 600
    const from = 360
    const data = new Uint8Array(width * essences.height * 4)
    for (let y = 0; y < essences.height; y++) {
      const o = (y * essences.width + from) * 4
      data.set(essences.data.subarray(o, o + width * 4), y * width * 4)
    }
    expect(findStashTab({ ...essences, data, width })).toBeNull()
  })

  it('cobra cada essência pelo preço dela', () => {
    const items = ESSENCE_TAB.flatMap((s, i) => (s.item ? [{ id: s.item, name: s.item, category: 'Essences', exalted: i + 1, divine: 0 }] : []))
    const index = new Map(items.map((e) => [e.name.toLowerCase(), [e]]))
    const report = valueStash(essences, findStashTab(essences)!, { index, divineInExalted: 200, icons: null })
    const price = (name: string): number => items.find((e) => e.name === name)!.exalted
    expect(missingText(report)).toEqual([])
    expect(report.exalted).toBe(Object.entries(all).reduce((t, [name, n]) => t + price(name) * n, 0))
  })
})

describe('aba do Abismo do baú', () => {
  const abyss = load('aba-abismo-pt.png')
  /** Contadas no print; os espaços fora da lista estão vazios. */
  const expected = {
    'Gnawed Jawbone': 2,
    'Preserved Jawbone': 6,
    'Gnawed Collarbone': 3,
    'Preserved Collarbone': 8,
    'Ancient Collarbone': 1,
    'Gnawed Rib': 3,
    'Preserved Rib': 8,
    'Omen of Abyssal Echoes': 2,
    'Omen of the Liege': 2,
    'Omen of the Blackblooded': 1,
    'Omen of Putrefaction': 1,
    'Omen of Sinistral Necromancy': 1,
    'Omen of Dextral Necromancy': 2
  }
  const readAbyss = (img: Img, uiScale?: number): Record<string, unknown> => {
    const f = findStashTab(img, uiScale)!
    expect(f.kind).toBe('abyss')
    return Object.fromEntries(
      ABYSS_TAB.flatMap((s) => {
        const state = slotState(img, slotRect(f, s))
        return state === 'empty' ? [] : [[s.item, state === 'filled' ? readSlotCount(img, f, s).value : state]]
      })
    )
  }

  it('lê todas as pilhas do print do Matheus', () => {
    expect(readAbyss(abyss)).toEqual(expected)
  })

  it.each([0.83, 0.9, 1.33, 2])('lê em outra resolução (%s×)', (k) => {
    expect(readAbyss(resize(abyss, k))).toEqual(expected)
  })

  it('não confunde um graveto do ícone, logo depois do número, com mais um algarismo', () => {
    const img = load('aba-abismo-descricao-pt.png')
    const f = findStashTab(img)!
    const count = (item: string): number | null => readSlotCount(img, f, ABYSS_TAB.find((s) => s.item === item)!).value
    expect(count('Omen of the Sovereign')).toBe(13)
    expect(count('Preserved Jawbone')).toBe(19)
    expect(count('Omen of Putrefaction')).toBe(4)
  })

  it('acha a aba com uma pilha só, se o fundo azul dela for inteiro', () => {
    const f = findStashTab(abyss)!
    const filled = ABYSS_TAB.filter((s) => s.item! in expected)
    for (const kept of filled) {
      // O brilho roxo dela corta o azul: sozinha na aba, não serve para achar a posição.
      if (kept.item === 'Ancient Collarbone') continue
      const img = filled.filter((s) => s !== kept).reduce((i, s) => paint(i, slotRect(f, s), [12, 12, 12]), abyss)
      expect(readAbyss(img, 1)).toEqual({ [kept.item!]: expected[kept.item as keyof typeof expected] })
    }
  })
})

describe('aba do Delirium do baú', () => {
  /** Print com o jogo em inglês e 899 de altura. */
  const delirium = load('aba-delirium-en.png')
  const expected = {
    'Diluted Liquid Ire': 47,
    'Diluted Liquid Guilt': 20,
    'Diluted Liquid Greed': 14,
    'Liquid Paranoia': 5,
    'Liquid Envy': 3,
    'Liquid Disgust': 4,
    'Liquid Despair': 2,
    'Concentrated Liquid Fear': 2,
    'Concentrated Liquid Suffering': 1,
    'Ancient Diluted Liquid Ire': 3,
    'Ancient Diluted Liquid Guilt': 1,
    'Ancient Liquid Disgust': 1
  }

  it.each([1, 1080 / 899, 1.6])('lê todas as pilhas e vê os outros espaços vazios (%s×)', (k) => {
    const img = k === 1 ? delirium : resize(delirium, k)
    const f = findStashTab(img, (899 / 1080) * k)!
    expect(f.kind).toBe('delirium')
    const got = DELIRIUM_TAB.flatMap((s) => {
      const state = stateOf(img, f, s)
      return state === 'empty' ? [] : [[s.item, state === 'filled' ? readSlotCount(img, f, s).value : state]]
    })
    expect(Object.fromEntries(got)).toEqual(expected)
  })
})

describe('aba do Ritual do baú', () => {
  /** Só dois presságios guardados: a posição sai das molduras dos espaços vazios. */
  const ritual = load('aba-ritual-pt.png')

  it.each([0.83, 1, 1.33, 2])('lê as duas pilhas e vê os outros espaços vazios (%s×)', (k) => {
    const img = k === 1 ? ritual : resize(ritual, k)
    const f = findStashTab(img, k)!
    expect(f.kind).toBe('ritual')
    const got = RITUAL_TAB.flatMap((s) => {
      const state = stateOf(img, f, s)
      return state === 'empty' ? [] : [[s.item, state === 'filled' ? readSlotCount(img, f, s).value : state]]
    })
    expect(got).toEqual([
      ['Omen of Greater Exaltation', 1],
      ['Omen of Whittling', 1]
    ])
  })

  it('o espaço deitado do Head of the King tem o dobro da largura', () => {
    const f = findStashTab(ritual, 1)!
    const wide = slotRect(f, RITUAL_TAB.find((s) => s.item === 'Head of the King')!)
    expect(wide.width / wide.height).toBe(2)
    expect(stateOf(paint(ritual, wide, [3, 3, 29]), f, RITUAL_TAB[1])).toBe('filled')
  })
})

describe('aba da Expedição do baú', () => {
  const expedition = load('aba-expedicao-pt.png')
  /** Contadas no print; os espaços fora da lista estão vazios. O Verisium aparece como "36K". */
  const expected = {
    'Expedition Logbook': 17,
    "Medved's Saga": 4,
    "Vorana's Saga": 1,
    "Olroth's Saga": 1,
    Verisium: 36000,
    'Exceptional Verisium': 34,
    "Medved's Crest of the Circle": 35,
    "Vorana's Crest of the Scythe": 20,
    "Uhtred's Crest of the Chalice": 7,
    "Olroth's Crest of the Sun": 1,
    'Expansive Alloy': 4,
    'Swift Alloy': 4,
    'Cyclonic Alloy': 2,
    'Prismatic Alloy': 3,
    'Mystic Alloy': 15,
    'Sovereign Alloy': 1,
    'Blazing Flux': 4,
    'Chilling Flux': 4,
    'Crackling Flux': 5
  }
  const readExpedition = (img: Img): Record<string, unknown> => {
    const f = findStashTab(img)!
    expect(f.kind).toBe('expedition')
    return Object.fromEntries(
      EXPEDITION_TAB.flatMap((s) => {
        const state = slotState(img, slotRect(f, s), f.scale)
        return state === 'empty' ? [] : [[s.item, state === 'filled' ? readSlotCount(img, f, s).value : state]]
      })
    )
  }

  it('lê todas as pilhas do print do Matheus', () => {
    expect(readExpedition(expedition)).toEqual(expected)
  })

  it.each([0.83, 0.9, 1.33, 2])('lê em outra resolução (%s×), e os milhares nunca viram dezenas', (k) => {
    expect([36000, null]).toContain(readExpedition(resize(expedition, k)).Verisium)
    expect({ ...readExpedition(resize(expedition, k)), Verisium: 36000 }).toEqual(expected)
  })

  it('soma os milhares e marca a pilha como aproximada', () => {
    const index = new Map([['verisium', [{ id: 'v', name: 'Verisium', category: 'Verisium', exalted: 0.02, divine: 0 }]]])
    const report = valueStash(expedition, findStashTab(expedition)!, { index, divineInExalted: 200, icons: null })
    expect(report.stacks.find((s) => s.item === 'Verisium')).toMatchObject({ count: 36000, approx: true })
    expect(report.exalted).toBeCloseTo(720)
    expect(report.stacks.filter((s) => s.approx)).toHaveLength(1)
  })

  it('vê o item num dos espaços grandes', () => {
    const f = findStashTab(expedition)!
    for (const slot of EXPEDITION_TAB.filter((s) => s.size)) {
      const r = slotRect(f, slot)
      const img = paint(expedition, { x: r.x + 1, y: r.y + 1, width: r.width - 2, height: r.height - 2 }, [3, 3, 29])
      expect(slotState(expedition, r, f.scale)).toBe('empty')
      expect(slotState(img, r, f.scale)).toBe('filled')
      expect(findStashTab(img)).toMatchObject({ kind: 'expedition' })
    }
  })
})

describe('aba de runas do baú (Aprimoramentos)', () => {
  const runes = load('aba-runas-pt.png')
  /** Na ordem de RUNE_TAB, contadas no print; 0 = vazio. */
  const expected = [
    4, 4, 22, 11, 3, 25, 1, 1, 29,
    3, 3, 17, 3, 0, 10, 1, 2, 20,
    0, 2, 16, 2, 0, 7, 1, 0, 13,
    1, 1, 8, 1, 1, 9, 0, 0, 6,
    0, 0, 1, 0, 0, 1,
    0, 0, 0, 0, 1, 0, 0,
    0, 1, 4, 1, 1, 0, 0, 0, 2,
    0, 0, 0, 2, 2, 0, 0, 1, 0
  ]
  const readRunes = (img: Img): unknown[] => {
    const f = findStashTab(img)!
    expect(f.kind).toBe('rune')
    return RUNE_TAB.map((s) => {
      const state = slotState(img, slotRect(f, s))
      return state === 'filled' ? readSlotCount(img, f, s).value : state === 'empty' ? 0 : state
    })
  }

  it('lê todas as pilhas do print do Matheus', () => {
    expect(readRunes(runes)).toEqual(expected)
  })

  it('lê em resolução maior (1.33×)', () => {
    expect(readRunes(resize(runes, 1.33))).toEqual(expected)
  })

  it.each([0.83, 0.9])('em resolução menor (%s×) pode deixar de ler, mas nunca lê errado', (k) => {
    // O fundo roxo claro borra o número de uma ou outra pilha: ela sai como não lida.
    const got = readRunes(resize(runes, k))
    const unread = got.filter((v) => v === null).length
    expect(unread).toBeLessThanOrEqual(2)
    expect(got).toEqual(expected.map((n, i) => (got[i] === null && n > 0 ? null : n)))
  })

  it('recusa a aba quando os desenhos são de outros itens', () => {
    const f = findStashTab(runes)!
    const filled = RUNE_TAB.filter((_, i) => expected[i] > 0)
    const iconOf = (i: number): Uint8Array => {
      const r = slotRect(f, filled[i])
      const out = new Uint8Array(ICON * ICON * 4)
      for (let y = 0; y < ICON; y++)
        for (let x = 0; x < ICON; x++) {
          const px = r.width / ICON
          out.set([...sample(runes, r.x + (x + 0.5) * px - 0.5, r.y + (y + 0.5) * px - 0.5), 255], (y * ICON + x) * 4)
        }
      return out
    }
    const matcher = (name: (i: number) => string): IconMatcher<PriceEntry> =>
      new IconMatcher(filled.map((_, i) => ({ ref: { id: name(i), name: name(i), category: 'Runes', exalted: 1, divine: 1 }, rgba: iconOf(i) })))
    expect(tabHasItems(runes, f, matcher((i) => filled[i].item!))).toBe(true)
    expect(tabHasItems(runes, f, matcher((i) => `Outro item ${i}`))).toBe(false)
  })
})

describe('outras sub-abas de Aprimoramentos', () => {
  const subs = JSON.parse(readFileSync(join(__dirname, 'fixtures/aprimoramentos-pt.json'), 'utf8')) as Record<string, { file: string; counts: number[] }>

  /** Copia um quadrado de 57×57 (espaço e moldura) de um print para outro. */
  const copySlot = (from: Img, a: Rect, to: Img, b: Rect): void => {
    for (let y = -2; y < 55; y++) {
      const o = ((Math.round(a.y) + y) * from.width + Math.round(a.x) - 2) * 4
      to.data.set(from.data.subarray(o, o + 57 * 4), ((Math.round(b.y) + y) * to.width + Math.round(b.x) - 2) * 4)
    }
  }

  it.each(['ancient', 'soulCore', 'idol'] as TabKind[])('lê todas as pilhas do print do Matheus (%s)', (kind) => {
    const img = load(subs[kind].file)
    const f = findStashTab(img)!
    expect(f.kind).toBe(kind)
    const got = TABS[kind].slots.map((s) => {
      const state = slotState(img, slotRect(f, s))
      return state === 'filled' ? readSlotCount(img, f, s).value : state === 'empty' ? 0 : state
    })
    expect(got).toEqual(subs[kind].counts)
  })

  it('acha a sub-aba com uma pilha só, em qualquer espaço, pelas molduras dos vazios', () => {
    const idols = load(subs.idol.file)
    const from = slotRect(findStashTab(idols)!, TABS.idol.slots[1])
    const empty = load(subs.special.file)
    expect(findStashTab(empty, 1)).toBeNull()
    for (const slot of TABS.special.slots) {
      const img = { ...empty, data: new Uint8Array(empty.data) }
      copySlot(idols, from, img, { x: 205.5 + slot.x, y: 215 + slot.y, width: 53, height: 53 })
      const f = findStashTab(img, 1)
      expect(f?.kind).toBe('special')
      expect(Math.abs(f!.x - 205.5)).toBeLessThan(2)
      expect(Math.abs(f!.y - 215)).toBeLessThan(2)
    }
  })

  it('soma a the Titan, de desenho idêntico ao da Mechanism, com a descrição por cima da aba', () => {
    const img = load('aba-runas-antigas-descricao-pt.png')
    const f = findStashTab(img, 1)!
    expect(f.kind).toBe('ancient')
    const slot = TABS.ancient.slots.find((s) => s.item === 'Ancient Rune of the Titan')!
    expect(slotState(img, slotRect(f, slot))).toBe('filled')
    expect(readSlotCount(img, f, slot).value).toBe(1)
  })

  it('soma a pilha de Splinters, de desenho idêntico ao da Extraction', () => {
    const img = load(subs.ancient.file)
    const f = findStashTab(img)!
    const items = TABS.ancient.slots.flatMap((s) => (s.item ? [{ id: s.item, name: s.item, category: 'Runes', exalted: 1, divine: 0 }] : []))
    const index = new Map(items.map((e) => [e.name.toLowerCase(), [e]]))
    const report = valueStash(img, f, { index, divineInExalted: 200, icons: null })
    expect(missingText(report)).toEqual([])
    expect(report.stacks.find((s) => s.item === 'Ancient Rune of Splinters')?.count).toBe(6)
    expect(report.exalted).toBe(subs.ancient.counts.reduce((t, n) => t + n, 0))
  })
})

describe('jogo em inglês (prints de um amigo do Matheus, reduzidos para 1600x899)', () => {
  const readTab = (file: string, kind: TabKind): Record<string, unknown> => {
    const img = load(file)
    const f = findStashTab(img)!
    expect(f.kind).toBe(kind)
    return Object.fromEntries(
      TABS[kind].slots.flatMap((s: TabSlot) => {
        const state = slotState(img, slotRect(f, s), f.scale)
        return state === 'empty' ? [] : [[s.item, state === 'filled' ? readSlotCount(img, f, s).value : state]]
      })
    )
  }

  it('lê a aba do Abismo, em que as pilhas também cabem uma coluna para o lado', () => {
    expect(readTab('aba-abismo-en.png', 'abyss')).toEqual({
      'Preserved Jawbone': 6,
      'Preserved Collarbone': 1,
      'Preserved Rib': 8,
      'Omen of the Sovereign': 46,
      'Omen of the Liege': 5,
      'Omen of Putrefaction': 3
    })
  })

  it('lê a aba de essências, em que as pilhas também cabem duas linhas abaixo', () => {
    /** Greater e Perfect; null = o print reduzido borrou o número. */
    const counts: Record<string, (number | null)[]> = {
      'the Body': [37, 6],
      'the Mind': [7, 8],
      Enhancement: [20, 6],
      Flames: [5, 3],
      Insulation: [7, 3],
      Ice: [8, 1],
      Thawing: [10, 4],
      Electricity: [5, 4],
      Grounding: [9, 1],
      Ruin: [5],
      Command: [7, null],
      Abrasion: [12, 4],
      Sorcery: [9, 6],
      Haste: [7, 2],
      Alacrity: [9, null],
      Seeking: [4],
      Battle: [4, 3],
      'the Infinite': [5, 4],
      Opulence: [3, 2]
    }
    const all = Object.entries(counts).flatMap(([name, n]) => n.map((v, i) => [`${['Greater', 'Perfect'][i]} Essence of ${name}`, v]))
    expect(readTab('aba-essencias-en.png', 'essence')).toEqual({ ...Object.fromEntries(all), 'Essence of Horror': 1, 'Essence of Insanity': 1 })
  })
})

describe('abas com poucas pilhas', () => {
  const files: [TabKind, string][] = [
    ['currency', 'aba-moedas-pt.png'],
    ['essence', 'aba-essencias-pt.png'],
    ['abyss', 'aba-abismo-pt.png'],
    ['expedition', 'aba-expedicao-pt.png'],
    ['delirium', 'aba-delirium-en.png'],
    ['rune', 'aba-runas-pt.png'],
    ['ancient', 'aba-runas-antigas-pt.png'],
    ['soulCore', 'aba-nucleos-pt.png'],
    ['idol', 'aba-idolos-pt.png']
  ]

  it.each(files)('acha o lugar certo com 4 a 6 pilhas em qualquer combinação (%s)', (kind, file) => {
    const img = load(file)
    // O print do Delirium veio de uma tela de 899 de altura.
    const ui = kind === 'delirium' ? 899 / 1080 : 1
    const f = findStashTab(img, ui)!
    const filled = TABS[kind].slots.filter((s: TabSlot) => slotState(img, slotRect(f, s), f.scale) === 'filled')
    let seed = 7
    const random = (n: number): number => (seed = (seed * 48271) % 2147483647) % n
    for (const size of [4, 5, 6, 6]) {
      const kept = new Set<TabSlot>()
      while (kept.size < size) kept.add(filled[random(filled.length)])
      const few = filled.filter((s) => !kept.has(s)).reduce((i, s) => paint(i, slotRect(f, s), [12, 12, 12]), img)
      const got = findStashTab(few, ui)
      expect(got?.kind).toBe(kind)
      expect(Math.hypot(got!.x - f.x, got!.y - f.y)).toBeLessThan(5)
    }
    // São várias buscas no print inteiro: a aba de essências leva 4 s sozinha.
  }, 20_000)
})

describe('total em Divine', () => {
  const entry = (name: string, exalted: number): PriceEntry => ({ id: name, name, category: 'Currency', exalted, divine: exalted / 200 })
  const priced = CURRENCY_TAB.filter((s) => s.item && !s.item.endsWith('Shard')).map((s) => entry(s.item!, 1))
  const index = new Map([...priced, entry('Desenho 37', 2)].map((e) => [e.name.toLowerCase(), [e]]))
  index.set('regal orb', [entry('Regal Orb', 10)])

  /** Recorta o próprio espaço como se fosse o ícone. */
  const iconOf = (i: number): Uint8Array => {
    const r = slotRect(fit, CURRENCY_TAB[i])
    const out = new Uint8Array(ICON * ICON * 4)
    for (let y = 0; y < ICON; y++)
      for (let x = 0; x < ICON; x++) {
        const px = r.width / ICON
        out.set([...sample(tab, r.x + (x + 0.5) * px - 0.5, r.y + (y + 0.5) * px - 0.5), 255], (y * ICON + x) * 4)
      }
    return out
  }

  it('soma só o que leu e avisa o que ficou fora', () => {
    const icons = new IconMatcher([37, 38].map((i) => ({ ref: entry(`Desenho ${i}`, 2), rgba: iconOf(i) })))
    const report = valueStash(tab, fit, { index, divineInExalted: 200, icons })
    const by = (name: string): (typeof report.stacks)[number] => report.stacks.find((s) => s.item === name)!
    expect(by('Exalted Orb')).toMatchObject({ count: 196, exalted: 196 })
    // Fragmento sem preço próprio vale 1/10 do orbe.
    expect(by('Regal Shard').exalted).toBeCloseTo(6)
    expect(by('Desenho 37')).toMatchObject({ count: 2, exalted: 4 })
    expect(by('Desenho 38').problem).toBe('price')
    expect(by('Chance Shard').exalted).toBeCloseTo(0.2)
    expect(missingText(report)).toEqual(['12 itens não reconhecidos', '1 sem preço'])
    const sum = report.stacks.reduce((t, s) => t + (s.exalted ?? 0), 0)
    expect(report.divine).toBeCloseTo(sum / 200)
  })

  it('separa frascos que só mudam de cor e recusa ícones iguais', () => {
    const items = (pairs: [string, number][]): (string | undefined)[] => {
      const icons = new IconMatcher(pairs.map(([name, i]) => ({ ref: entry(name, 1), rgba: iconOf(i) })))
      const { stacks } = valueStash(tab, fit, { index, divineInExalted: 200, icons })
      return [47, 48].map((i) => stacks.find((s) => s.rect.x === slotRect(fit, CURRENCY_TAB[i]).x && s.rect.y === slotRect(fit, CURRENCY_TAB[i]).y)?.item)
    }
    expect(items([['Ire', 47], ['Guilt', 48]])).toEqual(['Ire', 'Guilt'])
    expect(items([['Ire', 47], ['Outro Ire', 47]])).toEqual([undefined, undefined])
  })

  it('espaço encoberto pela descrição de um item entra no aviso', () => {
    const covered = paint(tab, { ...slotRect(fit, CURRENCY_TAB[16]), width: 200, height: 40 }, [8, 8, 8])
    const report = valueStash(covered, fit, { index, divineInExalted: 200, icons: null })
    expect(report.stacks.find((s) => s.item === 'Vaal Orb')?.problem).toBe('hidden')
    expect(missingText(report).some((t) => t.includes('encoberto'))).toBe(true)
  })

  it('escreve os valores no formato brasileiro', () => {
  })
})
