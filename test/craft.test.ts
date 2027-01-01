import { describe, expect, it } from 'vitest'
import { checkCraft } from '../src/main/craft'
import { evaluate, judgeEssence, modClass, orbsFor, planCraft, planEssences, readAffixes, readCraft, targetsToPrice, type CraftPlan, type EssenceTable, type ModTable } from '../src/shared/craft'
import craftMods from '../src/shared/craftMods.json'
import essenceData from '../src/shared/essences.json'
import { parseItemText } from '../src/shared/itemText'
import { buildStatMatchers, type TradeStatsData } from '../src/shared/tradeData'
import type { TradeResult } from '../src/shared/types'

const TEXTS: [number, string, string][] = [
  [3299347043, '# to maximum Life', '# de vida máxima'],
  [3372524247, '#% to Fire Resistance', '#% à resistência a dano de fogo'],
  [4220027924, '#% to Cold Resistance', '#% à resistência a dano de frio'],
  [2923486259, '#% to Chaos Resistance', '#% à resistência a dano de caos'],
  [4080418644, '# to Strength', '# à Força'],
  [124859000, '#% increased Evasion Rating (Local)', 'Evasão aumentada em #% (Local)'],
  [53045048, '# to Evasion Rating (Local)', '# de evasão (Local)'],
  [983749596, '#% increased maximum Life', 'Vida máxima aumentada em #%'],
  [1509134228, '#% increased Physical Damage', 'Dano físico aumentado em #%']
]
const stats = (lang: 1 | 2): TradeStatsData => ({
  result: [{ id: 'explicit', label: '', entries: TEXTS.map((t) => ({ id: `explicit.stat_${t[0]}`, text: t[lang], type: 'explicit' })) }]
})
const en = buildStatMatchers(stats(1), ['explicit'])
const pt = buildStatMatchers(stats(2), ['explicit'])

const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
const table: ModTable = {
  date: '2026-12-28',
  mods: [
    ['Life', 'p', 60, 1000, '+(100-120) to maximum Life'],
    ['Life', 'p', 10, 1000, '+(10-20) to maximum Life'],
    ['Fire', 's', 71, 1000, '+(36-40)% to Fire Resistance'],
    ['Fire', 's', 1, 3000, '+(6-10)% to Fire Resistance'],
    ['Cold', 's', 71, 1000, '+(36-40)% to Cold Resistance'],
    ['Chaos', 's', 81, 250, '+(24-27)% to Chaos Resistance'],
    ['Strength', 's', 20, 1000, '+(13-16) to Strength'],
    ['Evasion', 'p', 60, 1000, '100% increased Evasion Rating'],
    ['FlatEvasion', 'p', 60, 1000, '+100 to Evasion Rating'],
    ['Unmeasured', 's', 1, 0, '(5-10)% increased Physical Damage']
  ],
  classes: { Rings: [0, 1, 2, 3, 4, 5, 6, 9], Boots_dex: all, Bows: [7], Claws: [9] }
}

const PRE = '{ Modificador de Prefixo "do Sufixo" (Nível: 1) }'
const SUF = '{ Modificador de Sufixo "Prefixo" (Nível: 1) }'
const ring = (mods: string[], extra = '', level = 82, rarity = 'Raro'): any =>
  parseItemText(`Classe do Item: Anéis\nRaridade: ${rarity}\nLaço\nAnel de Safira\n--------\nNível do Item: ${level}\n--------\n{ Modificador Implícito }\n+25(20-30)% à resistência a dano de frio\n--------\n${mods.join('\n')}${extra}`)!
const plan = (item: any): CraftPlan => {
  const p = planCraft(item, pt, en, table)
  if (typeof p === 'string') throw new Error(p)
  return p
}
const FULL_PREFIXES = [`${PRE}\n+110(100-120) de vida máxima`, `${PRE}\nmod a`, `${PRE}\nmod b`]
const fire = `${SUF}\n+38(36-40)% à resistência a dano de fogo`

