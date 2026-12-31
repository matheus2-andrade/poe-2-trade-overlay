import { describe, expect, it } from 'vitest'
import { TradeClient } from '../src/main/trade/client'
import { baseCounts, baseFeatures, rareFeatures, rollQuality, tradeCategory, uniqueFeatures } from '../src/shared/itemFeatures'
import { parseItemText } from '../src/shared/itemText'
import { buildStatMatchers, readMods, readOptions, type TradeStatsData } from '../src/shared/tradeData'
import { baseSteps, buildFeatureQuery, lighten, rareSteps, settle, stepsFor, summarize, uniqueSteps } from '../src/shared/tradeQuery'
import { BEHEMOTH_PALM, DIRE_PILLAR, PALE_SOVEREIGN, VERTEX } from './fixtures/itens-en'

const e = (group: string, n: number, text: string) => ({ id: `${group}.stat_${n}`, text, type: group })
const statsPt: TradeStatsData = {
  result: [
    {
      id: 'explicit',
      label: '',
      entries: [
        e('explicit', 124859000, 'Evasão aumentada em #% (Local)'),
        e('explicit', 3299347043, '# de vida máxima'),
        e('explicit', 1050105434, '# de mana máximo'),
        e('explicit', 3372524247, '#% à resistência a dano de fogo'),
        e('explicit', 4220027924, '#% à resistência a dano de frio'),
        e('explicit', 2901986750, '#% a todas as resistências elementais'),
        e('explicit', 4080418644, '# à Força'),
        e('explicit', 1263695895, 'Campo de visão aumentado em #%'),
        e('explicit', 2614054500, 'Aumentos e reduções de campo de visão também\nse aplicam à intensidade do incêndio'),
        e('explicit', 1509134228, 'Dano físico aumentado em #%'),
        e('explicit', 210067635, 'Velocidade de ataque aumentada em #% (Local)'),
        e('explicit', 1, '# ao nível de todas as habilidades de projétil'),
        e('explicit', 3639275092, 'Requisitos de atributo aumentados em #%')
      ]
    },
    { id: 'implicit', label: '', entries: [e('implicit', 1263695895, 'Campo de visão aumentado em #%'), e('implicit', 3372524247, '#% à resistência a dano de fogo')] },
    { id: 'enchant', label: '', entries: [e('enchant', 3981240776, '# de espírito')] },
    { id: 'rune', label: '', entries: [e('rune', 3372524247, '#% à resistência a dano de fogo')] },
    { id: 'skill', label: '', entries: [{ id: 'skill.radiance', text: 'Concede Habilidade: Radiância nível #', type: 'skill' }] }
  ]
}
const ALL = ['explicit', 'implicit', 'desecrated', 'fractured', 'crafted', 'rune', 'enchant', 'skill']
const matchers = buildStatMatchers(statsPt, ALL)

const grief = (level: number, extra = ''): string => `Classe do Item: Elmos
Raridade: Único
Luto Radiante
Capuz de Renda
--------
Evasão: 151 (augmented)
--------
Requer: Nível 16, 25 Des
--------
Nível do Item: 77
--------
Concede Habilidade: Radiância nível ${level}
--------
{ Modificador Único }
Evasão aumentada em 87(80-100)%
{ Modificador Único }
+48(30-50) de vida máxima
{ Modificador Único }
+29(25-35)% à resistência a dano de fogo
{ Modificador Único }
Campo de visão aumentado em 30%
{ Modificador Único }
Aumentos e reduções de campo de visão também
se aplicam à intensidade do incêndio
--------
Nenhum homem queima só.${extra}`

const read = (text: string) => {
  const item = parseItemText(text)!
  const { mods, unread } = readMods(item.lines, matchers, readOptions(item))
  return { item, mods, unread }
}

