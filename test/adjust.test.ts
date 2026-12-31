import { describe, expect, it } from 'vitest'
import { TradeClient } from '../src/main/trade/client'
import { adjustRows, buildAdjustedQuery, listedAgo, MAX_FILTERS, parseLimit, startStep } from '../src/shared/adjust'
import type { Feature } from '../src/shared/itemFeatures'
import { parseItemText } from '../src/shared/itemText'
import { buildFeatureQuery, rareSteps } from '../src/shared/tradeQuery'

const ring = parseItemText(`Item Class: Rings
Rarity: Rare
Dusk Loop
Sapphire Ring
--------
Item Level: 80
--------
+100 to maximum Life
+40 to maximum Mana`)!
const features: Feature[] = [
  { id: 'explicit.life', kind: 'stat', label: 'Life', value: 100 },
  { id: 'explicit.cost', kind: 'stat', label: 'Cost', value: -20, lowerBetter: true },
  { id: 'dps', kind: 'equipment', label: 'DPS', value: 200 },
  { id: 'explicit.flag', kind: 'stat', label: 'Flag', value: null },
  { id: 'explicit.mana', kind: 'stat', label: 'Mana', value: 40, minor: true },
  { id: 'explicit.req', kind: 'stat', label: 'Requirements', value: -30, minor: true, lowerBetter: true }
]
const base = { category: 'accessory.ring', baseType: 'Sapphire Ring' }
const all = { sameBase: false, anyCorruption: false, oneMissing: false }

describe('janela ajustável', () => {
  it('começa com a mesma busca do Ctrl+D', () => {
    const rows = adjustRows(ring, features)
    expect(rows.map((r) => r.on)).toEqual([true, true, true, true, true, false])
    expect(rows[4].min).toBe(24)
    expect(buildAdjustedQuery(ring, features, { rows, ...all }, base)).toEqual(buildFeatureQuery(ring, rareSteps(features)[0].features, { ...rareSteps(features)[0], ...base }))
  })

  it('usa os atributos e limites escolhidos', () => {
    const rows = adjustRows(ring, features).map((r) => ({ ...r, on: false }))
    rows[4] = { ...rows[4], on: true, min: 30, max: 50 }
    rows[2] = { ...rows[2], on: true, min: null, max: null }
    const q = buildAdjustedQuery(ring, features, { rows, sameBase: true, anyCorruption: true, oneMissing: false }, base) as any
    expect(q.query.stats).toEqual([{ type: 'and', filters: [{ id: 'explicit.mana', value: { min: 30, max: 50 } }] }])
    expect(q.query.filters.equipment_filters.filters).toEqual({ dps: {} })
    expect(q.query.type).toBe('Sapphire Ring')
    expect(q.query.filters.type_filters.filters.category).toBeUndefined()
    expect(q.query.filters.misc_filters).toBeUndefined()
  })

  it('abre na comparação que deu resultado', () => {
    const near = adjustRows(ring, features, 1)
    expect([near[0].min, near[1].max]).toEqual([75, -15])
    const loose = adjustRows(ring, [...features, { id: 'explicit.x', kind: 'stat', label: '', value: 10 }], 3)
    expect(startStep(ring, [...features, { id: 'explicit.x', kind: 'stat', label: '', value: 10 }], 3).missing).toBe(1)
    expect(loose.every((r, i) => r.on === !features[i]?.minor)).toBe(true)
    const q = buildAdjustedQuery(ring, features, { rows: near, ...all, oneMissing: true }, base) as any
    expect(q.query.stats[0]).toMatchObject({ type: 'count', value: { min: 3 } })
  })

  it('o que o site recusou vem desmarcado', () => {
    expect(adjustRows(ring, features, 0, ['explicit.mana']).map((r) => r.on)).toEqual([true, true, true, true, false, false])
  })

  it('não marca mais atributos do que o site aceita', () => {
    const many = Array.from({ length: 15 }, (_, i): Feature => ({ id: `s${i}`, kind: 'stat', label: '', value: 1 }))
    expect(adjustRows(ring, many).filter((r) => r.on)).toHaveLength(MAX_FILTERS)
  })

  it('lê os limites digitados e a idade do anúncio', () => {
    expect(['12,5', ' 7 ', '', '-3', 'abc', '1,2,3'].map(parseLimit)).toEqual([12.5, 7, null, -3, undefined, undefined])
    const now = Date.parse('2026-12-24T12:00:00Z')
    expect(['2026-12-24T11:59:40Z', '2026-12-24T11:20:00Z', '2026-12-24T07:00:00Z', '2026-12-23T11:00:00Z', '2026-12-20T12:00:00Z', undefined].map((d) => listedAgo(d, now))).toEqual(['agora', '40 min', '5 h', '1 dia', '4 dias', '—'])
  })
})

describe('busca ajustada no trade', () => {
  function client(fetchStatus = 200) {
    let searches = 0
    const json = (body: unknown, status = 200) => ({ status, ok: status < 400, headers: { get: () => null }, json: async () => body, text: async () => JSON.stringify(body) })
    const stats = { result: [{ id: 'explicit', label: '', entries: [{ id: 'explicit.stat_3299347043', text: '# to maximum Life', type: 'explicit' }] }] }
    const fetchFn = async (url: string) => {
      if (url.includes('/data/stats')) return json(stats)
      if (url.includes('/data/')) return json({ result: [] })
      if (url.includes('/search/')) return json({ id: `q${++searches}`, total: 2, result: ['a', 'b'] })
      const listing = (name: string, amount: number, currency: string) => ({ listing: { indexed: '2026-12-24T07:00:00Z', account: { name }, price: { amount, currency } } })
      return json({ result: [listing('x', 5, 'exalted'), listing('y', 1, 'divine')] }, fetchStatus)
    }
    return { trade: new TradeClient(`/tmp/adjust-test-${Math.random()}`, fetchFn as never, () => 'teste'), count: () => searches }
  }
  const toEx = (n: number, c: string): number => (c === 'divine' ? n * 300 : n)
  const search = { id: 1, rows: [{ on: true, min: 90, max: null }], ...all }

  it('devolve os anúncios e não repete a mesma busca', async () => {
    const { trade, count } = client()
    const r = await trade.searchAdjusted(ring, search, 'L', toEx)
    expect(r).toMatchObject({ kind: 'listings', total: 2, rows: [{ amount: 5, currency: 'ex', exalted: 5, indexed: '2026-12-24T07:00:00Z' }, { amount: 1, currency: 'div', exalted: 300 }] })
    await trade.searchAdjusted(ring, search, 'L', toEx)
    expect(count()).toBe(1)
    await trade.searchAdjusted(ring, { ...search, rows: [{ on: true, min: 80, max: null }] }, 'L', toEx)
    expect(count()).toBe(2)
  })

  it('limite na leitura dos anúncios vira "espere"', async () => {
    expect(await client(429).trade.searchAdjusted(ring, search, 'L', toEx)).toEqual({ kind: 'wait', seconds: 60 })
  })
})