describe('o que cabe no item', () => {
  it('conta prefixos e sufixos pelo cabeçalho, não pelo nome do afixo', () => {
    expect(readAffixes(ring([...FULL_PREFIXES, fire]).lines).map((a) => a.side)).toEqual(['p', 'p', 'p', 's'])
    expect(readAffixes(['Sufixo Profanado']).map((a) => a.side)).toEqual(['s'])
  })

  it('barra o que não dá para modificar ou avaliar', () => {
    const why = (i: any): unknown => planCraft(i, pt, en, table)
    expect(why(ring([fire], '\n--------\nCorrompido'))).toBe('state')
    expect(why(ring([fire], '\n--------\nEspelhado'))).toBe('state')
    expect(why(ring([...FULL_PREFIXES, fire, fire, fire]))).toBe('full')
    expect(why(ring(['+38% à resistência a dano de fogo']))).toBe('headers')
    expect(why(ring([], '', 82, 'Normal'))).toBe('rarity')
    expect(why(parseItemText(`Classe do Item: Garras\nRaridade: Raro\nX\nY\n--------\nNível do Item: 82\n--------\n${fire}`))).toBe('weights')
    expect(why(parseItemText(`Classe do Item: Joias\nRaridade: Raro\nX\nY\n--------\nNível do Item: 82\n--------\n${fire}`))).toBe('class')
  })

  it('todos os tipos da tabela de verdade têm chances medidas', () => {
    const real = craftMods as unknown as ModTable
    for (const [c, rows] of Object.entries(real.classes)) expect(rows.some((i) => real.mods[i][3]), c).toBe(true)
  })

  it('separa os escudos pela defesa', () => {
    const shield = (d: string, c = 'Escudos'): any => parseItemText(`Classe do Item: ${c}\nRaridade: Raro\nX\nY\n--------\n${d}`)
    expect(['Armadura: 90', 'Armadura: 50\nEvasão: 40', 'Armadura: 50\nEscudo de Energia: 20'].map((d) => modClass(shield(d)))).toEqual(['Tower_Shields', 'Targes', 'Crest_Shields'])
    // Nomes dos três tipos em português no poe2db.
    expect(modClass(shield('Armadura: 50\nEvasão: 40', 'Tarjas'))).toBe('Targes')
    expect(modClass(shield('Armadura: 90', 'Escudos Torreões'))).toBe('Tower_Shields')
  })

  it('tira os mods de lado cheio, família repetida e nível acima do item', () => {
    const p = plan(ring([...FULL_PREFIXES, fire], '', 80))
    expect(p.open).toEqual({ p: 0, s: 2 })
    expect([...new Set(p.pool.map((o) => o.family))]).toEqual(['Cold', 'Strength', 'Unmeasured'])
    // Força sozinha não valoriza; o frio soma no total de resistências (38 + 38).
    const res = p.targets.find((t) => t.label === 'Resistência elemental total')!
    expect(res.features.find((f) => f.id === 'pseudo.pseudo_total_elemental_resistance')!.value).toBe(76)
    expect(p.targets.some((t) => t.outcomes.some((o) => o.family === 'Strength'))).toBe(false)
  })

  it('refaz a defesa da peça com o mod novo', () => {
    const boots = parseItemText(`Classe do Item: Botas\nRaridade: Raro\nX\nY\n--------\nQualidade: +20% (augmented)\nEvasão: 240 (augmented)\n--------\nNível do Item: 82\n--------\n${PRE}\nEvasão aumentada em 100%`)!
    const p = plan(boots)
    // Base 100: (100 + 100) × 2 × 1,2. O aumento em % não repete, porque a família já está no item.
    expect(p.targets.find((t) => t.label === 'Evasão')!.features.find((f) => f.id === 'ev')!.value).toBeCloseTo(480)
    expect(p.pool.some((o) => o.family === 'Evasion')).toBe(false)
  })
})