describe('únicos', () => {
  it('lê o nível da habilidade e a faixa de cada rolagem', () => {
    const { item, mods, unread } = read(grief(20))
    const f = uniqueFeatures(item, mods)
    expect(unread).toEqual([])
    expect(f.map((x) => [x.id, x.value, x.exact])).toEqual(
      expect.arrayContaining([
        ['skill.radiance', 20, true],
        ['explicit.stat_124859000', 87, false],
        ['explicit.stat_3299347043', 48, false]
      ])
    )
    expect(rollQuality(f.find((x) => x.id === 'explicit.stat_3299347043')!)).toBeCloseTo(0.9)
  })

  it('exige igual ou melhor em tudo, e nunca afrouxa o nível da habilidade', () => {
    const { item, mods } = read(grief(20))
    const steps = uniqueSteps(uniqueFeatures(item, mods))
    const q = steps.map((s) => buildFeatureQuery(item, s.features, s) as any)
    const min = (i: number, id: string): number | undefined => q[i].query.stats[0].filters.find((x: any) => x.id === id)?.value.min
    expect(q[0].query).toMatchObject({ name: 'Luto Radiante', type: 'Capuz de Renda' })
    expect([min(0, 'skill.radiance'), min(0, 'explicit.stat_3299347043')]).toEqual([20, 48])
    expect([min(1, 'skill.radiance'), min(1, 'explicit.stat_3299347043')]).toEqual([20, 42])
    expect([min(2, 'skill.radiance'), min(2, 'explicit.stat_3299347043')]).toEqual([20, undefined])
  })

  it('conta o que a corrupção trouxe', () => {
    const { item, mods } = read(grief(18).replace('Evasão: 151 (augmented)', 'Evasão: 151 (augmented)\nSoquetes: S S').replace('{ Modificador Único }', '+27 de espírito (enchant)\n{ Modificador Único }') + '\n--------\nCorrompido')
    const f = uniqueFeatures(item, mods)
    expect(f).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'enchant.stat_3981240776', value: 27, exact: true }), expect.objectContaining({ id: 'rune_sockets', value: 2 })]))
    expect((buildFeatureQuery(item, f, { slack: { value: 0 } }) as any).query.filters.misc_filters.filters.corrupted.option).toBe('true')
  })
})

describe('raros', () => {
  const boots = `Classe do Item: Botas
Raridade: Raro
Passo Sombrio
Botas de Couro
--------
Qualidade: +10% (augmented)
Evasão: 220 (augmented)
--------
{ Modificador de Prefixo "do Ágil"(Nível: 3) }
Evasão aumentada em 60(56-67)%
{ Modificador de Prefixo "da Runa"(Nível: 3) }
+90(80-99) de vida máxima
{ Modificador de Prefixo "Azul"(Nível: 3) }
+40(35-44) de mana máximo
{ Modificador de Sufixo "x"(Nível: 3) }
+30(26-30)% à resistência a dano de fogo
{ Modificador de Sufixo "y"(Nível: 3) }
+12(10-12)% a todas as resistências elementais
{ Modificador de Sufixo "z"(Nível: 3) }
+20(17-20) à Força
--------
+10% à resistência a dano de fogo (runa)`

  it('soma vida e resistências como o trade e usa a defesa da peça', () => {
    const { item, mods } = read(boots)
    const f = rareFeatures(item, mods)
    const by = Object.fromEntries(f.map((x) => [x.id, x]))
    expect(by.ev.value).toBe(240)
    expect(by['pseudo.pseudo_total_life'].value).toBe(130)
    expect(by['pseudo.pseudo_total_elemental_resistance'].value).toBe(76)
    expect(by['pseudo.pseudo_total_mana'].minor).toBe(true)
    // A evasão % já está na evasão da peça.
    expect(by['explicit.stat_124859000']).toBeUndefined()
    const q = buildFeatureQuery(item, rareSteps(f)[0].features, { ...rareSteps(f)[0], category: tradeCategory(item.itemClass) }) as any
    expect(q.query.type).toBeUndefined()
    expect(q.query.filters.type_filters.filters.category.option).toBe('armour.boots')
    expect(q.query.filters.equipment_filters.filters.ev.min).toBe(220.8)
    expect(q.query.stats[0].filters.map((x: any) => x.id)).toEqual(['pseudo.pseudo_total_life', 'pseudo.pseudo_total_elemental_resistance', 'pseudo.pseudo_total_mana', 'pseudo.pseudo_total_attributes'])
    // Os fracos contam com folga e só saem na última comparação.
    expect(q.query.stats[0].filters[3].value).toEqual({ min: 12 })
    expect(rareSteps(f).at(-1)!.features.some((x) => x.minor)).toBe(false)
  })

  it('troca os mods de dano da arma pelo DPS', () => {
    const { item, mods } = read(`Classe do Item: Bestas
Raridade: Raro
Núcleo
Besta Gravada
--------
Dano Físico: 59-148 (augmented)
Dano Elétrico: 4-221 (augmented)
Ataques por Segundo: 1.40
--------
Dano físico aumentado em 90%
Velocidade de ataque aumentada em 12%
+3 ao nível de todas as habilidades de projétil`)
    const f = rareFeatures(item, mods)
    // Mesma conta do trade: 173,9 físico (com 20% de qualidade) + 157,5 elemental.
    expect(f.find((x) => x.id === 'dps')!.value).toBeCloseTo(331.4, 1)
    expect(f.map((x) => x.id)).toEqual(['dps', 'explicit.stat_1'])
    expect(f[1].exact).toBe(true)
  })

  it('reconhece as classes nas duas línguas e não inventa categoria', () => {
    expect(['Anéis', 'Rings', 'Peitorais', 'Espadas de Uma Mão', 'Cajados'].map(tradeCategory)).toEqual(['accessory.ring', 'accessory.ring', 'armour.chest', 'weapon.onesword', 'weapon.staff'])
    expect(tradeCategory('Joias')).toBeUndefined()
  })
})

