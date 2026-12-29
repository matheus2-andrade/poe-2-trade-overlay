import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { createWorker } from 'tesseract.js'
import { describe, expect, it } from 'vitest'
import { isGemLine, matchGemLine, missingGemLevel, rewardGem } from '../src/shared/gems'
import { parseItemText } from '../src/shared/itemText'
import type { Img } from '../src/shared/stashTab'
import { buildTradeQuery } from '../src/shared/tradeQuery'
import { cropName, findChoiceNames } from '../src/shared/choiceRows'
import { binarize, foldText, ScreenMatcher, type NameCandidate, type OcrLine } from '../src/shared/screenMatch'

const runes: NameCandidate[] = [
  ['Runa de Salvaguarda da Proteção', 'Greater Rune of Ward'],
  ['Runa da Inspiração Maior', 'Greater Rune of Inspiration'],
  ['Runa da Inspiração', 'Rune of Inspiration'],
  ['Runa do Renascimento Maior', 'Greater Rune of Rebirth'],
  ['Runa do Renascimento', 'Rune of Rebirth'],
  ['Runa da Visão Maior', 'Greater Rune of Vision'],
  ['Runa da Visão', 'Rune of Vision'],
  ['Runa de Ferro', 'Iron Rune'],
  ['Orbe Exaltado', 'Exalted Orb'],
  ['Orbe Divino', 'Divine Orb'],
  ['Exalted Orb', 'Exalted Orb']
].map(([display, en]) => ({ display, en }))

const expected = [
  'Greater Rune of Ward',
  'Greater Rune of Inspiration',
  'Greater Rune of Rebirth',
  'Greater Rune of Vision',
  'Rune of Inspiration',
  'Rune of Rebirth',
  'Rune of Vision',
  'Exalted Orb'
]

const box = { x0: 0, y0: 0, x1: 10, y1: 10 }
const line = (text: string): OcrLine => ({ text, bbox: box })

describe('reconhecimento de nomes lidos por OCR', () => {
  const matcher = new ScreenMatcher(runes)

  it('normaliza acentos e pontuação', () => {
    expect(foldText(' Runa da  Visão: ')).toBe('runa da visao')
  })

  it('acha os nomes nas linhas reais (com lixo dos ícones) da tela de runas', () => {
    // Saída do tesseract no print do Matheus (1x, preto e branco).
    const ocr = [
      'x',
      '[149] ão 1 Runa de Salvaguarda da Proteção If6',
      'é) Es 1 Runa da Inspiração Maior SE',
      '[132] [e] 1 Runa do Renascimento Maior ;',
      "EI [&i 1 Runa da Visão Maior '",
      'Ee) 7 Runa da Inspiração | S',
      '[53] [&] 1 Runa do Renascimento Ff % |',
      "| DIS) 1 Runa da Visão '6g\"",
      'EE 1 Orbe Exaltado | fe',
      '*bbe. mk'
    ].map(line)
    const found = matcher.matchLines(ocr)
    expect(found.map((m) => m.candidate.en)).toEqual(expected)
    expect(found[0].quantity).toBe(1)
  })

  it('tolera letras trocadas pelo OCR', () => {
    expect(matcher.matchLine(line('PAIN 1 Runa da Visã: [EE'))?.candidate.en).toBe('Rune of Vision')
    expect(matcher.matchLine(line('1 Runa do Renascimenta Maior'))?.candidate.en).toBe('Greater Rune of Rebirth')
  })

  it('lê a quantidade antes do nome', () => {
    const m = matcher.matchLine(line('3x Orbe Exaltado'))
    expect(m?.candidate.en).toBe('Exalted Orb')
    expect(m?.quantity).toBe(3)
  })

  it('ignora linhas sem nome conhecido', () => {
    expect(matcher.matchLine(line('Combinações de Formas Rúnicas'))).toBeNull()
    expect(matcher.matchLine(line('Runa'))).toBeNull()
  })
})

const gems = new ScreenMatcher(
  [
    ['Céu em Queda', 'Skyfall'],
    ['Cascata Triskelion', 'Triskelion Cascade'],
    ['Alívio Rúnico', 'Runic Reprieve'],
    ['Fluxos Energéticos', 'Leylines'],
    ['Troca de Ânimo', 'Animus Exchange'],
    ['Runas Curativas', 'Healing Runes']
  ].map(([display, en]) => ({ display, en }))
)

