import { describe, expect, it } from 'vitest'
import { atLeast, formatPrice, gamePrice, inUnit, ratesOf, salePrice, signedPrice, stackText, totalText } from '../src/shared/money'

// Cotação real de 2026-12-23: 1 Divine ≈ 25 Caos ≈ 301 Exalted.
const now = { divineInExalted: 300.9, chaosInExalted: 11.918649 }

describe('moeda do valor', () => {
  it('Divine, senão Caos, senão Exalted', () => {
    expect(atLeast(40, now)).toBe('3,4 caos+')
    expect(atLeast(0.01, now)).toBe('0,1 ex+')
    expect(stackText(480, now)).toBe('1,60 div')
    expect(stackText(300.9, now)).toBe('1,00 div')
    expect(stackText(290, now)).toBe('24 caos')
    expect(stackText(40, now)).toBe('3,4 caos')
    expect(stackText(11.918649, now)).toBe('1 caos')
    expect(stackText(11, now)).toBe('11 ex')
    expect(stackText(0.4, now)).toBe('0,4 ex')
    expect(stackText(0.01, now)).toBe('< 0,1 ex')
  })

  it('pula o Caos quando a cotação não serve de degrau', () => {
    expect(inUnit(40, { divineInExalted: 300 }).unit).toBe('ex')
    expect(inUnit(40, { divineInExalted: 300, chaosInExalted: 0.8 }).unit).toBe('ex')
    expect(inUnit(40, { divineInExalted: 30, chaosInExalted: 35 }).unit).toBe('div')
    expect(inUnit(20, { divineInExalted: 30, chaosInExalted: 35 }).unit).toBe('ex')
    expect(inUnit(40, ratesOf(null)).unit).toBe('ex')
  })

  it('acompanha a cotação da coleta', () => {
    const snap = (chaos: number): any => ({ divineInExalted: 300, items: [{ id: 'chaos', category: 'Currency', exalted: chaos }] })
    expect(formatPrice(20, ratesOf(snap(10)))).toBe('2 caos')
    expect(formatPrice(20, ratesOf(snap(25)))).toBe('20 ex')
  })

  it('tabela, totais e lucro', () => {
    expect(formatPrice(597888.3, now)).toBe('1.987 div')
    expect(formatPrice(0.927, now)).toBe('0,927 ex')
    expect(totalText(14000, now)).toBe('46,53 div')
    expect(totalText(150, now)).toBe('13 caos')
    expect(signedPrice(-36, now)).toBe('−3 caos')
    expect(signedPrice(450, now)).toBe('+1,5 div')
  })

  it('telas do jogo: Exalted inteiro', () => {
    expect(gamePrice(0.2, now)).toBe('< 1 ex')
    expect(gamePrice(8.6, now)).toBe('9 ex')
    expect(gamePrice(18, now)).toBe('1,5 caos')
    expect(gamePrice(430, now)).toBe('1,4 div')
  })

  it('venda sugerida é inteira e não perde valor no arredondamento', () => {
    expect(salePrice(0.2, now)).toBe('1 ex')
    expect(salePrice(18, now)).toBe('18 ex (≈ 1,5 caos)')
    expect(salePrice(40, now)).toBe('3 caos')
    expect(salePrice(430, now)).toBe('36 caos (≈ 1,4 div)')
    expect(salePrice(950, now)).toBe('3 div')
  })
})
