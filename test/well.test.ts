import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { createWorker } from 'tesseract.js'
import { describe, expect, it } from 'vitest'
import { priceWell } from '../src/main/well'
import { parseItemText } from '../src/shared/itemText'
import { buildStatMatchers } from '../src/shared/tradeData'
import type { TradeResult } from '../src/shared/types'
import { hasHiddenMod, optionTemplates, pickBest, readOption, wellSteps, withOption } from '../src/shared/well'
import { findWellOptions, optionPixels } from '../src/shared/wellScreen'

// Id, português e inglês, como o site de trade escreve.
const STATS: [string, string, string][] = [
  ['stat_3299347043', '# de vida máxima', '# to maximum Life'],
  ['stat_124859000', 'Armadura aumentada em #% (Local)', '#% increased Armour (Local)'],
  ['stat_2866361420', 'Armadura aumentada em #%', '#% increased Armour'],
  ['stat_3484657501', '# de armadura (Local)', '# to Armour (Local)'],
  ['stat_809229260', '# de armadura', '# to Armour'],
  ['stat_2881298780', '# a # de dano de espinhos físico', '# to # Physical Thorns damage'],
  ['stat_3639275092', 'Requisitos de atributo aumentados em #%', '#% increased Attribute Requirements'],
  ['stat_3336890334', 'Adiciona de # a # de dano elétrico', 'Adds # to # Lightning Damage'],
  ['stat_1', '# à resistência-limite a atordoamento', '# to Stun Threshold']
]
const matchers = (col: 1 | 2) =>
  buildStatMatchers({ result: ['explicit', 'desecrated'].map((g) => ({ id: g, label: '', entries: STATS.map((s) => ({ id: `${g}.${s[0]}`, text: s[col], type: g })) })) }, ['explicit', 'desecrated'])
const pt = matchers(1)
const en = matchers(2)

const plate = parseItemText(`Classe do Item: Peitorais
Raridade: Raro
Behemoth Carapace
Glorious Plate
--------
Armadura: 467
--------
Nível do Item: 80
--------
+149 de vida máxima
+182 à resistência-limite a atordoamento
--------
Leve este item ao Poço das Almas para revelar o modificador profanado`)!
const templates = optionTemplates(pt)
const option = (...lines: string[]) => withOption(plate, readOption(lines, templates, plate, pt)!, pt, en)

describe('leitura do Poço das Almas', () => {
  it('lê as três opções do print', async () => {
    const png = PNG.sync.read(readFileSync(join(__dirname, 'fixtures/poco-das-almas-pt.png')))
    // O botão Confirmar no recorte, como o OCR o acha na tela inteira.
    const areas = findWellOptions([{ text: 'CONFIRMAR', bbox: { x0: 233, y0: 287, x1: 324, y1: 297 } }], 1)!
    const worker = await createWorker('por', 1, { langPath: join(__dirname, '../node_modules/@tesseract.js-data/por/4.0.0'), cacheMethod: 'none', gzip: true })
    const read: string[] = []
    for (const area of areas) {
      const { data, width, height } = optionPixels({ data: png.data, width: png.width, height: png.height, order: 'rgba' }, area)
      const out = new PNG({ width, height })
      out.data = Buffer.from(data)
      const result = await worker.recognize(PNG.sync.write(out))
      read.push(readOption([result.data.text.trim()], templates, plate, pt)!.map((m) => m.text).join())
    }
    await worker.terminate()
    expect(read).toEqual(['Armadura aumentada em 65%', '64 a 142 de dano de espinhos físico', '+204 de armadura'])
  }, 30_000)

  it('sem o botão Confirmar, não é o Poço', () => {
    expect(findWellOptions([{ text: 'INVENTÁRIO', bbox: { x0: 0, y0: 500, x1: 90, y1: 510 } }], 1)).toBeNull()
  })

  it('reconhece o item com mod escondido', () => {
    expect(hasHiddenMod(plate)).toBe(true)
    const lines = (l: string) => hasHiddenMod({ ...plate, lines: [l] })
    expect([lines('Desecrated Prefix'), lines('{ Modificador de Sufixo "do Ocultamento" }'), lines('+149 de vida máxima')]).toEqual([true, true, false])
  })

  it('aceita erro de letra, mas não inventa um mod', () => {
    const read = (...l: string[]) => readOption(l, templates, plate, pt)?.map((m) => [m.text, m.value])
    expect(read('ARMADURA AUMENTADA EN 65%')).toEqual([['Armadura aumentada em 65%', 65]])
    expect(read('REQUISITOS DE ATRIBUTO REDUZIDOS EM 30%')).toEqual([['Requisitos de atributo reduzidos em 30%', -30]])
    expect(read('+204 DE ARMADURA', '+30 DE VIDA MÁXIMA')).toEqual([['+204 de armadura', 204], ['+30 de vida máxima', 30]])
    expect(read('64 A 142 DE DANO', 'DE ESPINHOS FÍSICO')).toEqual([['64 a 142 de dano de espinhos físico', 103]])
    expect(read('INVENTÁRIO COSMÉTICOS')).toBeUndefined()
    // Um número a menos do que o mod tem: leitura incompleta.
    expect(read('64 DE DANO DE ESPINHOS FÍSICO')).toBeUndefined()
  })
})

