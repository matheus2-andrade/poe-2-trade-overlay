import { describe, expect, it } from 'vitest'
import { baseFeatures, rareFeatures, uniqueFeatures } from '../src/shared/itemFeatures'
import { parseItemText } from '../src/shared/itemText'
import { priceCheck } from '../src/shared/priceCheck'
import { buildStatMatchers, readMods, readOptions, type TradeStatsData } from '../src/shared/tradeData'
import { buildFeatureQuery, rareSteps, uniqueSteps } from '../src/shared/tradeQuery'

const USES = 'pseudo.pseudo_number_of_uses_remaining'
const e = (n: number, text: string, group = 'explicit') => ({ id: `${group}.stat_${n}`, text, type: group })
/** Textos copiados da lista do trade em 2026-12-29. */
const lists: Record<'pt' | 'en', TradeStatsData> = {
  pt: {
    result: [
      {
        id: 'explicit',
        label: '',
        entries: [
          e(1276056105, 'Ouro encontrado nesta área aumentado em #% (Pilhas de ouro)'),
          e(1276056105, 'Ouro encontrado no mapa aumentado em #% (Pilhas de ouro)'),
          e(231864447, 'Mapa contém 1 baú raro adicional'),
          e(3963944561, 'O primeiro monstro rúnico desenterrado será um monstro raro no mapa'),
          e(3762913035, 'Fendas Instáveis no mapa geram 1 monstro raro adicional quando estabilizadas'),
          e(3350944114, 'A névoa de Delírio no mapa se dissipa #% mais rápido'),
          e(864099561, 'O mapa também conta como um mapa de floresta')
        ]
      },
      { id: 'implicit', label: '', entries: [e(4041853756, 'Adiciona Irradiação a um mapa', 'implicit')] }
    ]
  },
  en: {
    result: [
      {
        id: 'explicit',
        label: '',
        entries: [
          e(1276056105, '#% increased Gold found in Map (Gold Piles)'),
          e(231864447, 'Map contains an additional Rare Chest'),
          e(3963944561, 'The first unearthed Runic Monster will be a Rare Monster in Map'),
          e(3762913035, 'Unstable Breaches in Map spawn an additional Rare Monster when Stabilised'),
          e(3350944114, 'Delirium Fog in Map dissipates #% faster')
        ]
      }
    ]
  }
}
const pt = (rarity: string, name: string, uses: string, mods: string[] = []): string =>
  [
    'Classe do Item: Tábuas', `Raridade: ${rarity}`, name, '--------', 'Nível do Item: 80', '--------',
    '{ Modificador Implícito }', 'Adiciona Irradiação a um mapa', uses,
    ...(mods.length ? ['--------', ...mods.flatMap((m) => ['{ Modificador Prefixo }', m])] : [])
  ].join('\n')
const read = (text: string) => {
  const item = parseItemText(text)!
  return { item, ...readMods(item.lines, buildStatMatchers(lists[item.lang], ['explicit', 'implicit']), readOptions(item)) }
}

describe('tábuas', () => {
  it('lê os usos restantes nos dois idiomas', () => {
    expect(parseItemText(pt('Normal', 'Tábua Irradiada', 'Restam 10 utilizações'))!.uses).toBe(10)
    expect(parseItemText(pt('Normal', 'Tábua Irradiada', 'Resta 1 utilização'))!.uses).toBe(1)
    const en = (uses: string) => parseItemText(`Item Class: Tablet\nRarity: Normal\nIrradiated Tablet\n--------\nItem Level: 80\n--------\nAdds Irradiated to a Map\n${uses}`)!.uses
    expect(en('7 uses remaining')).toBe(7)
    expect(en('1 use remaining')).toBe(1)
  })

  it('branca: vai para o trade com a base e os usos, mesmo com preço na tabela', () => {
    const item = parseItemText(pt('Normal', 'Tábua Irradiada', 'Restam 3 utilizações'))!
    const row = { id: 'x', name: 'Tábua Irradiada', category: 'PrecursorTablets', exalted: 50, divine: 0.1 }
    expect(priceCheck(new Map([['tábua irradiada', [row]]]), item, { chaos: 12, divine: 300 } as never).kind).toBe('unknown')
    const features = baseFeatures(item)
    expect(features.map((f) => [f.id, f.value])).toEqual([[USES, 3], ['ilvl', 80]])
    expect(buildFeatureQuery(item, features, { slack: { value: 0.05 }, baseType: 'Tábua Irradiada' })).toMatchObject({
      query: { type: 'Tábua Irradiada', stats: [{ filters: [{ id: USES, value: { min: 3 } }] }] }
    })
  })

  it('lê os mods que o trade só escreve no singular', () => {
    const a = read(pt('Raro', 'Nome\nTábua Irradiada', 'Restam 10 utilizações', [
      'Mapa contém 3 baús raros adicionais',
      'Ouro encontrado no mapa aumentado em 32%',
      'Os primeiros 2 monstros rúnicos desenterrados serão monstros raros no mapa',
      'Fendas Instáveis no mapa geram 5 monstros raros adicionais quando estabilizadas'
    ]))
    expect(a.unread).toEqual([])
    expect(a.mods.filter((m) => m.group === 'explicit').map((m) => m.value)).toEqual([3, 32, 2, 5])
    const b = read(`Item Class: Tablet\nRarity: Rare\nName\nIrradiated Tablet\n--------\nItem Level: 80\n--------\n{ Prefix Modifier }\nMap contains 2 additional Rare Chests\n{ Prefix Modifier }\n28% increased Gold found in Map\n{ Suffix Modifier }\nThe first 2 unearthed Runic Monsters will be Rare Monsters in Map\n{ Suffix Modifier }\nDelirium Fog in Map dissipates 26% slower`)
    expect(b.unread).toEqual([])
    expect(b.mods.map((m) => m.value)).toEqual([2, 28, 2, -26])
    // Mais lenta é melhor: a busca pede no máximo -26.
    expect(rareFeatures(b.item, b.mods).at(-1)).toMatchObject({ value: -26, lowerBetter: true })
  })

  it('rara: os usos nunca são o atributo que falta', () => {
    const { item, mods } = read(pt('Raro', 'Nome\nTábua Irradiada', 'Restam 10 utilizações', [
      'Mapa contém 3 baús raros adicionais',
      'Ouro encontrado no mapa aumentado em 32%',
      'Fendas Instáveis no mapa geram 5 monstros raros adicionais quando estabilizadas'
    ]))
    const steps = rareSteps(rareFeatures(item, mods))
    for (const s of steps) {
      const { stats } = (buildFeatureQuery(item, s.features, { slack: s.slack, missing: s.missing }) as any).query
      expect(stats.find((g: any) => g.type === 'and').filters).toContainEqual({ id: USES, value: { min: 10 } })
    }
    const last = steps.at(-1)!
    expect((buildFeatureQuery(item, last.features, { slack: last.slack, missing: last.missing }) as any).query.stats[0]).toMatchObject({ type: 'count', value: { min: 2 } })
  })

  it('única: o bioma e os usos entram em todas as comparações', () => {
    const { item, mods } = read(pt('Único', 'Domínio Total\nTábua Irradiada', 'Resta 1 utilização', ['O mapa também conta como um mapa de floresta']))
    for (const s of uniqueSteps(uniqueFeatures(item, mods))) expect(s.features.map((f) => f.id)).toEqual([USES, 'explicit.stat_864099561'])
  })
})
