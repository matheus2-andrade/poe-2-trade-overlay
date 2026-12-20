import { describe, expect, it } from 'vitest'
import { parseItemText } from '../src/shared/itemText'
import { buildIndex } from '../src/shared/lookup'
import { priceCheck } from '../src/shared/priceCheck'
import { buildStatMatchers, buildTranslation, matchMods } from '../src/shared/tradeData'
import { buildTradeQuery, summarize } from '../src/shared/tradeQuery'

const enItems = {
  result: [
    {
      id: 'armour',
      label: 'Armour',
      entries: [
        { type: 'Leather Vest' },
        { type: 'Maraketh Cuirass', name: 'Titanrot Cataphract', flags: { unique: true } },
        { type: 'Silk Robe', name: 'Temporalis', flags: { unique: true } }
      ]
    }
  ]
}
const ptItems = {
  result: [
    {
      id: 'armour',
      label: 'Armadura',
      entries: [
        { type: 'Colete de Couro' },
        { type: 'Couraça Maraketh', name: 'Catafrato de Podridão Titânica', flags: { unique: true } },
        { type: 'Robe de Seda', name: 'Temporalis', flags: { unique: true } }
      ]
    }
  ]
}
const enStatic = { result: [{ id: 'Currency', label: 'Currency', entries: [{ id: 'divine', text: 'Divine Orb' }, { id: 'sep', text: 'x' }] }] }
const ptStatic = { result: [{ id: 'Currency', label: 'Itens', entries: [{ id: 'divine', text: 'Orbe Divino' }, { id: 'sep', text: 'y' }] }] }

const stats = {
  result: [
    {
      id: 'explicit',
      label: 'Explicit',
      entries: [
        { id: 'explicit.life', text: '# de vida máxima', type: 'explicit' },
        { id: 'explicit.lifepct', text: 'Vida máxima aumentada em #%', type: 'explicit' },
        { id: 'explicit.fire', text: 'Adiciona # a # de dano de fogo a ataques', type: 'explicit' },
        { id: 'explicit.str', text: '+# à Força', type: 'explicit' }
      ]
    },
    { id: 'implicit', label: 'Implicit', entries: [{ id: 'implicit.rarity', text: '#% de raridade de itens encontrados aumentada', type: 'implicit' }] }
  ]
}

describe('tradução', () => {
  const t = buildTranslation(enItems, ptItems, enStatic, ptStatic)
  it('traduz únicos, bases e moedas', () => {
    expect(t.get('catafrato de podridão titânica')).toBe('Titanrot Cataphract')
    expect(t.get('couraça maraketh')).toBe('Maraketh Cuirass')
    expect(t.get('orbe divino')).toBe('Divine Orb')
    expect(t.get('colete de couro')).toBe('Leather Vest')
  })
  it('acha o preço do único copiado em português', () => {
    const idx = buildIndex({
      version: 1,
      league: { id: 'L', name: 'L' },
      fetchedAt: '',
      divineInExalted: 300,
      failedCategories: [],
      items: [{ id: 'titanrot', name: 'Titanrot Cataphract', category: 'UniqueArmours', exalted: 30, divine: 0.1 }]
    })
    const item = parseItemText(`Classe do Item: Peitorais
Raridade: Único
Catafrato de Podridão Titânica
Couraça Maraketh
--------
Armadura: 958`)!
    const r = priceCheck(idx, item, (n) => t.get(n.toLowerCase()))
    expect(r.kind === 'priced' && r.entry.name).toBe('Titanrot Cataphract')
  })
})

describe('mods e busca', () => {
  const matchers = buildStatMatchers(stats, ['explicit', 'implicit'])
  const rare = parseItemText(`Classe do Item: Anéis
Raridade: Raro
Laço do Crepúsculo
Anel de Safira
--------
Nível do Item: 80
--------
18% de raridade de itens encontrados aumentada (implícito)
--------
+128 de vida máxima
Adiciona 3 a 8 de dano de fogo a ataques
+25 à Força
+10% à resistência a dano de frio (runa)`)!

  it('reconhece mods em português, com implícito e valores', () => {
    const mods = matchMods(rare.lines, matchers)
    expect(mods).toEqual([
      { id: 'implicit.rarity', text: '18% de raridade de itens encontrados aumentada', value: 18 },
      { id: 'explicit.life', text: '+128 de vida máxima', value: 128 },
      { id: 'explicit.fire', text: 'Adiciona 3 a 8 de dano de fogo a ataques', value: 5.5 },
      { id: 'explicit.str', text: '+25 à Força', value: 25 }
    ])
  })

  it('monta a busca do raro com base e mínimo de ~85%', () => {
    const q = buildTradeQuery(rare, matchMods(rare.lines, matchers)) as any
    expect(q.query.type).toBe('Anel de Safira')
    expect(q.query.stats[0].type).toBe('count')
    expect(q.query.stats[0].value.min).toBe(3)
    expect(q.query.stats[0].filters[1]).toEqual({ id: 'explicit.life', value: { min: 108 } })
    expect(q.sort).toEqual({ price: 'asc' })
  })

  it('resume preços', () => {
    expect(summarize([30, 10, 20, 40])).toEqual({ min: 10, median: 20 })
    expect(summarize([])).toBeNull()
  })
})

