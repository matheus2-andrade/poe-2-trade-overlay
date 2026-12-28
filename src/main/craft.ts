import { evaluate, planCraft, targetsToPrice, type CraftPopup, type ModTable, type PricedTarget } from '../shared/craft'
import table from '../shared/craftMods.json'
import type { ParsedItem } from '../shared/itemText'
import type { TradeResult } from '../shared/types'
import type { TradeClient } from './trade/client'

/** Espera no máximo isto, somado, pelo limite do trade; depois responde com o que já achou. */
const MAX_WAIT_SECONDS = 60
/** Com menos anúncios que isto, o preço é o que um ou dois vendedores sonharam: um anel de 1 divine "chegava" a 100. */
const MIN_LISTINGS = 3

const trusted = (r: TradeResult): number | null => (r.kind === 'listings' && r.total >= MIN_LISTINGS && (r.rows?.length ?? 0) >= MIN_LISTINGS ? r.suggested : null)

interface Deps {
  trade: TradeClient
  league: string
  toExalted: (amount: number, currency: string) => number | null
  /** Preço em Exalted de um orb ou presságio pelo nome em inglês. */
  cost: (name: string) => number | null
  /** O jogador ainda está olhando? Se não, para de gastar buscas. */
  alive: () => boolean
  onState: (state: CraftPopup['state']) => void
  sleep?: (ms: number) => Promise<void>
}

/** Avalia o crafting de um item: até 3 comparações para o preço de hoje e uma para cada mod que pode valorizá-lo. */
export async function checkCraft(item: ParsedItem, d: Deps): Promise<CraftPopup['state'] | null> {
  await Promise.all([d.trade.ensureData(item.lang), d.trade.ensureData('en')])
  const plan = planCraft(item, d.trade.statMatchers(item.lang), d.trade.statMatchers('en'), table as unknown as ModTable)
  if (typeof plan === 'string') return { kind: 'blocked', reason: plan }

  const targets = targetsToPrice(plan)
  const total = targets.length + 1
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  let waited = 0
  /** Uma busca, esperando o limite do trade quando dá. */
  const patient = async (done: number, search: () => Promise<TradeResult>): Promise<TradeResult> => {
    for (;;) {
      if (d.alive()) d.onState({ kind: 'working', done, total })
      const r = await search()
      if (r.kind !== 'wait' || waited + r.seconds > MAX_WAIT_SECONDS || !d.alive()) return r
      waited += r.seconds
      d.onState({ kind: 'working', done, total, waiting: true })
      await sleep(r.seconds * 1000 + 300)
      if (!d.alive()) return r
    }
  }

  const today = await patient(0, () => d.trade.search(item, d.league, d.toExalted))
  if (!d.alive()) return null
  if (today.kind === 'wait') return { kind: 'error', message: `Limite de buscas do trade: tente de novo em ${today.seconds}s.` }
  if (today.kind === 'error') return today

  const priced: PricedTarget[] = []
  for (const [i, t] of targets.entries()) {
    const r = await patient(i + 1, () => d.trade.priceFeatures(item, t.features, d.league, d.toExalted))
    if (!d.alive()) return null
    if (r.kind === 'wait') break
    if (r.kind === 'listings') priced.push({ key: t.key, price: trusted(r) })
  }
  return { kind: 'done', result: evaluate(plan, trusted(today), priced, d.cost, table.date) }
}
