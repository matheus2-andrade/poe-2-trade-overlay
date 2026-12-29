import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { MapStore } from '../src/main/maps'
import { changeMaps, costMissing, costPerMap, currencyValue, draftBatch, fillCosts, mapMissing, mapsOf, netOf, summarize, webLink, type BatchCost, type MapAction, type MapPatch } from '../src/shared/mapBatch'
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
    log = run(log, { type: 'editMaps', maps: [1], patch: { batch: 1 } }, { type: 'editMaps', maps: [2, 3], patch: { batch: null } }, { type: 'editMaps', maps: [3], patch: { batch: 99 } })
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
    const [draft] = draftBatch(log, () => 1.5, log.batches[0]).batches
    expect(draft.costs[0].divine).toBe(1.5)
    log = run(log, { type: 'create', name: draft.name, costs: draft.costs })
    expect(log).toMatchObject({ activeBatch: 2, batches: [{ id: 2, name: 'Lote 1 (cópia)', costs: [{ amount: 2 }] }, { id: 1 }] })
    expect(mapsOf(log, log.batches[0])).toEqual([])
  })

  it('o rascunho vira lote só ao criar, sem as linhas em branco', () => {
    let draft = draftBatch(EMPTY_LOG, value)
    draft = run(draft, { type: 'rename', id: 1, name: 'Abismo' }, { type: 'addCost', id: 1 }, cost(1, { amount: 3 }), { type: 'use', id: null })
    const [{ name, costs }] = draft.batches
    const log = run(EMPTY_LOG, { type: 'create', name, costs, use: false })
    expect(log).toMatchObject({ activeBatch: null, batches: [{ id: 1, name: 'Abismo', costs: [{ id: 1, amount: 3 }] }] })
    expect(log.batches[0].costs).toHaveLength(1)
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

describe('edição dos mapas', () => {
  const edit = (maps: number[], patch: MapPatch): MapAction => ({ type: 'editMaps', maps, patch })
  /** Lote com tabuletas a 20 ex e mapas a 10 ex por mapa. */
  const batch = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, { type: 'addCost', id: 1 }, cost(0, { amount: 2, maps: 10 }), cost(1, { amount: 1, currency: 'chaos', maps: 1 }))

  it('mapa que não gasta tabuleta paga só o resto, e a média do lote acompanha', () => {
    let log = play(play(batch, 0, 100), 10, 100)
    log = run(log, edit([2], { uses: { cost: 1, on: false } }))
    expect(log.maps.map((m) => netOf(log, m, rates))).toEqual([90, 70])
    expect(summarize(log, log.maps, rates)).toMatchObject({ maps: 2, exalted: 160, cost: 40 })
    log = run(log, edit([2], { uses: { cost: 1, on: true } }))
    expect(netOf(log, log.maps[0], rates)).toBe(70)
    expect(log.maps[0].skip).toBeUndefined()
  })

  it('apagar um custo não deixa o próximo herdar a exceção; trocar de lote também limpa', () => {
    let log = run(play(batch, 0, 100), edit([1], { uses: { cost: 2, on: false } }), { type: 'removeCost', id: 1, index: 1 }, { type: 'addCost', id: 1 }, cost(1, { amount: 1, currency: 'chaos', maps: 1 }))
    expect(netOf(log, log.maps[0], rates)).toBe(70)
    log = run(log, edit([1], { uses: { cost: 1, on: false } }), { type: 'create' }, edit([1], { batch: 2 }))
    expect(log.maps[0]).toMatchObject({ batch: 2, skip: undefined })
  })

  it('mapa perdido conta o custo mesmo sem encerrar, e o próximo aperto começa outro', () => {
    let log = startMap(play(batch, 0, 100), read(10))
    log = run(log, edit([2], { lost: true }))
    expect(log.start).toBeNull()
    expect(netOf(log, log.maps[0], rates)).toBe(-30)
    expect(summarize(log, log.maps, rates)).toMatchObject({ maps: 2, lost: 1, timed: 1, minutes: 5, exalted: 40 })
  })

  it('mapa perdido com lucro lido mantém esse lucro', () => {
    const log = run(play(batch, 0, 100), edit([1], { lost: true }))
    expect(netOf(log, log.maps[0], rates)).toBe(70)
  })

  it('ganho extra soma, gasto extra desconta, zero apaga', () => {
    let log = run(play(EMPTY_LOG, 0, 100), edit([1], { extra: { amount: 2, currency: 'chaos' } }))
    expect(netOf(log, log.maps[0], rates)).toBe(120)
    log = run(log, edit([1], { extra: { amount: -1 } }))
    expect(netOf(log, log.maps[0], rates)).toBe(90)
    expect(run(log, edit([1], { extra: { amount: 0 } })).maps[0].extra).toBeUndefined()
  })

  it('ganho extra sem cotação espera os preços', () => {
    let log = changeMaps(play(EMPTY_LOG, 0, 100), edit([1], { extra: { amount: 2, currency: 'chaos' } }), currencyValue(null))
    expect(mapMissing(log, log.maps[0])).toBe(true)
    log = fillCosts(log, value)
    expect(netOf(log, log.maps[0], rates)).toBe(120)
  })

  it('nome vazio volta ao número', () => {
    const log = run(play(EMPTY_LOG, 0, 1), edit([1], { name: ' Grand Expedition ' }))
    expect(log.maps[0].name).toBe('Grand Expedition')
    expect(run(log, edit([1], { name: '' })).maps[0].name).toBeUndefined()
  })

  it('apagar o mapa em andamento não deixa a próxima leitura cair no anterior', () => {
    const log = startMap(play(EMPTY_LOG, 0, 100), read(10))
    expect(run(log, { type: 'removeMaps', maps: [2] })).toMatchObject({ start: null, maps: [{ number: 1 }] })
    expect(run(log, { type: 'removeMaps', maps: [1] })).toMatchObject({ start: { at: read(10).at }, maps: [{ number: 2 }] })
  })
})

describe('link do custo', () => {
  it('aceita só endereço de página', () => {
    const trade = 'https://br.pathofexile.com/trade2/search/poe2/Standard/abc123'
    expect(webLink(` ${trade} `)).toBe(trade)
    expect(webLink('poe.ninja/poe2')).toBe('https://poe.ninja/poe2')
    for (const bad of ['', 'tabuletas', 'comprei no trade.com', 'file:///C:/x.exe', 'javascript:alert(1)', 'ms-settings:a.b', 'C:\\jogo.exe']) expect(webLink(bad)).toBeUndefined()
  })

  it('fica no custo até ser apagado e vai junto na cópia', () => {
    let log = run(EMPTY_LOG, { type: 'create' }, { type: 'addCost', id: 1 }, cost(0, { link: 'poe.ninja/poe2' }), cost(0, { amount: 3 }))
    expect(log.batches[0].costs[0]).toMatchObject({ amount: 3, link: 'https://poe.ninja/poe2' })
    expect(draftBatch(log, value, log.batches[0]).batches[0].costs[0].link).toBe('https://poe.ninja/poe2')
    log = run(log, cost(0, { link: '' }))
    expect(log.batches[0].costs[0].link).toBeUndefined()
  })
})

describe('arquivo dos mapas', () => {
  it('dá id aos custos gravados até a 0.36', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'vaalet-'))
    const file = join(dir, 'maps.json')
    const old = { label: 'Tabuletas', amount: 2, currency: 'divine', maps: 10, divine: 1 }
    writeFileSync(file, JSON.stringify({ start: null, maps: [], batches: [{ id: 1, name: 'A', costs: [old, old] }], activeBatch: 1 }))
    const store = new MapStore(file, () => undefined)
    await store.load()
    expect(store.value.batches[0].costs.map((c) => c.id)).toEqual([1, 2])
    rmSync(dir, { recursive: true })
  })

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
