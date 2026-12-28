import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MapStore } from '../src/main/maps'
import { changeMaps, costMissing, costPerMap, currencyValue, fillCosts, mapsOf, netOf, summarize, type BatchCost, type MapAction } from '../src/shared/mapBatch'
import { EMPTY_LOG, endMap, startMap, type InventoryRead, type MapLog } from '../src/shared/mapSession'
import type { PriceSnapshot } from '../src/shared/types'

const rates = { divineInExalted: 100, chaosInExalted: 10 }
const snap = {
  divineInExalted: 100,
  items: [
    { id: 'chaos', name: 'Chaos Orb', category: 'Currency', exalted: 10, divine: 0.1 },
    { id: 'annul', name: 'Orb of Annulment', category: 'Currency', exalted: 50, divine: 0.5 }
  ]
} as PriceSnapshot
const value = currencyValue(snap)
const run = (log: MapLog, ...actions: MapAction[]): MapLog => actions.reduce((l, a) => changeMaps(l, a, value), log)
const read = (min: number, ex = 0): InventoryRead => ({ at: new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString(), counts: { Exalted: ex }, partial: false })
/** Um mapa de 5 minutos que rendeu `ex` Exalted. */
const play = (log: MapLog, min: number, ex: number): MapLog => endMap(startMap(log, read(min)), read(min + 5, ex), () => 1, 100)!.log
const cost = (index: number, patch: Partial<BatchCost>, id = 1): MapAction => ({ type: 'editCost', id, index, patch })