describe('a conta', () => {
  const one = plan(ring([...FULL_PREFIXES, fire, `${SUF}\nmod c`]))
  const price = (v: number | null) => targetsToPrice(one).map((t) => ({ key: t.key, price: v }))
  const costs = (n: string): number => (n.startsWith('Perfect') ? 150 : n.startsWith('Greater') ? 10 : 1)

  it('presságio só com os dois lados livres', () => {
    expect(orbsFor('Rare', { p: 0, s: 1 }).map((o) => o.name)).toEqual(['Exalted Orb', 'Greater Exalted Orb', 'Perfect Exalted Orb'])
    expect(orbsFor('Rare', { p: 1, s: 1 })).toHaveLength(9)
    expect(orbsFor('Magic', { p: 1, s: 1 }).map((o) => o.name)).toEqual(['Regal Orb', 'Greater Regal Orb', 'Perfect Regal Orb'])
  })

  it('reprova quando o item pronto não vale mais que o de hoje', () => {
    const r = evaluate(one, 100, price(100), costs, 'x')
    expect(r.verdict).toBe('no')
    expect(r.after).toEqual([])
  })

  it('reprova só o orb caro demais para o ganho', () => {
    const r = evaluate(one, 100, price(130), costs, 'x')
    expect(r.choices.map((c) => c.verdict)).toEqual(['unsure', 'unsure', 'no'])
    expect(r.verdict).toBe('unsure')
    // Peso 1000 (frio) e 250 (caos) de 2250 com a Força; o mod sem medida fica fora.
    expect(r.choices[0].chance).toBeCloseTo(1250 / 2250)
  })

  it('nunca aprova, por maior que seja o ganho', () => {
    expect(evaluate(one, 1, price(1e6), costs, 'x').verdict).toBe('unsure')
  })

  it('sem preço para comparar, não reprova', () => {
    expect(evaluate(one, 100, price(null), costs, 'x')).toMatchObject({ verdict: 'unsure', thin: true })
    expect(evaluate(one, null, price(100), costs, 'x').verdict).toBe('unsure')
    expect(evaluate(one, 100, price(100), () => null, 'x')).toMatchObject({ verdict: 'unsure', choices: [] })
  })

  it('o nível mínimo corta mods fracos, mas a família continua podendo sair', () => {
    const p = plan(ring([`${PRE}\nmod a`, `${PRE}\nmod b`, `${PRE}\nmod c`, `${SUF}\nmod d`]))
    const fireKey = p.targets[0].key
    const chance = (name: string): number => evaluate(p, 1, [{ key: fireKey, price: 10 }], (n) => (n === name ? 1 : null), 'x').choices[0].chance
    // Comum: fogo e frio altos (2000) de 1000+3000+1000+250+1000. Perfeito: sai o fogo fraco, e a Força (nível 20) fica.
    expect(chance('Exalted Orb')).toBeCloseTo(2000 / 6250)
    expect(chance('Perfect Exalted Orb')).toBeCloseTo(2000 / 3250)
  })
})

