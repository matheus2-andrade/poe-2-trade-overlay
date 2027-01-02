import { mkdtemp, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { CharacterTracker } from '../src/main/character'
import { TradeClient } from '../src/main/trade/client'
import { addPiece, buildChange, EMPTY_CHARACTER, missingPieces, pieceGroup, pieceLabel, pricePiece, recordValue, summarizeBuild, type Character, type PieceGroup } from '../src/shared/character'
import { parseItemText } from '../src/shared/itemText'

const read = (group: PieceGroup, name: string) => ({ group, text: name, name, about: '', upgradable: true })
const at = (min: number, day = 2): string => new Date(2027, 0, day, 12, min).toISOString()
const put = (c: Character, group: PieceGroup, name: string, when = at(0), swap?: number): Character => addPiece(c, read(group, name), when, swap)!.character
const names = (c: Character): string[] => c.pieces.map((p) => p.name)
const FULL: PieceGroup[] = ['weapon', 'helmet', 'chest', 'gloves', 'boots', 'amulet', 'ring', 'ring', 'belt']
const full = (when: string): Character => FULL.reduce((c, g, i) => put(c, g, `${g}${i}`, when), EMPTY_CHARACTER)
const priceAll = (c: Character, divine: number): Character => c.pieces.reduce((a, p) => pricePiece(a, p.id, { price: { divine, approx: false } }), c)

describe('peças do personagem', () => {
  it('reconhece onde cada item vai, em português e em inglês', () => {
    const group = (itemClass: string) => pieceGroup({ itemClass })
    expect(['Anéis', 'Peitorais', 'Cetros', 'Aljavas', 'Focos', 'Escudos', 'Joias', 'Patuás'].map(group)).toEqual(['ring', 'chest', 'weapon', 'offhand', 'offhand', 'offhand', 'jewel', 'charm'])
    expect(['Frascos de Vida', 'Mana Flasks', 'Charms', 'Jewels', 'Body Armours'].map(group)).toEqual(['life', 'mana', 'charm', 'jewel', 'chest'])
    expect(group('Moedas Empilháveis')).toBeNull()
    expect(group('Gemas de Habilidade')).toBeNull()
  })

  it('a mesma peça lida duas vezes conta uma vez e mantém o preço', () => {
    const c = pricePiece(put(EMPTY_CHARACTER, 'ring', 'A'), 1, { price: { divine: 3, approx: false } })
    const again = put(c, 'ring', 'A', at(5))
    expect(again.pieces).toHaveLength(1)
    expect(again.pieces[0].price?.divine).toBe(3)
  })

  it('com os dois anéis lidos, o terceiro tira o mais antigo', () => {
    const c = put(put(put(EMPTY_CHARACTER, 'ring', 'A', at(0)), 'ring', 'B', at(1)), 'ring', 'C', at(2))
    expect(names(c)).toEqual(['B', 'C'])
  })

  it('uma leitura nova substitui joias e armas antigas em vez de somar', () => {
    const c = put(put(EMPTY_CHARACTER, 'jewel', 'A', at(0)), 'jewel', 'B', at(1))
    expect(names(put(c, 'jewel', 'C', at(2)))).toEqual(['A', 'B', 'C'])
    expect(names(put(c, 'jewel', 'C', at(50)))).toEqual(['C'])
  })

  it('trocar põe a peça no lugar da escolhida e recusa a de outro tipo', () => {
    const c = put(put(EMPTY_CHARACTER, 'ring', 'A'), 'ring', 'B')
    expect(names(put(c, 'ring', 'C', at(90), 2))).toEqual(['A', 'C'])
    expect(addPiece(c, read('belt', 'X'), at(1), 2)).toBeNull()
  })

  it('numera os anéis e diz o que falta', () => {
    const c = put(EMPTY_CHARACTER, 'ring', 'A')
    expect(pieceLabel(c, c.pieces[0])).toBe('Anel 1')
    expect(missingPieces(c).map((m) => m.label)).toEqual(['Arma', 'Elmo', 'Peitoral', 'Luvas', 'Botas', 'Amuleto', 'Anel 2', 'Cinto'])
    expect(missingPieces(full(at(0)))).toEqual([])
  })
})

describe('valor da build', () => {
  it('soma o que tem preço e avisa que o resto ficou de fora', () => {
    let c = put(put(EMPTY_CHARACTER, 'ring', 'A'), 'belt', 'B')
    c = pricePiece(pricePiece(c, 1, { price: { divine: 3, approx: true } }), 2, { problem: 'x' })
    expect(summarizeBuild(c)).toMatchObject({ divine: 3, unpriced: 1, missing: 8 - 1, partial: true, approx: true, top: { share: 1 } })
  })

  it('compara com o último dia lido inteiro, e não guarda leitura pela metade', () => {
    expect(recordValue(priceAll(put(EMPTY_CHARACTER, 'ring', 'A'), 5), at(0)).history).toEqual([])
    const first = recordValue(priceAll(full(at(0, 1)), 1), at(0, 1))
    expect(buildChange(first, at(0, 1))).toBeNull()
    const today = recordValue(recordValue(priceAll(first, 2), at(0)), at(30))
    expect(today.history).toHaveLength(2)
    expect(buildChange(today, at(40))).toMatchObject({ divine: 9, partial: false })
  })
})

describe('fila de preços', () => {
  const tracker = async (price: (text: string) => Promise<object>) => {
    const file = join(await mkdtemp(join(tmpdir(), 'vaalet-')), 'character.json')
    return { file, t: new CharacterTracker({ file, price, onChange: () => undefined }) }
  }
  const idle = async (t: CharacterTracker): Promise<void> => {
    while (t.state.queue.length) await new Promise((r) => setTimeout(r, 5))
    await new Promise((r) => setTimeout(r, 30))
  }

  it('busca uma por vez, guarda no disco e mantém o preço antigo quando a busca falha', async () => {
    let open = 0
    let most = 0
    let fail = false
    const { file, t } = await tracker(async () => {
      most = Math.max(most, ++open)
      await new Promise((r) => setTimeout(r, 5))
      open--
      if (fail) throw new Error('sem rede')
      return { price: { divine: 2, approx: false } }
    })
    t.add(read('ring', 'A'))
    t.add(read('belt', 'B'))
    await idle(t)
    expect(most).toBe(1)
    expect(t.state.pieces.map((p) => p.price?.divine)).toEqual([2, 2])
    expect(JSON.parse(await readFile(file, 'utf8')).pieces).toHaveLength(2)
    fail = true
    t.reprice()
    await idle(t)
    expect(t.state.pieces[0]).toMatchObject({ price: { divine: 2 }, problem: 'sem rede' })
  })

  it('uma peça removida enquanto o preço vinha não volta', async () => {
    const { t } = await tracker(() => new Promise((r) => setTimeout(() => r({ price: { divine: 2, approx: false } }), 20)))
    t.remove(t.add(read('ring', 'A'))!.id)
    await new Promise((r) => setTimeout(r, 50))
    expect(t.state).toMatchObject({ pieces: [], queue: [] })
  })
})

describe('busca sem pressa no trade', () => {
  it('espera a vez em vez de desistir, e deixa folga para os outros preços', async () => {
    const headers = { get: () => null }
    const fetchFn = async (url: string) => ({ status: 200, ok: true, headers, json: async () => (url.includes('/search/') ? { id: 'x', total: 0, result: [] } : { result: [] }) })
    const client = new TradeClient(`/tmp/character-test-${Math.random()}`, fetchFn as never, () => 'teste')
    const gem = (level: number) => parseItemText(`Item Class: Skill Gems\nRarity: Gem\nSpark\n--------\nLevel: ${level}`)!
    const waits: number[] = []
    const stop = new Error('parou')
    const pause = async (s: number): Promise<void> => {
      waits.push(s)
      throw stop
    }
    for (let i = 1; i <= 3; i++) await client.search(gem(i), 'L', () => 1, pause)
    await expect(client.search(gem(4), 'L', () => 1, pause)).rejects.toBe(stop)
    expect(waits[0]).toBeGreaterThan(0)
    // O jogador ainda tem uma busca.
    expect((await client.search(gem(5), 'L', () => 1)).kind).toBe('listings')
    expect((await client.search(gem(6), 'L', () => 1)).kind).toBe('wait')
  })
})
