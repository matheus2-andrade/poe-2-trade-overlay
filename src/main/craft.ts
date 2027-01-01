import {
  evaluate,
  judgeEssence,
  maxEssences,
  planEssences,
  planOrbs,
  readCraft,
  targetsToPrice,
  type CraftSection,
  type EssenceResult,
  type EssenceTable,
  type ModTable,
  type PricedTarget
} from '../shared/craft'
import table from '../shared/craftMods.json'
import essenceTable from '../shared/essences.json'
import type { Feature } from '../shared/itemFeatures'
import type { ParsedItem } from '../shared/itemText'
import type { TradeResult } from '../shared/types'
import type { TradeClient } from './trade/client'

/** Espera no máximo isto, somado, pelo limite do trade; depois desiste e diz quanto falta. */
const MAX_WAIT_SECONDS = 24
/** Com menos anúncios que isto, o preço é o que um ou dois vendedores sonharam: um anel de 1 divine "chegava" a 100. */
const MIN_LISTINGS = 3
/**
 * Com menos anúncios que isto, a etiqueta não mostra quanto o item valeria. Na medição de 31/12, das sugestões de 1 divine ou mais,
 * 73% ficaram mais de 20% acima do último pedido com 3 a 14 anúncios, e 29% com 15 ou mais. Um valor alto demais ainda serve para reprovar.
 */
const SHOW_LISTINGS = 15

const trusted = (r: TradeResult): number | null => (r.kind === 'listings' && r.total >= MIN_LISTINGS && (r.rows?.length ?? 0) >= MIN_LISTINGS ? r.suggested : null)

interface Deps {
  trade: TradeClient
  /** O preço de hoje, que a etiqueta já buscou. */
  today: TradeResult
  league: string
  toExalted: (amount: number, currency: string) => number | null
  /** Preço em Exalted de um orb, presságio ou essência pelo nome em inglês. */
  cost: (name: string) => number | null
  /** O jogador ainda está olhando? Se não, para de gastar buscas. */
  alive: () => boolean
  onState: (state: CraftSection['state']) => void
  sleep?: (ms: number) => Promise<void>
}

/** Avalia o crafting de um item já precificado: uma busca para cada mod que pode valorizá-lo. null: o jogador foi embora. */
export async function checkCraft(item: ParsedItem, d: Deps): Promise<CraftSection['state'] | null> {
  await Promise.all([d.trade.ensureData(item.lang), d.trade.ensureData('en')])
  const craft = readCraft(item, d.trade.statMatchers(item.lang), d.trade.statMatchers('en'), table as unknown as ModTable)
  if (typeof craft === 'string') return { kind: 'blocked', reason: craft }
  const plan = planOrbs(craft)
  const now = trusted(d.today)
  // O preço de hoje e o de depois têm de sair da mesma comparação.
  const sameBase = d.today.kind === 'listings' && !!d.today.compared?.base?.used

  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  let waited = 0
  /** O preço do item com estes atributos (null: anúncios de menos), a espera quando ela é longa demais ou 'gone'. */
  const price = async (features: Feature[], working: CraftSection['state']): Promise<{ exalted: number | null; few: boolean } | { wait: number } | 'gone'> => {
    for (;;) {
      if (!d.alive()) return 'gone'
      d.onState(working)
      const r = await d.trade.priceFeatures(item, features, d.league, d.toExalted, sameBase)
      if (r.kind !== 'wait') return { exalted: trusted(r), few: r.kind === 'listings' && r.total < SHOW_LISTINGS }
      if (waited + r.seconds > MAX_WAIT_SECONDS) return { wait: r.seconds }
      waited += r.seconds
      await sleep(r.seconds * 1000 + 300)
    }
  }

  let orbs: Extract<CraftSection['state'], { kind: 'done' }>['orbs']
  if (typeof plan === 'string') orbs = plan
  else {
    const targets = targetsToPrice(plan)
    const priced: PricedTarget[] = []
    for (const [done, t] of targets.entries()) {
      // Se nem os dois mods que mais saem têm anúncios para comparar, o resto não salva a conta: não gasta mais buscas.
      if (done === 2 && priced.every((p) => p.price === null)) break
      const r = await price(t.features, { kind: 'working', done, total: targets.length })
      if (r === 'gone') return null
      // Pela metade, a conta reprovaria ou animaria por falta de dados: melhor não mostrar.
      if ('wait' in r) return { kind: 'wait', seconds: r.wait }
      priced.push({ key: t.key, price: r.exalted, few: r.few })
    }
    orbs = evaluate(plan, now, priced, d.cost, table.date)
  }

  // Sem o preço de hoje não há com o que comparar: não gasta buscas com as essências.
  const all = now === null ? [] : planEssences(craft, essenceTable as unknown as EssenceTable, d.cost)
  const picked = all.slice(0, maxEssences(typeof orbs !== 'string'))
  const essences: EssenceResult = { working: true, now, choices: [], skipped: all.length - picked.length }
  for (const [i, p] of picked.entries()) {
    const r = await price(p.features, { kind: 'done', orbs, essences: { ...essences, choices: [...essences.choices] } })
    if (r === 'gone') return null
    if ('wait' in r) {
      essences.wait = r.wait
      essences.skipped += picked.length - i
      break
    }
    essences.choices.push(judgeEssence(p, now, r.exalted, r.few))
  }
  if (!d.alive()) return null
  return { kind: 'done', orbs, essences: { ...essences, working: false } }
}
