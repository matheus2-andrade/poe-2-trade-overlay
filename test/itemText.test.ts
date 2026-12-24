import { describe, expect, it } from 'vitest'
import { parseItemText } from '../src/shared/itemText'
import { priceCheck } from '../src/shared/priceCheck'
import { buildIndex } from '../src/shared/lookup'
import { ratesOf } from '../src/shared/money'
import type { PriceSnapshot } from '../src/shared/types'

const divine = `Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 3/20
--------
Randomises the numeric values of the random modifiers on an item
--------
Right click this item then left click on another item to apply it.`

const unique = `Item Class: Body Armours\r
Rarity: Unique\r
Temporalis\r
Silk Robe\r
--------\r
Energy Shield: 120\r
--------\r
Requires: Level 65\r
--------\r
Corrupted\r
`

const rare = `Item Class: Rings
Rarity: Rare
Dusk Loop
Sapphire Ring
--------
Item Level: 80`

const rune = `Item Class: Socketable
Rarity: Currency
Iron Rune
--------
Stack Size: 1,234/5000`

const snap: PriceSnapshot = {
  version: 1,
  league: { id: 'L', name: 'L' },
  fetchedAt: '',
  divineInExalted: 300,
  failedCategories: [],
  items: [
    { id: 'divine', name: 'Divine Orb', category: 'Currency', exalted: 300, divine: 1 },
    { id: 'iron-rune', name: 'Iron Rune', category: 'Runes', exalted: 0.5, divine: 0.0017 },
    { id: 't1', name: 'Temporalis', category: 'UniqueArmours', exalted: 446000, divine: 1440, volume: 14 },
    { id: 't2', name: 'Temporalis', category: 'UniqueArmours', exalted: 418000, divine: 1350, volume: 1, variant: 'corrompido' }
  ]
}

describe('parseItemText', () => {
  it('lê moeda com pilha', () => {
    expect(parseItemText(divine)).toMatchObject({ rarity: 'Currency', name: 'Divine Orb', stackSize: 3, corrupted: false })
  })
  it('lê único corrompido com CRLF', () => {
    expect(parseItemText(unique)).toMatchObject({ rarity: 'Unique', name: 'Temporalis', baseType: 'Silk Robe', corrupted: true })
  })
  it('lê pilha com separador de milhar', () => {
    expect(parseItemText(rune)!.stackSize).toBe(1234)
  })
  it('ignora texto que não é item', () => {
    expect(parseItemText('olá mundo')).toBeNull()
  })
})

describe('priceCheck', () => {
  const idx = buildIndex(snap)
  it('calcula unidade e total da pilha', () => {
    const r = priceCheck(idx, parseItemText(divine)!, ratesOf(snap))
    expect(r).toMatchObject({ kind: 'priced', unit: '1 div', total: '3 div' })
  })
  it('escolhe a variante corrompida do único', () => {
    const r = priceCheck(idx, parseItemText(unique)!, ratesOf(snap))
    expect(r.kind === 'priced' && r.entry.id).toBe('t2')
  })
  it('raro fica para verificar no trade', () => {
    expect(priceCheck(idx, parseItemText(rare)!, ratesOf(snap)).kind).toBe('rare')
  })
  it('runa com pilha grande', () => {
    const r = priceCheck(idx, parseItemText(rune)!, ratesOf(snap))
    expect(r).toMatchObject({ kind: 'priced', unit: '0,5 ex', total: '2,06 div' })
  })
})

describe('cliente em português com nomes em inglês', () => {
  const ptDivine = `Classe do Item: Moeda Empilhável
Raridade: Moeda
Divine Orb
--------
Tamanho da Pilha: 2/20`
  const ptUnique = `Classe do Item: Armaduras de Corpo
Raridade: Único
Temporalis
Silk Robe
--------
Corrompido`
  it('lê moeda', () => {
    expect(parseItemText(ptDivine)).toMatchObject({ rarity: 'Currency', name: 'Divine Orb', stackSize: 2 })
  })
  it('lê único corrompido', () => {
    expect(parseItemText(ptUnique)).toMatchObject({ rarity: 'Unique', name: 'Temporalis', corrupted: true })
  })
  // Rótulos do cliente em português, conferidos na lista do Exiled Exchange 2.
  const piece = (rarity: string, name: string, tail = ''): string => `Classe do Item: Elmos
Raridade: ${rarity}
${name}
--------
Evasão: 151
--------
${tail}`
  it('lê item sem identificação, com ou sem nível', () => {
    for (const t of ['Sem Identificação', 'Sem Identificação (Nível 3)', 'Unidentified (Tier 3)']) {
      expect(parseItemText(piece('Raro', 'Capuz de Renda', t))!.unidentified).toBe(true)
    }
    expect(parseItemText(piece('Raro', 'Capuz de Renda'))!.unidentified).toBeUndefined()
  })
  it('corrompido duas vezes também é corrompido', () => {
    for (const t of ['Corrompido Duas Vezes', 'Twice Corrupted']) expect(parseItemText(piece('Único', 'Dor Radiante\nCapuz de Renda', t))!.corrupted).toBe(true)
  })
  it('tira "Superior" e "Excepcional" do nome da base', () => {
    for (const n of ['Capuz de Renda Superior', 'Capuz de Renda Excepcional']) expect(parseItemText(piece('Normal', n))!.name).toBe('Capuz de Renda')
    expect(parseItemText(piece('Normal', 'Exceptional Lace Hood'))!.name).toBe('Lace Hood')
    expect(parseItemText(piece('Moeda', 'Orbe Superior'))!.name).toBe('Orbe Superior')
  })
  it('percebe item espelhado e santificado', () => {
    expect(parseItemText(piece('Raro', 'A\nCapuz de Renda', 'Espelhado'))).toMatchObject({ mirrored: true })
    expect(parseItemText(piece('Raro', 'A\nCapuz de Renda', 'Santificado'))).toMatchObject({ sanctified: true })
  })
})