describe('lotes de mapas', () => {
  it('o lote novo recebe os próximos mapas até ser trocado', () => {
    let log = play(run(play(EMPTY_LOG, 0, 1), { type: 'create' }), 10, 1)
    log = play(run(log, { type: 'use', id: null }), 20, 1)
    expect(log.maps.map((m) => m.batch)).toEqual([undefined, 1, undefined])
    log = run(log, { type: 'assign', map: 1, batch: 1 }, { type: 'assign', map: 2, batch: null }, { type: 'assign', map: 3, batch: 99 })
    expect(log.maps.map((m) => m.batch)).toEqual([undefined, undefined, 1])
  })

  it('divide cada custo pelos mapas que ele dura, em qualquer moeda', () => {
    const log = run(
      EMPTY_LOG,
      { type: 'create' },
      { type: 'addCost', id: 1 },
      { type: 'addCost', id: 1 },
      { type: 'addCost', id: 1 },
      cost(0, { amount: 2.5, maps: 10 }),
      cost(1, { amount: 3, currency: 'chaos', maps: 1 }),
      cost(2, { amount: 1, currency: 'annul', maps: 5 })
    )
    // 250 ÷ 10 + 30 ÷ 1 + 50 ÷ 5
    expect(costPerMap(log.batches[0], rates)).toBeCloseTo(65)
    expect(costPerMap(run(log, { type: 'removeCost', id: 1, index: 1 }).batches[0], rates)).toBeCloseTo(35)
  })

  it('lucro, tempo e média sem o melhor mapa já saem sem o custo', () => {
    let log = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { amount: 2, maps: 10 }))
    log = play(play(play(log, 0, 30), 10, 50), 20, 400)
    expect(netOf(log, log.maps[0], rates)).toBeCloseTo(380)
    const sum = summarize(log, mapsOf(log, log.batches[0]), rates)
    expect(sum).toMatchObject({ maps: 3, minutes: 15, partial: 0 })
    expect(sum.exalted).toBeCloseTo(420)
    expect(sum.cost).toBeCloseTo(60)
    expect(sum.withoutBest).toBeCloseTo(20)
  })

  it('mapa em andamento ou nunca encerrado não entra na média nem no custo', () => {
    let log = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { amount: 1, maps: 1 }))
    log = startMap(startMap(play(log, 0, 300), read(10)), read(20))
    expect(summarize(log, log.maps, rates, read(21).at)).toMatchObject({ maps: 1, exalted: 200, cost: 100 })
  })

  it('compara pelo valor em Divine do dia, mesmo que o Exalted caia', () => {
    const log = play(run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { amount: 100, currency: 'exalted', maps: 1 })), 0, 300)
    expect(netOf(log, log.maps[0], { divineInExalted: 200 })).toBeCloseTo(400)
  })

  it('só valor ou moeda novos mudam a cotação guardada', () => {
    const log = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { amount: 10, currency: 'chaos' }))
    const later = (a: MapAction): number | undefined => changeMaps(log, a, () => 0.5).batches[0].costs[0].divine
    expect(later(cost(0, { label: 'Mapas', maps: 3 }))).toBe(0.1)
    expect(later(cost(0, { amount: 11 }))).toBe(0.5)
  })

  it('custo digitado sem preços fica de fora até a cotação chegar', () => {
    const none = currencyValue(null)
    let log = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 })
    log = changeMaps(log, cost(0, { amount: 10, currency: 'chaos', maps: 1 }), none)
    expect(costMissing(log.batches[0])).toBe(true)
    expect(fillCosts(log, none)).toBe(log)
    log = fillCosts(log, value)
    expect(costMissing(log.batches[0])).toBe(false)
    expect(costPerMap(log.batches[0], rates)).toBeCloseTo(100)
  })

  it('valores inválidos são corrigidos', () => {
    const log = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { amount: -5, maps: 0 }), { type: 'rename', id: 1, name: '  ' })
    expect(log.batches[0]).toMatchObject({ name: 'Lote 1', costs: [{ amount: 0, maps: 1 }] })
  })

  it('duplicar copia os custos sem os mapas', () => {
    let log = play(run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { amount: 2 })), 0, 1)
    log = run(log, { type: 'create', copy: 1 })
    expect(log).toMatchObject({ activeBatch: 2, batches: [{ id: 2, name: 'Lote 1 (cópia)', costs: [{ amount: 2 }] }, { id: 1 }] })
    expect(mapsOf(log, log.batches[0])).toEqual([])
  })

  it('apagar o lote mantém os mapas; apagar o histórico mantém os dos lotes', () => {
    const log = play(run(play(EMPTY_LOG, 0, 1), { type: 'create' }), 10, 1)
    expect(run(log, { type: 'clear' }).maps.map((m) => m.number)).toEqual([2])
    const removed = run(log, { type: 'remove', id: 1 })
    expect(removed).toMatchObject({ batches: [], activeBatch: null })
    expect(removed.maps.map((m) => m.batch)).toEqual([undefined, undefined])
  })

  it('o limite do histórico não tira mapas dos lotes', () => {
    let log = play(run(EMPTY_LOG, { type: 'create' }), 0, 1)
    log = run(log, { type: 'use', id: null })
    for (let i = 0; i < 210; i++) log = startMap(log, read(i))
    expect(log.maps.length).toBe(201)
    expect(log.maps.at(-1)).toMatchObject({ number: 1, batch: 1 })
  })
})

describe('arquivo dos mapas', () => {
  it('abre o arquivo antigo, sem lotes, e grava mudanças seguidas na ordem', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vaalet-'))
    const file = join(dir, 'maps.json')
    writeFileSync(file, JSON.stringify({ start: null, maps: [{ number: 1, startedAt: read(0).at }] }))
    const store = new MapStore(file, () => undefined)
    await store.load()
    expect(store.value).toMatchObject({ batches: [], activeBatch: null, maps: [{ number: 1 }] })
    const change = (a: MapAction): Promise<void> => store.set(changeMaps(store.value, a, value))
    await Promise.all([change({ type: 'create' }), change({ type: 'addCost', id: 1 }), change(cost(0, { amount: 7 }))])
    expect(JSON.parse(readFileSync(file, 'utf8')).batches[0].costs[0].amount).toBe(7)
    rmSync(dir, { recursive: true })
  })
})