describe('gemas', () => {
  it('separa o nível do nome, sem virar quantidade', () => {
    const g = matchGemLine(line('” Nível da Habilidade 20: cêu em Queda óN'), gems)
    expect([g?.match.candidate.en, g?.kind, g?.level, g?.match.quantity]).toEqual(['Skyfall', 'skill', 20, 1])
  })

  it('sem nível legível, não inventa um', () => {
    expect(matchGemLine(line('Habilidade: Céu em Queda'), gems)).toMatchObject({ kind: 'skill', level: undefined })
    expect(matchGemLine(line('Nível da Habilidade 2O: Céu em Queda'), gems)?.level).toBeUndefined()
    expect(matchGemLine(line('Nível da Habilidade 80: Céu em Queda'), gems)?.level).toBeUndefined()
  })

  it('gema não lapidada segue na tabela de preços, sempre no nível certo', () => {
    const uncut = [18, 19, 20].map((n) => ({ display: `Gema de Habilidade Não Lapidada (Nível ${n})`, en: `Uncut Skill Gem (Level ${n})` }))
    const m = new ScreenMatcher(uncut)
    for (const n of [18, 19, 20]) {
      const l = line(`1 Gema de Habilidade Não Lapidada (Nível ${n})`)
      expect(isGemLine(l)).toBe(false)
      expect(m.matchLine(l)?.candidate.en).toBe(`Uncut Skill Gem (Level ${n})`)
    }
    expect(m.matchLine(line('1 Gema de Habilidade Não Lapidada (Nível 17)'))).toBeNull()
  })

  it('busca no trade só o mesmo nível', () => {
    expect(buildTradeQuery(rewardGem('Skyfall', 20), []).query).toEqual({
      status: { option: 'securable' },
      type: 'Skyfall',
      filters: { misc_filters: { filters: { gem_level: { min: 20, max: 20 }, corrupted: { option: 'false' } } } }
    })
    const copied = parseItemText('Classe do Item: Gemas de Habilidade\nRaridade: Gema\nCéu em Queda\n--------\nNível: 19\nQualidade: +20% (augmented)\n--------\nCorrompido')!
    expect(buildTradeQuery(copied, []).query).toMatchObject({
      filters: { type_filters: { filters: { quality: { min: 20 } } }, misc_filters: { filters: { gem_level: { min: 19, max: 19 }, corrupted: { option: 'true' } } } }
    })
  })

  it('só gema de reforço pode ser buscada sem nível', () => {
    expect(missingGemLevel({ ...rewardGem('Skyfall'), itemClass: 'Gemas de Habilidade' })).toBe(true)
    expect(missingGemLevel(rewardGem('Skyfall', 20))).toBe(false)
    expect(missingGemLevel({ ...rewardGem('Healing Runes'), itemClass: 'Support Gems' })).toBe(false)
  })
})

async function ocrFixture(file: string): Promise<OcrLine[]> {
  const png = PNG.sync.read(readFileSync(join(__dirname, 'fixtures', file)))
  const out = new PNG({ width: png.width, height: png.height })
  out.data = Buffer.from(binarize(new Uint8Array(png.data), 'rgba', png.width, png.height))
  const worker = await createWorker('por', 1, {
    langPath: join(__dirname, '../node_modules/@tesseract.js-data/por/4.0.0'),
    cachePath: join(__dirname, '../.cache/ocr'),
    gzip: true
  })
  try {
    const { data } = await worker.recognize(PNG.sync.write(out), {}, { blocks: true })
    const lines: OcrLine[] = []
    for (const b of data.blocks ?? [])
      for (const p of b.paragraphs)
        for (const l of p.lines) lines.push({ text: l.text, bbox: l.bbox, words: l.words.map((w) => ({ text: w.text, bbox: w.bbox })) })
    return lines
  } finally {
    await worker.terminate()
  }
}