describe('essências', () => {
  const essences: EssenceTable = {
    date: 'x',
    classes: {
      Rings: [
        ['Lesser Essence of the Body', false, 'p', 12, '+(30-39) to maximum Life'],
        ['Greater Essence of the Body', false, 'p', 43, '+(100-119) to maximum Life'],
        ['Greater Essence of Ruin', false, 's', 44, '+(16-19)% to Chaos Resistance'],
        ['Greater Essence of the Infinite', false, 's', 44, '+(25-27) to Strength'],
        ['Perfect Essence of Ruin', true, 's', 57, '+(20-23)% to Chaos Resistance'],
        ['Perfect Essence of the Body', true, 'p', 57, '+(120-130) to maximum Life']
      ]
    }
  }
  const costs: Record<string, number> = { 'Lesser Essence of the Body': 1, 'Greater Essence of the Body': 20, 'Greater Essence of Ruin': 5, 'Greater Essence of the Infinite': 1, 'Perfect Essence of Ruin': 50, 'Perfect Essence of the Body': 60 }
  const of = (item: any, cost = (n: string): number | null => costs[n] ?? null) => {
    const c = readCraft(item, pt, en, table)
    if (typeof c === 'string') throw new Error(c)
    return planEssences(c, essences, cost)
  }
  const strength = `${SUF}\n+15(13-16) à Força`

  it('no mágico, garante o mod sem tirar nada e junta as da mesma família', () => {
    const list = of(ring([fire], '', 82, 'Mágico'))
    expect(list.map((e) => [e.name, e.cost, e.cheapest, e.loses])).toEqual([
      ['Greater Essence of the Body', 20, 1, undefined],
      ['Greater Essence of Ruin', 5, 5, undefined]
    ])
    expect(list[0].features.find((f) => f.id.endsWith('life'))!.value).toBe(109)
  })

  it('no raro, conta quantos dos mods que podem sair fazem o preço', () => {
    const list = of(ring([`${PRE}\nmod a`, fire, strength]))
    // Com os dois lados livres sai qualquer um; a Força não faz o preço e o que o app não leu conta como importante.
    expect(list.map((e) => [e.name, e.loses])).toEqual([
      ['Perfect Essence of the Body', { matter: 2, total: 3 }],
      ['Perfect Essence of Ruin', { matter: 2, total: 3 }]
    ])
  })

  it('com o lado cheio, sai um mod desse lado; o fraturado fica', () => {
    const cold = `${SUF}\n+30(26-30)% à resistência a dano de frio`
    const locked = '{ Modificador de Sufixo Fraturado "x" (Nível: 1) }\n+38(36-40)% à resistência a dano de fogo'
    const list = of(ring([`${PRE}\nmod a`, locked, cold, strength]))
    expect(list.find((e) => e.name.endsWith('Ruin'))!.loses).toEqual({ matter: 1, total: 2 })
    expect(list.find((e) => e.name.endsWith('Body'))!.loses).toEqual({ matter: 2, total: 3 })
  })

  it('não repete a família que o item já tem, nem passa do nível do item, nem usa essência sem preço', () => {
    expect(of(ring([FULL_PREFIXES[0], fire])).map((e) => e.name)).toEqual(['Perfect Essence of Ruin'])
    expect(of(ring([fire], '', 50))).toEqual([])
    expect(of(ring([fire]), () => null)).toEqual([])
  })

  it('reprova só quando nem o dobro do ganho paga a mais barata', () => {
    const [life] = of(ring([fire], '', 82, 'Mágico'))
    expect(judgeEssence(life, 100, 100).verdict).toBe('no')
    expect(judgeEssence(life, 100, 101).verdict).toBe('unsure')
    expect(judgeEssence(life, 100, null).verdict).toBe('unsure')
    expect(judgeEssence(life, 1, 1e6).verdict).toBe('unsure')
    // Bom demais para ser verdade: não aprova nem mostra o valor.
    expect(judgeEssence(life, 4, 5242)).toMatchObject({ verdict: 'unsure', doubtful: true })
    expect(judgeEssence(life, 100, 200).doubtful).toBe(false)
    // Com poucos anúncios o valor não aparece, mas um preço baixo ainda reprova.
    expect(judgeEssence(life, 4, 5242, true)).toMatchObject({ verdict: 'unsure', few: true, doubtful: false })
    expect(judgeEssence(life, 100, 100, true).verdict).toBe('no')
  })

  it('todo tipo de item da tabela de mods tem as suas essências', () => {
    const t = essenceData as unknown as EssenceTable
    // O poe2db não lista essência nenhuma para as garras.
    for (const c of Object.keys((craftMods as unknown as ModTable).classes).filter((x) => x !== 'Claws')) expect(t.classes[c.replace(/(_(str|dex|int))+$/, '')]?.length, c).toBeGreaterThan(0)
    expect(Object.values(t.classes).flat().filter((r) => /[<>&]/.test(r[4]))).toEqual([])
  })
})