describe('robustez do reconhecimento', () => {
  const matchers = buildStatMatchers(
    {
      result: [
        {
          id: 'explicit',
          label: 'Explicit',
          entries: [
            { id: 'explicit.attr', text: 'Requisitos de atributo aumentados em #%', type: 'explicit' },
            { id: 'explicit.spirit', text: 'Espírito aumentado em #%', type: 'explicit' },
            { id: 'explicit.mana', text: '# de mana máximo', type: 'explicit' }
          ]
        }
      ]
    },
    ['explicit']
  )
  it('aceita espaço não separável, NFD e "reduzidos"', () => {
    const lines = ['Requisitos de atributo reduzidos em 20%', 'Espi\u0301rito aumentado em 76%', '+33\u00a0de mana máximo']
    expect(matchMods(lines, matchers)).toEqual([
      { id: 'explicit.attr', text: 'Requisitos de atributo reduzidos em 20%', value: -20 },
      { id: 'explicit.spirit', text: 'Espírito aumentado em 76%', value: 76 },
      { id: 'explicit.mana', text: '+33 de mana máximo', value: 33 }
    ])
  })
  it('valor negativo vira máximo na busca', () => {
    const item = parseItemText(`Classe do Item: Cetros
Raridade: Raro
Golpe Mente
Cetro Afivelado
--------
Requisitos de atributo reduzidos em 20%`)!
    const q = buildTradeQuery(item, matchMods(item.lines, matchers)) as any
    expect(q.query.stats[0].filters[0]).toEqual({ id: 'explicit.attr', value: { max: -17 } })
  })
})

describe('cópia detalhada do jogo (texto real do Matheus)', () => {
  const matchers = buildStatMatchers(
    {
      result: [
        {
          id: 'explicit',
          label: 'Explicit',
          entries: [
            { id: 'explicit.spirit', text: 'Espírito aumentado em #%', type: 'explicit' },
            { id: 'explicit.mana', text: '# de mana máximo', type: 'explicit' },
            { id: 'explicit.allies', text: 'Aliados em sua presença causam de # a # de dano de ataque físico adicionado', type: 'explicit' },
            { id: 'explicit.attr', text: 'Requisitos de atributo aumentados em #%', type: 'explicit' }
          ]
        }
      ]
    },
    ['explicit']
  )
  const mindBlow = parseItemText(`Classe do Item: Cetros
Raridade: Raro
Golpe Mente
Cetro Apertado
--------
Espírito: 176 (augmented)
--------
Requer: Nível 48, 52 (augmented) Int
--------
Nível do Item: 72
--------
Concede Habilidade: Coração de Gelo nível 16
--------
{ Modificador de Prefixo "do Ministro"(Nível: 4) }
Espírito aumentado em 24(23-26)%
+33(29-33) de mana máximo
{ Modificador de Prefixo "do Duque"(Nível: 3) }
Espírito aumentado em 52(51-55)%
{ Modificador de Prefixo "Recozido"(Nível: 4) — Dano, Físico, Ataque }
Aliados em sua presença causam de 7(6-10) a 15(12-17) de dano de ataque físico adicionado
{ Modificador de Sufixo "do Apto"(Nível: 4) }
Requisitos de atributo reduzidos em 20%
--------
Nota: ~b/o 1 divine`)!

  it('reconhece os 4 stats, soma o Espírito e ignora faixas e cabeçalhos', () => {
    expect(mindBlow).toMatchObject({ rarity: 'Rare', name: 'Golpe Mente', baseType: 'Cetro Apertado', lang: 'pt' })
    expect(matchMods(mindBlow.lines, matchers).map((m) => [m.id, m.value])).toEqual([
      ['explicit.spirit', 76],
      ['explicit.mana', 33],
      ['explicit.allies', 11],
      ['explicit.attr', -20]
    ])
  })
})
