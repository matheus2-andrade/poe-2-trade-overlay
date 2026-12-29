import { describe, expect, it } from 'vitest'
import { TradeClient } from '../src/main/trade/client'
import type { Feature } from '../src/shared/itemFeatures'
import { rareFeatures } from '../src/shared/itemFeatures'
import { parseItemText } from '../src/shared/itemText'
import { buildStatMatchers, readMods } from '../src/shared/tradeData'
import { buildUpgradeQuery, compareItems, listedFeatures, missingFeatures, orient, singles, suggestedMin, upgradeRows, wantedFeatures } from '../src/shared/upgrade'

const TEXTS: [number, string][] = [
  [3299347043, '# to maximum Life'],
  [3372524247, '#% to Fire Resistance'],
  [4220027924, '#% to Cold Resistance'],
  [2923486259, '#% to Chaos Resistance'],
  [2901986750, '#% to all Elemental Resistances'],
  [2891184298, '#% increased Cast Speed'],
  [1050105434, '# to maximum Mana'],
  [3465022881, '#% to Lightning and Chaos Resistances'],
  [99927264, '#% reduced Shock Duration on you']
]
const stats = { result: [{ id: 'explicit', label: '', entries: TEXTS.map(([n, text]) => ({ id: `explicit.stat_${n}`, text, type: 'explicit' })) }] }
const en = buildStatMatchers(stats, ['explicit'])
const table = {
  date: '',
  mods: [
    ['Life', 'p', 1, 1, '+(120-139) to maximum Life'],
    ['Fire', 's', 1, 1, '+(6-10)% to Fire Resistance'],
    ['Fire', 's', 82, 1, '+(41-45)% to Fire Resistance'],
    ['Chaos', 's', 81, 1, '+(24-27)% to Chaos Resistance'],
    ['Cast', 's', 60, 1, '(19-20)% increased Cast Speed'],
    ['Mana', 'p', 60, 1, '+(150-164) to maximum Mana']
  ] as never,
  classes: { Rings: [0, 1, 2, 3, 4, 5] }
}
const ring = parseItemText(`Item Class: Rings
Rarity: Rare
Dusk Loop
Sapphire Ring
--------
Item Level: 80
--------
{ Prefix Modifier }
+70 to maximum Life
{ Suffix Modifier }
+30% to Cold Resistance
--------
Corrupted`)!
const mine = rareFeatures(ring, readMods(ring.lines, en).mods)
const CHAOS = 'pseudo.pseudo_total_chaos_resistance'
const FIRE = 'pseudo.pseudo_total_fire_resistance'
const LIFE = 'pseudo.pseudo_total_life'

describe('busca de melhoria', () => {
  it('oferece só o que o item não tem, com metade do melhor valor', () => {
    const missing = missingFeatures(ring, en, en, table)
    expect(missing.map((f) => [f.id, suggestedMin(f)])).toEqual([
      [CHAOS, 12],
      [FIRE, 21],
      ['explicit.stat_2891184298', 9],
      ['pseudo.pseudo_total_mana', 78]
    ])
    expect(missing[2].label).toBe('#% increased Cast Speed')
  })

  it('pede o que manter e o que falta, dentro do orçamento em Exalted', () => {
    const missing = missingFeatures(ring, en, en, table)
    const rows = upgradeRows(mine).map((r) => (r.id === LIFE ? { ...r, limit: 90 } : r))
    const wanted = wantedFeatures(mine, missing, { rows, add: [{ id: CHAOS, min: 15 }] })
    const search = { budget: 600, first: CHAOS, anyCorruption: false }
    const q = buildUpgradeQuery(ring, wanted, search, { category: 'accessory.ring' }) as any
    expect(q.query.stats).toEqual([
      { type: 'and', filters: [{ id: LIFE, value: { min: 90 } }, { id: 'pseudo.pseudo_total_elemental_resistance', value: { min: 30 } }, { id: CHAOS, value: { min: 15 } }] }
    ])
    // Sem moeda: o site converte. E a melhoria pode ser mexida, mesmo com o item atual corrompido.
    expect(q.query.filters.trade_filters.filters.price).toEqual({ max: 600 })
    expect(q.query.filters.misc_filters.filters.corrupted).toEqual({ option: 'false' })
    expect(q.sort).toEqual({ [`stat.${CHAOS}`]: 'desc' })
    const cheap = buildUpgradeQuery(ring, wanted, { ...search, budget: null, first: null }, { category: 'accessory.ring', recent: true }) as any
    expect(cheap.sort).toEqual({ price: 'asc' })
    expect(cheap.query.filters.trade_filters.filters).toEqual({ indexed: { option: '1day' } })
    const recent = buildUpgradeQuery(ring, wanted, search, { recent: true }) as any
    expect(Object.keys(recent.query.filters.trade_filters.filters)).toEqual(['indexed', 'price'])
  })

  it('mostra o que se ganha e o que se perde', () => {
    const other = listedFeatures(ring, { explicitMods: [{ description: '+100 to maximum Life' }, { description: '+20% to [Resistances|Chaos Resistance]' }, '+25% to Fire Resistance', '15% increased Cast Speed'] }, en)
    const changes = compareItems([...mine, ...singles(readMods(ring.lines, en).mods)], other, [CHAOS])
    expect(changes.map((c) => [c.kind, c.text, c.diff, c.good])).toEqual([
      ['new', 'Resistência a caos 20', null, true],
      ['changed', 'Vida total 100', 30, true],
      ['changed', 'Resistência elemental total 25', -5, false],
      ['new', '15% increased Cast Speed', null, true]
    ])
    const none = listedFeatures(ring, { explicitMods: ['+100 to maximum Life'] }, en)
    expect(compareItems(mine, none, []).map((c) => [c.kind, c.good])).toEqual([['changed', true], ['lost', false]])
  })

  it('resistência dupla conta nos dois totais, como no site', () => {
    const mods = readMods(['{ Suffix Modifier }', '+15% to Lightning and Chaos Resistances'], en).mods
    expect(rareFeatures(ring, mods).map((f) => [f.id, f.value])).toEqual([['pseudo.pseudo_total_elemental_resistance', 15], [CHAOS, 15]])
    expect(singles(mods).map((f) => [f.id, f.value])).toEqual([['pseudo.pseudo_total_lightning_resistance', 15]])
  })

  it('redução com stat próprio conta como ganho', () => {
    const shock: Feature = { id: 's', kind: 'stat', label: '45% reduced Shock Duration on you', value: 45, lowerBetter: true }
    expect(orient([shock])[0].lowerBetter).toBe(false)
    expect(orient([{ ...shock, value: -45 }])[0].lowerBetter).toBe(true)
  })
})