describe('o item com cada opção', () => {
  it('soma armadura fixa e em % na defesa da peça', () => {
    const ar = (o: ReturnType<typeof option>) => o.features.find((f) => f.id === 'ar')!.value
    // 467 vira 560,4 com os 20% de qualidade que o trade conta.
    expect(ar(option('ARMADURA AUMENTADA EM 65%'))).toBeCloseTo(924.7)
    expect(ar(option('+204 DE ARMADURA'))).toBeCloseTo(805.2)
  })

  it('soma o dano elétrico no DPS da arma', () => {
    const sword = parseItemText('Classe do Item: Espadas de Uma Mão\nRaridade: Raro\nPresa do Golem\nSabre\n--------\nDano Físico: 55-95\nAtaques por Segundo: 1.99\n--------\nNível do Item: 80\n--------\nSufixo Profanado')!
    const o = withOption(sword, readOption(['ADICIONA DE 3 A 70 DE DANO ELÉTRICO'], templates, sword, pt)!, pt, en)
    // 179,1 do dano físico com 20% de qualidade, mais 36,5 × 1,99.
    expect(o.features.find((f) => f.id === 'dps')!.value).toBeCloseTo(251.7)
    expect(o.gained).toContain('dps')
  })

  it('nunca deixa a opção de fora da comparação', () => {
    for (const o of [option('64 A 142 DE DANO DE ESPINHOS FÍSICO'), option('+204 DE ARMADURA')]) {
      expect(o.gained).toHaveLength(1)
      for (const step of wellSteps(o)) expect(step.features[0].id).toBe(o.gained[0])
    }
  })
})

describe('melhor opção', () => {
  it('só com todos os preços e diferença clara', () => {
    expect(pickBest([36, 10, 150])).toEqual({ kind: 'best', index: 2 })
    expect(pickBest([1, 1.4, 1])).toEqual({ kind: 'close' })
    expect(pickBest([100, 90, 5])).toEqual({ kind: 'close' })
    expect(pickBest([100, null, 5])).toEqual({ kind: 'unknown' })
  })

  const options = [option('ARMADURA AUMENTADA EM 65%'), option('64 A 142 DE DANO DE ESPINHOS FÍSICO'), option('+204 DE ARMADURA')]
  const listings = (total: number, price: number): TradeResult => ({ kind: 'listings', total, min: price, median: price * 2, suggested: price, url: '', rows: Array.from({ length: Math.min(total, 10) }, () => ({ amount: price, currency: 'ex', exalted: price })) })
  const run = (answers: TradeResult[], alive = () => true) => {
    const steps: string[] = []
    const waits: number[] = []
    const trade = { priceStep: async (_: unknown, step: { basis: string }) => { steps.push(step.basis); return answers.shift()! } }
    return priceWell(plate, options, { trade: trade as never, league: 'x', toExalted: () => null, alive, sleep: async (ms) => { waits.push(ms) } }).then((r) => ({ r, steps, waits }))
  }

  it('para na primeira comparação em que todas têm preço', async () => {
    const { r, steps } = await run([listings(50, 10), listings(40, 60), listings(9, 12)])
    expect(steps).toEqual(['equal', 'equal', 'equal'])
    expect(r).toEqual({ prices: [10, 60, 12], approx: false, verdict: { kind: 'best', index: 1 } })
  })

  it('afrouxa para todas quando falta anúncio para uma', async () => {
    const { r, steps } = await run([listings(50, 10), listings(1, 900), listings(20, 5), listings(20, 5), listings(20, 5)])
    expect(steps).toEqual(['equal', 'equal', 'wide', 'wide', 'wide'])
    expect(r).toEqual({ prices: [10, 10, 10], approx: true, verdict: { kind: 'close' } })
  })

  it('não dá preço nem ★ com meia dúzia de itens mais fracos', async () => {
    const few = (): TradeResult => ({ ...listings(3, 24), median: 1500 }) as TradeResult
    const { r } = await run([listings(0, 0), listings(40, 1), few(), listings(40, 1), few(), few()])
    expect(r).toMatchObject({ prices: [2, null, null], verdict: { kind: 'unknown' } })
  })

  it('espera o limite do trade, mas não para sempre', async () => {
    const short = await run([{ kind: 'wait', seconds: 5 }, listings(9, 10), listings(9, 60), listings(9, 12)])
    expect([short.waits, short.r?.verdict.kind]).toEqual([[5300], 'best'])
    const long = await run([{ kind: 'wait', seconds: 60 }])
    expect(long.r).toMatchObject({ wait: 60, prices: [null, null, null], verdict: { kind: 'unknown' } })
  })

  it('para de buscar quando o jogador esconde as etiquetas', async () => {
    expect(await run([], () => false)).toMatchObject({ r: null, steps: [] })
  })
})