describe('itens brancos', () => {
  const bow = (level: number, quality: number, sockets: string): any => {
    const item = parseItemText(`Classe do Item: Arcos
Raridade: Normal
Arco Belicista Excepcional
--------
Qualidade: +${quality}% (augmented)
Dano Físico: 60-90
Ataques por Segundo: 1.20
--------
Encaixes: ${sockets}
--------
Nível do Item: ${level}`)!
    const features = baseFeatures(item)
    return { features, q: (buildFeatureQuery(item, stepsFor(item, features)[0].features, { slack: { value: 0 }, baseType: item.name }) as any).query }
  }

  it('compara nível do item, qualidade e soquetes acima do comum', () => {
    const { q } = bow(84, 27, 'S S S')
    expect(q.type).toBe('Arco Belicista')
    expect(q.filters.type_filters.filters).toEqual({ rarity: { option: 'normal' }, ilvl: { min: 82 }, quality: { min: 27 } })
    expect(q.filters.equipment_filters.filters).toEqual({ rune_sockets: { min: 3 } })
  })

  it('o que qualquer um consegue fica de fora', () => {
    const { q, features } = bow(70, 20, 'S S')
    expect(q.filters.type_filters.filters).toEqual({ rarity: { option: 'normal' }, ilvl: { min: 70 } })
    expect(q.filters.equipment_filters).toBeUndefined()
    expect(baseSteps(features.filter((f: any) => !f.minor)).at(-1)!.features).toEqual([])
  })
})

describe('stats com o mesmo texto', () => {
  it('a busca aceita qualquer um deles', () => {
    const twins = buildStatMatchers({ result: [{ id: 'explicit', label: '', entries: [e('explicit', 7, '#% more Spell Damage'), e('explicit', 8, '#% more Spell Damage')] }] }, ALL)
    const item = parseItemText('Item Class: Wands\nRarity: Rare\nX\nWithered Wand\n--------\n46% more Spell Damage')!
    const q = buildFeatureQuery(item, rareFeatures(item, readMods(item.lines, twins).mods), { slack: { value: 0 } }) as any
    expect(q.query.stats).toEqual([{ type: 'count', value: { min: 1 }, filters: [{ id: 'explicit.stat_7', value: { min: 46 } }, { id: 'explicit.stat_8', value: { min: 46 } }] }])
  })
})