describe('busca de melhoria no trade', () => {
  function client(totals: number[], error?: string) {
    const bodies: any[] = []
    const json = (body: unknown, status = 200) => ({ status, ok: status < 400, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) })
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url.includes('/data/stats')) return json(stats)
      if (url.includes('/data/')) return json({ result: [] })
      if (url.includes('/search/')) {
        bodies.push(JSON.parse(init!.body!))
        if (error) return json({ error: { message: error } }, 400)
        const total = totals[bodies.length - 1] ?? 0
        return json({ id: `q${bodies.length}`, total, result: total ? ['a', 'b'] : [] })
      }
      const one = (name: string) => ({
        listing: { indexed: '2026-12-24T07:00:00Z', account: { name }, price: { amount: 2, currency: 'divine' } },
        item: { baseType: 'Ruby Ring', requirements: [{ type: 62, values: [['64', 0]] }], explicitMods: [{ description: '+100 to maximum Life' }] }
      })
      return json({ result: [one('x'), one('x')] })
    }
    return { trade: new TradeClient(`/tmp/upgrade-test-${Math.random()}`, fetchFn as never, () => 'teste'), bodies }
  }
  const search = { id: 1, rows: upgradeRows(mine), add: [], budget: null, first: null, anyCorruption: false }
  const toEx = (n: number): number => n * 300

  it('mostra todos os anúncios, até do mesmo vendedor, e não repete a busca', async () => {
    const { trade, bodies } = client([2])
    const r = await trade.searchUpgrade(ring, search, 'L', toEx)
    expect(r).toMatchObject({ kind: 'upgrades', total: 2, oneMissing: false, rows: [{ name: 'Ruby Ring', level: 64, exalted: 600 }, {}] })
    await trade.searchUpgrade(ring, search, 'L', toEx)
    expect(bodies).toHaveLength(1)
  })

  it('sem nada igual, busca a quem falta um atributo', async () => {
    const { trade, bodies } = client([0, 5])
    expect(await trade.searchUpgrade(ring, search, 'L', toEx)).toMatchObject({ kind: 'upgrades', total: 5, oneMissing: true })
    expect(bodies[1].query.stats[0]).toMatchObject({ type: 'count', value: { min: 1 } })
    expect(await client([0, 0]).trade.searchUpgrade(ring, search, 'L', toEx)).toMatchObject({ kind: 'upgrades', total: 0, oneMissing: false })
  })

  it('explica a recusa do site e só vale para raros e mágicos de equipamento', async () => {
    const { trade } = client([], 'Query is too complex. Please reduce the amount of filters used.')
    expect(await trade.searchUpgrade(ring, search, 'L', toEx)).toMatchObject({ kind: 'error', message: expect.stringContaining('atributos demais') })
    expect(await trade.describeUpgrade({ ...ring, rarity: 'Unique' })).toBeUndefined()
    expect(await trade.describeUpgrade({ ...ring, itemClass: 'Jewels' })).toBeUndefined()
    expect(await trade.describeUpgrade(ring)).toBeDefined()
  })
})
