import { describe, expect, it } from 'vitest'
import { EMPTY_LOG, profit, readDuringMap, readInventory, startMap, summarize, type InventoryRead } from '../src/shared/mapSession'

const price = (n: string): number | undefined => ({ Chaos: 10, Exalted: 1 })[n]
const read = (min: number, counts: Record<string, number>, partial = false): InventoryRead => ({
  at: new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString(),
  counts,
  partial
})

describe('lucro por mapa', () => {
  it('conta o que entrou menos o que saiu', () => {
    expect(profit(read(0, { Chaos: 2, Exalted: 5 }), read(9, { Chaos: 5, Semvalor: 3 }), price)).toBe(25)
  })

  it('sem começo de mapa não mede nada', () => {
    expect(readDuringMap(EMPTY_LOG, read(1, { Chaos: 1 }), price, 100)).toBeNull()
  })

  it('esvaziar o inventário no baú não apaga o lucro', () => {
    let log = startMap(EMPTY_LOG, read(0, { Exalted: 5 }))
    log = readDuringMap(log, read(8, { Exalted: 5, Chaos: 20 }), price, 100)!.log
    const after = readDuringMap(log, read(10, {}), price, 100)!
    expect(after.exalted).toBe(-5)
    expect(after.log.maps[0]).toMatchObject({ number: 1, profitExalted: 200, profitDivine: 2 })
  })

  it('mapa novo guarda o anterior e o resumo ignora os sem leitura', () => {
    let log = startMap(EMPTY_LOG, read(0, {}))
    log = readDuringMap(log, read(6, { Chaos: 3 }), price, 100)!.log
    log = startMap(startMap(log, read(10, {})), read(20, {}))
    expect(log.maps.map((m) => m.number)).toEqual([3, 2, 1])
    expect(summarize(log.maps)).toEqual({ maps: 1, exalted: 30, minutes: 6 })
  })

  it('quantidade não lida deixa o mapa parcial', () => {
    const rect = { x: 0, y: 0, width: 1, height: 1 }
    const r = readInventory(
      { items: [{ rect, name: 'Chaos', count: 2 }, { rect, name: 'Chaos', count: 3 }, { rect, name: 'Exalted', problem: 'count' }], exalted: 0, divine: 0, unknownCells: 0 },
      'x'
    )
    expect(r).toEqual({ at: 'x', counts: { Chaos: 5 }, partial: true })
  })
})