describe('runas, mods sem número e stats locais', () => {
  const both = (n: number, text: string) => [e('explicit', n, text), e('rune', n, text)]
  const lists: Record<string, string[]> = {
    en: ['# to Level of all Spell Skills', '# to Level of all Curse Skills', '#% increased Withered Magnitude', 'Can roll Decay modifiers', '# to Accuracy Rating', '# to Accuracy Rating (Local)', 'Has no Attribute Requirements', 'Skill Gems have no Attribute Requirements'],
    pt: ['# ao nível de todas as habilidades de magia', '# ao nível de todas as habilidades de maldição', 'Intensidade de Atrofia aumentada em #%', 'Pode gerar modificadores da Podridão', '# de precisão', '# de precisão (Local)', 'Não possui requisitos de atributo', 'Gemas de habilidade não têm requisitos de atributo']
  }
  const NUMBERS = [124131830, 805298720, 3973629633, 2547063279, 803737631, 691932474, 2739148464, 4245256219]
  const affinity = (pt: boolean) =>
    [
      ['1867001943|11', 'Grants Lesser Aegis Affinity', 'Concede Afinidade de Égide Menor'],
      ['3850797892|58', 'Grants Moderate Ruination Affinity', 'Concede Afinidade de Ruína Moderada'],
      ['2541588780|16', 'Grants Greater Arcana Affinity', 'Concede Afinidade Arcana Maior']
    ].map(([n, a, b]) => ({ id: `explicit.stat_${n}`, text: pt ? b : a, type: 'explicit' }))
  const matchersOf = (lang: 'en' | 'pt') => {
    const entries = lists[lang].flatMap((t, i) => both(NUMBERS[i], t))
    return buildStatMatchers({ result: ['explicit', 'rune'].map((id) => ({ id, label: '', entries: [...entries.filter((x) => x.type === id), ...(id === 'explicit' ? affinity(lang === 'pt') : [])] })) }, ALL)
  }
  const readAs = (text: string, lang: 'en' | 'pt' = 'en') => {
    const item = parseItemText(text)!
    return { item, ...readMods(item.lines, matchersOf(lang), readOptions(item)) }
  }

  it('cajado: as runas de nível entram na primeira comparação e saem nas seguintes', () => {
    const { item, mods } = readAs(DIRE_PILLAR)
    const f = rareFeatures(item, mods)
    expect(f.filter((x) => x.addon).map((x) => x.label)).toEqual(['+1 to Level of all Spell Skills', '+1 to Level of all Curse Skills'])
    const [equal, ...rest] = rareSteps(f)
    const q = buildFeatureQuery(item, equal.features, equal) as any
    expect(q.query.stats[0].filters.find((x: any) => x.id === 'rune.stat_124131830').value.min).toBeGreaterThan(0)
    expect(rest.every((s) => !s.features.some((x) => x.addon))).toBe(true)
  })

  it('luvas: precisão é o stat global, e "pode gerar" conta mesmo sem número', () => {
    const { item, mods } = readAs(BEHEMOTH_PALM)
    expect(mods.map((m) => m.id)).toContain('explicit.stat_803737631')
    expect(mods.map((m) => m.id)).not.toContain('explicit.stat_691932474')
    expect(rareFeatures(item, mods).filter((x) => x.addon).map((x) => x.id)).toEqual(['rune.stat_2547063279', 'rune.stat_3973629633'])
  })

  it('luvas em português: o mesmo', () => {
    const { item, mods } = readAs(`Classe do Item: Luvas
Raridade: Raro
Palma
Luvas Vaal
--------
Escudo de Energia: 234 (augmented)
--------
Pode gerar modificadores da Podridão (runa)
Intensidade de Atrofia aumentada em 20% (runa)
--------
{ Modificador de Prefixo }
+418 de precisão`, 'pt')
    expect(rareFeatures(item, mods).map((x) => [x.id, !!x.addon])).toEqual(
      expect.arrayContaining([['explicit.stat_803737631', false], ['rune.stat_2547063279', true], ['rune.stat_3973629633', true]])
    )
  })

  const PALE_PT = `Classe do Item: Joias
Raridade: Único
Exigência do Soberano Pálido
Diamante
--------
{ Modificador Único }
Concede Afinidade de Égide Menor — Valor não escalável
{ Modificador Único }
Concede Afinidade de Ruína Moderada — Valor não escalável
{ Modificador Único }
Concede Afinidade Arcana Maior — Valor não escalável`

  it('joia com mods sorteados: lê os três nas duas línguas e busca primeiro o par que mais vale', () => {
    for (const [text, lang] of [[PALE_SOVEREIGN, 'en'], [PALE_PT, 'pt']] as const) {
      const { item, mods, unread } = readAs(text, lang)
      expect(unread).toEqual([])
      const steps = uniqueSteps(uniqueFeatures(item, mods))
      expect(steps.map((s) => s.features.map((f) => f.id.split('|')[1]))).toEqual([['11', '58', '16'], ['58', '16'], ['11', '16'], ['11', '58'], ['16'], ['58'], ['11']])
    }
  })

  it('mods fixos de um único são reconhecidos, mas não viram filtro', () => {
    const { item, mods, unread } = readAs(VERTEX)
    expect(unread.filter((l) => /Requirements/.test(l))).toEqual([])
    expect(uniqueFeatures(item, mods).some((f) => /Requirements/.test(f.label))).toBe(false)
  })
})

