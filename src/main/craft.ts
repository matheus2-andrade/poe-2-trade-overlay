import { evaluate, planCraft, targetsToPrice, type CraftSection, type ModTable, type PricedTarget } from '../shared/craft'
import table from '../shared/craftMods.json'
import type { ParsedItem } from '../shared/itemText'
import type { TradeResult } from '../shared/types'
import type { TradeClient } from './trade/client'

/** Espera no máximo isto, somado, pelo limite do trade; depois desiste e diz quanto falta. */
const MAX_WAIT_SECONDS = 24
/** Com menos anúncios que isto, o preço é o que um ou dois vendedores sonharam: um anel de 1 divine "chegava" a 100. */
const MIN_LISTINGS = 3

const trusted = (r: TradeResult): number | null => (r.kind === 'listings' && r.total >= MIN_LISTINGS && (r.rows?.length ?? 0) >= MIN_LISTINGS ? r.suggested : null)

interface Deps {
  trade: TradeClient
  /** O preço de hoje, que a etiqueta já buscou. */
  today: TradeResult
  league: string
  toExalted: (amount: number, currency: string) => number | null
  /** Preço em Exalted de um orb ou presságio pelo nome em inglês. */
  cost: (name: string) => number | null
  /** O jogador ainda está olhando? Se não, para de gastar buscas. */
  alive: () => boolean
  onState: (state: CraftSection['state']) => void
  sleep?: (ms: number) => Promise<void>
}

/** Avalia o crafting de um item já precificado: uma busca para cada mod que pode valorizá-lo. null: o jogador foi embora. */
export async function checkCraft(item: ParsedItem, d: Deps): Promise<CraftSection['state'] | null> {
  await Promise.all([d.trade.ensureData(item.lang), d.trade.ensureData('en')])
  const plan = planCraft(item, d.trade.statMatchers(item.lang), d.trade.statMatchers('en'), table as unknown as ModTable)
  if (typeof plan === 'string') return { kind: 'blocked', reason: plan }

  const targets = targetsToPrice(plan)
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  let waited = 0
  const priced: PricedTarget[] = []
  for (const [done, t] of targets.entries()) {
    // Se nem os dois mods que mais saem têm anúncios para comparar, o resto não salva a conta: não gasta mais buscas.
    if (done === 2 && priced.length === 2 && priced.every((p) => p.price === null)) break
    for (;;) {
      if (!d.alive()) return null
      d.onState({ kind: 'working', done, total: targets.length })
      const r = await d.trade.priceFeatures(item, t.features, d.league, d.toExalted)
      if (r.kind === 'listings') priced.push({ key: t.key, price: trusted(r) })
      if (r.kind !== 'wait') break
      // Pela metade, a conta reprovaria ou animaria por falta de dados: melhor não mostrar.
      if (waited + r.seconds > MAX_WAIT_SECONDS) return { kind: 'wait', seconds: r.seconds }
      waited += r.seconds
      await sleep(r.seconds * 1000 + 300)
    }
  }
  if (!d.alive()) return null
  return { kind: 'done', result: evaluate(plan, trusted(d.today), priced, d.cost, table.date) }
}