describe('buscas', () => {
  const listing = (suggested: number, rows = 5): TradeResult => ({ kind: 'listings', total: 5, min: suggested, median: suggested, suggested, url: '', rows: Array(rows).fill({ amount: 1, currency: 'ex', exalted: 1 }) })
  const run = (today: TradeResult, answers: TradeResult[], alive = () => true, item = ring([...FULL_PREFIXES, fire])) => {
    let n = 0
    const next = async (): Promise<TradeResult> => answers[Math.min(n++, answers.length - 1)]
    const trade = { ensureData: async () => undefined, statMatchers: (l: string) => (l === 'pt' ? pt : en), priceFeatures: next }
    return checkCraft(item, { trade: trade as never, today, league: 'L', toExalted: (a) => a, cost: () => 1, alive, onState: () => undefined, sleep: async () => undefined }).then((state) => ({ state, n }))
  }

  it('espera o limite do trade e segue', async () => {
    const { state } = await run(listing(100), [{ kind: 'wait', seconds: 8 }, listing(500)])
    expect(state).toMatchObject({ kind: 'done', orbs: { now: 100, verdict: 'unsure' } })
  })

  it('sem anúncios nos dois mods mais prováveis, não gasta o resto das buscas', async () => {
    expect(await run(listing(100), [listing(0, 0)])).toMatchObject({ n: 2, state: { kind: 'done', orbs: { thin: true, verdict: 'unsure' } } })
  })

  it('um ou dois anúncios não fazem preço', async () => {
    const { state } = await run(listing(300), [listing(31167, 2)])
    expect(state).toMatchObject({ kind: 'done', orbs: { after: [], thin: true } })
  })

  it('só mostra o valor com 15 anúncios ou mais', async () => {
    const after = async (total: number): Promise<any> => ((await run(listing(100), [{ ...listing(500), total } as TradeResult])).state as any).orbs.after[0]
    expect(await after(14)).toMatchObject({ price: 500, few: true })
    expect(await after(15)).toMatchObject({ price: 500, few: false })
  })

  it('com o item cheio, ainda avalia as essências, até três', async () => {
    const mods = [`${PRE}\nmod a`, `${PRE}\nmod b`, `${PRE}\nmod c`, fire, `${SUF}\nmod d`, `${SUF}\nmod e`]
    const full = parseItemText(`Classe do Item: Peitorais\nRaridade: Raro\nX\nY\n--------\nEvasão: 240\n--------\nNível do Item: 82\n--------\n${mods.join('\n')}`)!
    const { state, n } = await run(listing(100), [listing(100)], () => true, full)
    expect(state).toMatchObject({ kind: 'done', orbs: 'full', essences: { working: false, now: 100 } })
    const e = (state as any).essences
    expect(n).toBe(e.choices.length)
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThanOrEqual(3)
  })

  it('o limite do trade nas essências não apaga a conta dos orbs', async () => {
    const magic = ring([fire], '', 82, 'Mágico')
    const answers = [...Array(20)].map(() => listing(500))
    const orbs = targetsToPrice(planCraft(magic, pt, en, craftMods as unknown as ModTable) as CraftPlan).length
    answers[orbs] = { kind: 'wait', seconds: 300 } as never
    const { state } = await run(listing(100), answers, () => true, magic)
    expect(state).toMatchObject({ kind: 'done', orbs: { now: 100 }, essences: { choices: [], wait: 300 } })
  })

  it('espera longa demais ou etiqueta fechada: para de buscar', async () => {
    expect((await run(listing(100), [{ kind: 'wait', seconds: 300 }])).state).toEqual({ kind: 'wait', seconds: 300 })
    let left = 1
    expect(await run(listing(100), [listing(100)], () => left-- > 0)).toMatchObject({ state: null, n: 1 })
  })
})

it('a tabela de mods tem todos os tipos de item e nenhum HTML', () => {
  const t = craftMods as unknown as ModTable
  expect(Object.keys(t.classes)).toHaveLength(51)
  expect(t.mods.filter((m) => /[<>&]/.test(m[4]) || !/^[ps]$/.test(m[1]))).toEqual([])
  for (const list of Object.values(t.classes)) expect(list.every((i) => t.mods[i])).toBe(true)
})