describe('preço final', () => {
  it('dois anúncios muito diferentes: vale o mais barato', () => {
    expect(summarize([900, 39000])!.suggested).toBe(900)
  })

  it('lê faixas que vão de negativo a positivo (Aposta de Ventor)', () => {
    const item = parseItemText('Classe do Item: Anéis\nRaridade: Único\nAposta de Ventor\nAnel de Ouro\n--------\n{ Modificador Único }\n-22(-40-+40)% à resistência a dano de fogo\n{ Modificador Único }\n+10(-40-+40)% à resistência a dano de frio\n{ Modificador Único }\nEvasão reduzida em 11(25--25)%')!
    const evasion = { id: 'explicit.stat_2106365538', text: 'Evasão aumentada em #%', type: 'explicit' }
    const list = { result: [{ ...statsPt.result[0], entries: [...statsPt.result[0].entries, evasion] }] }
    const { mods, unread } = readMods(item.lines, buildStatMatchers(list, ALL), readOptions(item))
    expect(unread).toEqual([])
    expect(mods.map((m) => [m.value, m.range])).toEqual([[-22, [-40, 40]], [10, [-40, 40]], [-11, [-25, 25]]])
  })

  describe('mods de únicos escritos de outro jeito', () => {
    const list: TradeStatsData = {
      result: [
        {
          id: 'explicit',
          label: '',
          entries: [
            e('explicit', 554899692, '# espaço de patuá (Global)'),
            e('explicit', 2624631072, 'Magias têm # segundo ao tempo de conjuração total'),
            e('explicit', 3552135623, 'Evita #% do dano de ataques defletidos'),
            e('explicit', 2267564181, 'Requer mais # inimigos para estar cercado'),
            e('explicit', 474294393, 'Custo de mana das habilidades reduzido em #%'),
            e('explicit', 2023107756, 'Recupera #% de vida máxima ao matar'),
            e('explicit', 2424163939, 'Dano físico dos inimigos que atingem você é Sortudo')
          ]
        }
      ]
    }
    const own = buildStatMatchers(list, ALL)
    const read = (cls: string, ...mods: string[]) => {
      const item = parseItemText(`Classe do Item: ${cls}\nRaridade: Único\nNome\nBase\n--------\n${mods.map((m) => `{ Modificador Único }\n${m}`).join('\n')}`)!
      return { item, ...readMods(item.lines, own, readOptions(item)) }
    }

    it('plural, perda e redução', () => {
      const r = read('Peitorais', '+2(1-3) espaços de patuá', 'Magias têm +0.1(0.1-0.2) segundos ao tempo de conjuração total', '-7(-12--6)% à quantidade de dano evitado por deflexão', 'Requer 4(3-4) inimigos a menos para estar cercado', 'Custo de mana das habilidades aumentado em 10(5-10)%', 'Perde 1% de vida máxima ao matar')
      expect(r.unread).toEqual([])
      expect(r.mods.map((m) => m.value)).toEqual([2, 0.1, -7, -4, -10, -1])
      expect(uniqueFeatures(r.item, r.mods).map((f) => f.lowerBetter)).toEqual([false, false, false, true, false, false])
    })

    it('custo reduzido: mais é melhor', () => {
      const r = read('Anéis', 'Custo de mana das habilidades reduzido em 10(5-10)%')
      expect(uniqueFeatures(r.item, r.mods)[0]).toMatchObject({ value: 10, lowerBetter: false })
    })

    it('mod igual em todas as cópias não conta como falta (O Navio Naufragado)', () => {
      const r = read('Peitorais', 'Dano físico dos inimigos que atingem você é Azarado', 'Algo novo aumentado em 7(5-9)%')
      expect([r.unread.length, r.fixed]).toEqual([2, 1])
    })
  })

  it('o preço dos melhores é o teto', () => {
    expect(settle(100, 130)).toBe(130)
    expect(settle(100, 80)).toBe(80)
    expect(settle(100, 9000)).toBe(100)
    expect(settle(100, null)).toBe(100)
  })

  /** Trade de mentira: responde cada busca com os preços que a função der. */
  function fake(answer: (query: any) => number[]) {
    const searches: any[] = []
    let prices: number[] = []
    const json = (body: unknown) => ({ status: 200, ok: true, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) })
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url.includes('/data/stats')) return json(statsPt)
      if (url.includes('/data/')) return json({ result: [] })
      if (url.includes('/search/')) {
        const q = JSON.parse(init!.body!).query
        searches.push(q)
        try {
          prices = answer(q)
        } catch {
          return { ...json({ error: { message: 'Pergunta muito complexa. Por favor, reduza a quantidade de filtros usados.' } }), status: 400, ok: false }
        }
        return json({ id: 'x', total: prices.length, result: prices.map(String) })
      }
      return json({ result: prices.map((amount) => ({ listing: { price: { amount, currency: 'exalted' } } })) })
    }
    const client = new TradeClient(`/tmp/pricing-test-${Math.random()}`, fetchFn as never, () => 'teste')
    return { client, searches }
  }
  const minLevel = (q: any): number => q.stats[0].filters.find((f: any) => f.id === 'skill.radiance').value.min

  it('o mesmo único vale 2 ex no nível 18 e 27 divines no nível 20', async () => {
    const { client } = fake((q) => (minLevel(q) >= 20 ? [7800, 8100, 8100, 8400, 8400] : [2, 2, 2, 3, 3]))
    const price = async (level: number) => {
      const r = await client.search(parseItemText(grief(level))!, 'L', (a) => a)
      return r.kind === 'listings' && r.suggested
    }
    expect(await price(18)).toBe(2)
    expect(await price(20)).toBe(8100)
  })

  it('sem nenhum igual ou melhor, usa os um pouco piores e avisa; repetir não busca de novo', async () => {
    const { client, searches } = fake((q) => (q.stats[0].filters.some((f: any) => f.value.min === 48) ? [] : [20, 60, 70]))
    const item = parseItemText(grief(19))!
    const r = await client.search(item, 'L', (a) => a)
    expect(r).toMatchObject({ kind: 'listings', suggested: 60, compared: { basis: 'near', better: { total: 0, min: null } } })
    const n = searches.length
    await client.search(item, 'L', (a) => a)
    expect(searches.length).toBe(n)
  })

  it('joia com mods sorteados: vale o grupo mais caro, e ignora preço de um vendedor só', async () => {
    const entries = ['11 A', '58 B', '16 C'].map((x) => ({ id: `explicit.stat_1|${x.split(' ')[0]}`, text: `Concede Afinidade ${x.split(' ')[1]}`, type: 'explicit' }))
    statsPt.result[0].entries.push(...entries)
    const table: Record<string, number[]> = { '11,58,16': [], '58,16': [105, 105, 110], '11,16': [102, 105, 109], '11,58': [9999] }
    const { client, searches } = fake((q) => table[q.stats[0].filters.map((f: any) => f.id.split('|')[1]).join()] ?? [30, 30, 30])
    const item = parseItemText('Classe do Item: Joias\nRaridade: Único\nExigência\nDiamante\n--------\n{ Modificador Único }\nConcede Afinidade A\n{ Modificador Único }\nConcede Afinidade B\n{ Modificador Único }\nConcede Afinidade C')!
    const r = await client.search(item, 'L', (a) => a)
    expect(r).toMatchObject({ kind: 'listings', suggested: 105, compared: { basis: 'part', step: 1 } })
    expect(searches.length).toBe(4)
  })

  const amulet = (base: string) => parseItemText(`Classe do Item: Amuletos
Raridade: Raro
Pingente da Víbora
${base}
--------
Nível do Item: 70
--------
{ Modificador Implícito }
+10(10-15) de espírito
--------
{ Modificador de Prefixo }
+122 de vida máxima
{ Modificador de Sufixo }
+9% à resistência a dano de fogo`)!
  const solar = (q: any): boolean => q.type === 'Amuleto Solar'

  it('Amuleto Solar: compara primeiro com a mesma base', async () => {
    const { client, searches } = fake((q) => (solar(q) ? [8, 9, 10, 10, 12] : [1, 1, 1, 1]))
    const r = await client.search(amulet('Amuleto Solar'), 'L', (a) => a)
    expect(r).toMatchObject({ suggested: 9, compared: { basis: 'equal', step: 0, base: { name: 'Amuleto Solar', total: 5, used: true } } })
    expect(searches).toHaveLength(1)
    expect(searches[0].filters.type_filters.filters.category).toBeUndefined()
  })

  it('Amuleto Solar: com poucos da mesma base, abre para as outras e diz quantos eram', async () => {
    const { client } = fake((q) => (solar(q) ? [303, 1515, 1600] : [303, 303, 303, 303, 1515, 1600]))
    const r = await client.search(amulet('Amuleto Solar'), 'L', (a) => a)
    expect(r).toMatchObject({ suggested: 303, compared: { basis: 'equal', step: 1, base: { total: 3, min: 303, used: false } } })
  })

  it('com poucos anúncios de raros, o mais barato não é isca', async () => {
    const { client } = fake((q) => (solar(q) ? [] : [28, 106, 260]))
    expect(await client.search(amulet('Amuleto Solar'), 'L', (a) => a)).toMatchObject({ suggested: 28 })
    expect(summarize([28, 106, 260])?.suggested).toBe(106)
    // Cinco vezes abaixo do seguinte ainda é isca.
    expect(summarize([40, 200, 210], true)?.suggested).toBe(200)
  })

  it('com itens um pouco piores, vale o quarto mais barato', async () => {
    const { client } = fake((q) => (q.stats[0].filters.some((f: any) => f.value.min > 100) ? [] : [10, 20, 30, 40, 50, 60, 70, 80, 90]))
    expect(await client.search(amulet('Amuleto Solar'), 'L', (a) => a)).toMatchObject({ suggested: 30, compared: { basis: 'near' } })
  })

  it('a base conta quando o implícito não entra em nenhum total', () => {
    const counts = (text: string): boolean => {
      const { item, mods } = read(text)
      return baseCounts(item, mods)
    }
    const ring = (rarity: string, implicit: string): string => `Classe do Item: Anéis\nRaridade: ${rarity}\nLaço\nAnel\n--------\nNível do Item: 80\n--------\n{ Modificador Implícito }\n${implicit}\n--------\n{ Modificador de Prefixo }\n+100 de vida máxima`
    expect(counts(ring('Raro', 'Campo de visão aumentado em 10%'))).toBe(true)
    expect(counts(ring('Raro', '+30% à resistência a dano de fogo'))).toBe(false)
    expect(counts(ring('Único', 'Campo de visão aumentado em 10%'))).toBe(false)
  })

  it('implícito que entra num total: compara com a categoria toda', async () => {
    const { client, searches } = fake(() => [1, 1, 1])
    const counted = parseItemText('Classe do Item: Anéis\nRaridade: Raro\nLaço\nAnel de Rubi\n--------\nNível do Item: 80\n--------\n{ Modificador Implícito }\n+25% à resistência a dano de fogo\n--------\n{ Modificador de Prefixo }\n+100 de vida máxima')!
    const r = await client.search(counted, 'L', (a) => a)
    expect(r.kind === 'listings' && r.compared?.base).toBeUndefined()
    expect(searches[0].filters.type_filters.filters.category).toEqual({ option: 'accessory.ring' })
  })

  it('busca recusada por excesso de filtros: tira os fracos e tenta de novo', async () => {
    const { client, searches } = fake((q) => {
      if (q.stats[0].filters.some((f: any) => /mana/.test(f.id))) throw new Error('complexa')
      return [5, 6, 7]
    })
    const item = parseItemText('Classe do Item: Anéis\nRaridade: Raro\nLaço\nAnel de Rubi\n--------\nNível do Item: 80\n--------\n{ Modificador de Prefixo }\n+100 de vida máxima\n{ Modificador de Prefixo }\n+90 de mana máximo\n{ Modificador de Sufixo }\n+30% à resistência a dano de frio')!
    const r = await client.search(item, 'L', (a) => a)
    expect(r).toMatchObject({ suggested: 6, compared: { basis: 'equal', weak: 0, dropped: ['pseudo.pseudo_total_mana'] } })
    expect(searches).toHaveLength(2)
  })

  it('o que a busca recusou uma vez não é pedido de novo na comparação seguinte', async () => {
    const { client, searches } = fake((q) => {
      if (q.stats[0].filters.length > 2) throw new Error('complexa')
      return [5]
    })
    const item = parseItemText('Classe do Item: Anéis\nRaridade: Raro\nLaço\nAnel de Rubi\n--------\nNível do Item: 80\n--------\n{ Modificador de Prefixo }\n+100 de vida máxima\n{ Modificador de Prefixo }\n+90 de mana máximo\n{ Modificador de Sufixo }\n+30% à resistência a dano de frio')!
    await client.search(item, 'L', (a) => a)
    expect(searches.filter((q) => q.stats[0].filters.length > 2)).toHaveLength(1)
  })

  it('tira primeiro os fracos e guarda níveis de habilidade e o que é obrigatório', () => {
    const f = (id: string, more: object = {}) => ({ id, kind: 'stat' as const, label: id, value: 5, ...more })
    const two = { alternatives: ['x'] }
    const ids = (fs: { id: string }[]) => fs.map((x) => x.id)
    // Caso real de 31/12/2026: 4 filtros simples e 2 grupos foram recusados; 2 simples e 2 grupos passam.
    expect(ids(lighten([f('vida', { minor: true }), f('atributos', { minor: true }), f('armadura'), f('es'), f('espírito', two), f('crítico', two)]))).toEqual(['armadura', 'es', 'espírito', 'crítico'])
    expect(ids(lighten([f('usos', { required: true }), f('nível', { exact: true, ...two }), f('es'), f('espírito', two), f('crítico', two)]))).toEqual(['usos', 'nível', 'es', 'espírito'])
    // Já cabia pela conta e mesmo assim foi recusada: tira um.
    expect(ids(lighten([f('a'), f('b')]))).toEqual(['a'])
    expect(ids(lighten([f('a')]))).toEqual(['a'])
  })
})
