import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { createWorker } from 'tesseract.js'
import { describe, expect, it } from 'vitest'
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
})