describe('OCR de verdade nos prints do Matheus', () => {
  it('lê e reconhece as 8 opções da tela de runas', async () => {
    const found = new ScreenMatcher(runes).matchLines(await ocrFixture('runas-pt.png'))
    expect(found.map((m) => m.candidate.en)).toEqual(expected)
  }, 60_000)

  it('põe a etiqueta logo depois do nome, mesmo com o cenário do jogo ao lado', async () => {
    // Painel à esquerda (nomes terminam em x≈515) e o jogo à direita.
    const list = [...runes, { display: 'Orbe do Joalheiro Maior', en: "Greater Jeweller's Orb" }, { display: 'Liga Ciclônica', en: 'Cyclonic Alloy' }]
    const found = new ScreenMatcher(list).matchLines(await ocrFixture('runas2-pt.png'))
    expect(found.map((m) => [m.candidate.en, m.quantity])).toEqual([
      ["Greater Jeweller's Orb", 1],
      ['Cyclonic Alloy', 1],
      ['Exalted Orb', 3]
    ])
    const rows = [219, 266, 313]
    found.forEach((m, i) => {
      expect(m.bbox.x1).toBeGreaterThan(500)
      expect(m.bbox.x1).toBeLessThan(530)
      expect(Math.abs((m.bbox.y0 + m.bbox.y1) / 2 - rows[i])).toBeLessThan(12)
    })
  }, 60_000)

  it('lê as gemas da tela de formas rúnicas, com o nível', async () => {
    const found = (await ocrFixture('gemas-pt.png')).map((l) => matchGemLine(l, gems)).filter((g) => g !== null)
    expect(found.map((g) => [g.match.candidate.en, g.kind, g.level])).toEqual([
      ['Skyfall', 'skill', 20],
      ['Triskelion Cascade', 'skill', 20],
      ['Runic Reprieve', 'skill', 20],
      ['Leylines', 'skill', 20],
      ['Animus Exchange', 'skill', 20],
      ['Healing Runes', 'support', undefined],
      ['Skyfall', 'skill', undefined]
    ])
    for (const g of found) expect(Math.abs(g.match.bbox.x1 - 514)).toBeLessThan(15)
  }, 60_000)
})

describe('combinações da Expedição, um nome por vez', () => {
  const names = (list: string[]): NameCandidate[] => list.map((en) => ({ display: en, en }))
  const all = [
    ...runes,
    ...names(['Orb of Alchemy', 'Chaos Orb', 'Greater Chaos Orb', 'Runic Alloy', 'Regal Orb', 'Greater Regal Orb', 'Blazing Flux', 'Lesser Robust Rune', 'Robust Rune', 'Lesser Desert Rune', 'Desert Rune', "Blacksmith's Whetstone"])
  ]
  const load = (file: string): Img => ({ ...PNG.sync.read(readFileSync(join(__dirname, 'fixtures', file))), order: 'rgba' })

  async function readNames(file: string): Promise<OcrLine[]> {
    const img = load(file)
    const worker = await createWorker('por', 1, {
      langPath: join(__dirname, '../node_modules/@tesseract.js-data/por/4.0.0'),
      cachePath: join(__dirname, '../.cache/ocr'),
      gzip: true
    })
    try {
      const lines: OcrLine[] = []
      for (const bbox of findChoiceNames(img, 1)) {
        const crop = cropName(img, bbox, 1)
        const png = new PNG({ width: crop.width, height: crop.height })
        png.data = Buffer.from(crop.data)
        lines.push({ text: (await worker.recognize(PNG.sync.write(png))).data.text.trim(), bbox })
      }
      return lines
    } finally {
      await worker.terminate()
    }
  }

  it.each([
    ['combinacoes-en.png', [['Orb of Alchemy', 1], ['Chaos Orb', 1], ['Exalted Orb', 2], ['Runic Alloy', 1], ['Regal Orb', 1], ['Exalted Orb', 1]]],
    // Blazing Flux tem os símbolos numa linha e o nome na de baixo.
    ['combinacoes-fluxo-en.png', [['Blazing Flux', 1], ['Lesser Robust Rune', 1], ['Lesser Desert Rune', 1], ["Blacksmith's Whetstone", 2]]],
    ['runas-pt.png', expected.map((en) => [en, 1])]
  ])('lê todas as opções e quantidades de %s', async (file, want) => {
    const found = new ScreenMatcher(all).matchLines(await readNames(file))
    expect(found.map((m) => [m.candidate.en, m.quantity])).toEqual(want)
    for (const m of found) expect(Math.abs(m.bbox.x1 - 536)).toBeLessThan(5)
  })

  it('lê as gemas com os símbolos em cima do nome', async () => {
    const found = (await readNames('gemas-pt.png')).map((l) => l.text)
    expect(found).toEqual([
      'Nível da Habilidade 20: Céu em Queda',
      'Nível da Habilidade 20: Cascata Triskelion',
      'Nível da Habilidade 20: Alívio Rúnico',
      'Nível da Habilidade 20: Fluxos Energéticos',
      'Nível da Habilidade 20: Troca de Ânimo',
      'Reforço: Runas Curativas',
      'Habilidade: Céu em Queda'
    ])
  })

  it('não confunde outras telas com a de combinações', () => {
    for (const f of ['ritual-inventario-pt.png', 'espolios-pt.png', 'poco-das-almas-pt.png', 'aba-especiais-pt.png', 'aba-moedas-pt.png', 'inventario-cheio-pt.png'])
      expect(findChoiceNames(load(f), 1)).toEqual([])
  })
})
