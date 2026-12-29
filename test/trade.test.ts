import { describe, expect, it } from 'vitest'
import { parseItemText } from '../src/shared/itemText'
import { buildIndex } from '../src/shared/lookup'
import { priceCheck } from '../src/shared/priceCheck'
import { buildStatMatchers, buildTranslation, findBaseType, matchMods, namePairs, readMods, readOptions } from '../src/shared/tradeData'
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
  const t = buildTranslation(namePairs(enItems, ptItems, enStatic, ptStatic))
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
    const r = priceCheck(idx, item, { divineInExalted: 300 }, (n) => t.get(n.toLowerCase()))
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
      { id: 'implicit.rarity', group: 'implicit', text: '18% de raridade de itens encontrados aumentada', value: 18 },
      { id: 'explicit.life', group: 'explicit', text: '+128 de vida máxima', value: 128 },
      { id: 'explicit.fire', group: 'explicit', text: 'Adiciona 3 a 8 de dano de fogo a ataques', value: 5.5 },
      { id: 'explicit.str', group: 'explicit', text: '+25 à Força', value: 25 }
    ])
  })

  it('monta a busca do raro com base e mínimo de ~85%', () => {
    const q = buildTradeQuery(rare, matchMods(rare.lines, matchers)) as any
    expect(q.query.type).toBe('Anel de Safira')
    expect(q.query.stats[0].type).toBe('count')
    expect(q.query.stats[0].value.min).toBe(3)
    const relaxed = buildTradeQuery(rare, matchMods(rare.lines, matchers), { relaxed: true }) as any
    expect(relaxed.query.stats[0].value.min).toBe(2)
    expect(relaxed.query.stats[0].filters[0]).toEqual({ id: 'explicit.life' })
    // O implícito fica de fora (vem da base); sobram 3 explícitos.
    expect(q.query.stats[0].filters).toHaveLength(3)
    expect(q.query.stats[0].filters[0]).toEqual({ id: 'explicit.life', value: { min: 108 } })
    expect(q.sort).toEqual({ price: 'asc' })
  })

  it('resume preços', () => {
    expect(summarize([30, 15, 20, 40])).toEqual({ min: 15, median: 20, suggested: 20 })
    // Escada íngreme: com um a 8 à venda, ninguém paga 16.
    expect(summarize([2, 8, 16, 30])!.suggested).toBe(8)
    // Isca de 1 ex quando o resto está em 10+: ignorada.
    expect(summarize([1, 10, 12, 15])!.suggested).toBe(12)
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
    expect(matchMods(lines, matchers).map((m) => [m.id, m.text, m.value])).toEqual([
      ['explicit.attr', 'Requisitos de atributo reduzidos em 20%', -20],
      ['explicit.spirit', 'Espírito aumentado em 76%', 76],
      ['explicit.mana', '+33 de mana máximo', 33]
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

describe('item mágico com cópia detalhada', () => {
  const matchers = buildStatMatchers(
    {
      result: [
        {
          id: 'explicit',
          label: 'Explicit',
          entries: [
            { id: 'explicit.acc', text: '# de precisão', type: 'explicit' },
            { id: 'explicit.light', text: 'Campo de visão aumentado em #%', type: 'explicit' },
            { id: 'explicit.parry', text: 'Penalidade de Aparo dura +# segundo adicional', type: 'explicit' }
          ]
        },
        { id: 'implicit', label: 'Implicit', entries: [{ id: 'implicit.parry', text: 'Penalidade de Aparo dura +# segundo adicional', type: 'implicit' }] }
      ]
    },
    ['explicit', 'implicit']
  )
  const sword = parseItemText(`Classe do Item: Espadas de Uma Mão
Raridade: Mágico
Espada Mortuária do Caçador do Esplendor
--------
Dano Físico: 40-67
--------
Nível do Item: 73
--------
{ Modificador Implícito }
Penalidade de Aparo dura +1 segundo adicional
--------
{ Modificador de Prefixo "do Caçador"(Nível: 3) — Ataque }
+295(237-346) de precisão
{ Modificador de Sufixo "do Esplendor"(Nível: 1) — Ataque }
+45(41-60) de precisão
Campo de visão aumentado em 15%`)!

  it('implícito pelo cabeçalho, precisão somada (340) e base achada no nome', () => {
    const mods = matchMods(sword.lines, matchers)
    expect(mods.map((m) => [m.id, m.value])).toEqual([
      ['implicit.parry', 1],
      ['explicit.acc', 340],
      ['explicit.light', 15]
    ])
    const q = buildTradeQuery(sword, mods, { baseType: 'Espada Mortuária' }) as any
    expect(q.query.type).toBe('Espada Mortuária')
    expect(q.query.stats[0].filters).toEqual([
      { id: 'explicit.acc', value: { min: 289 } },
      { id: 'explicit.light', value: { min: 12 } }
    ])
  })
  it('acha a base mais longa contida no nome', () => {
    expect(findBaseType('Espada Mortuária do Caçador do Esplendor', ['Espada', 'Espada Mortuária', 'Arco'])).toBe('Espada Mortuária')
  })
})

describe('stats locais e itens brancos', () => {
  const matchers = buildStatMatchers(
    {
      result: [
        {
          id: 'explicit',
          label: 'Explicit',
          entries: [
            { id: 'explicit.acc_global', text: '# de precisão', type: 'explicit' },
            { id: 'explicit.acc_local', text: '# de precisão (Local)', type: 'explicit' }
          ]
        }
      ]
    },
    ['explicit']
  )
  it('arma usa o stat local; anel usa o global', () => {
    expect(matchMods(['+340 de precisão'], matchers, { preferLocal: true })[0].id).toBe('explicit.acc_local')
    expect(matchMods(['+340 de precisão'], matchers, { preferLocal: false })[0].id).toBe('explicit.acc_global')
  })
  it('item branco busca pela base com raridade normal', () => {
    const belt = parseItemText(`Classe do Item: Cintos
Raridade: Normal
Cinto de Utilidade
--------
Nível do Item: 72`)!
    const q = buildTradeQuery(belt, []) as any
    expect(q.query.type).toBe('Cinto de Utilidade')
    expect(q.query.filters.type_filters.filters.rarity.option).toBe('normal')
  })
  it('detecta arma pela propriedade de dano', () => {
    expect(parseItemText(`Classe do Item: Espadas
Raridade: Mágico
Espada
--------
Dano Físico: 40-67`)!.hasLocalMods).toBe(true)
    expect(parseItemText('Item Class: Bows\nRarity: Magic\nBow\n--------\nFire Damage: 40-67 (augmented)\nAttacks per Second: 1.20')!.hasLocalMods).toBe(true)
    expect(parseItemText('Classe do Item: Elmos\nRaridade: Mágico\nElmo\n--------\nEvasão: 151 (augmented)')!.hasLocalMods).toBe(true)
  })
  it('amuleto com armadura aumentada usa o atributo do personagem, não o da peça', () => {
    const list = [
      ['1062208444', 'Armadura aumentada em #% (Local)'],
      ['2866361420', 'Armadura aumentada em #%'],
      ['124859000', 'Evasão aumentada em #% (Local)'],
      ['2106365538', 'Evasão aumentada em #%']
    ].map(([id, text]) => ({ id: `explicit.stat_${id}`, text, type: 'explicit' }))
    const matchers = buildStatMatchers({ result: [{ id: 'explicit', label: '', entries: list }] }, ['explicit'])
    const ids = (text: string): string[] => {
      const item = parseItemText(text)!
      return readMods(item.lines, matchers, readOptions(item)).mods.map((m) => m.id)
    }
    const mods = 'Armadura aumentada em 15%\nEvasão aumentada em 20%'
    expect(ids(`Classe do Item: Amuletos\nRaridade: Raro\nSufocador da Ventania\nAmuleto de Heliotrópio\n--------\n${mods}`)).toEqual(['explicit.stat_2866361420', 'explicit.stat_2106365538'])
    expect(ids(`Classe do Item: Elmos\nRaridade: Raro\nNome\nElmo\n--------\nArmadura: 90\n--------\n${mods}`)).toEqual(['explicit.stat_1062208444', 'explicit.stat_124859000'])
  })
})

describe('busca com todos os mods', () => {
  it('allMods exige todos os mods com valor mínimo', async () => {
    const { buildTradeQuery: build } = await import('../src/shared/tradeQuery')
    const item = { rarity: 'Rare', baseType: 'Prismatic Ring', name: 'X', corrupted: false } as any
    const mods = [1, 2, 3, 4, 5].map((i) => ({ id: `explicit.s${i}`, group: 'explicit', text: '', value: 100 }))
    const q = build(item, mods as any, { allMods: true }) as any
    expect(q.query.stats[0].value.min).toBe(5)
    expect(q.query.stats[0].filters[0].value.min).toBe(85)
    expect((build(item, mods as any) as any).query.stats[0].value.min).toBe(4)
  })
})
