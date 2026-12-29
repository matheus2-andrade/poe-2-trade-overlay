import type { ParsedItem } from '../shared/itemText'
import type { TradeResult } from '../shared/types'
import { pickBest, wellSteps, type WellOption, type WellVerdict } from '../shared/well'
import type { TradeClient } from './trade/client'

/** Espera no máximo isto, somado, pelo limite do trade. */
const MAX_WAIT_SECONDS = 30
/** Com menos anúncios que isto, o preço é o que um ou dois vendedores sonharam. */
const MIN_LISTINGS = 3
/** Itens mais fracos que o do jogador variam muito de preço: com 3 deles (2 caos, 5 e 19 divines), o do meio não diz nada. */
const MIN_WEAKER = 10

interface Deps {
  trade: Pick<TradeClient, 'priceStep'>
  league: string
  toExalted: (amount: number, currency: string) => number | null
  /** O jogador ainda está olhando? Se não, para de gastar buscas. */
  alive: () => boolean
  sleep?: (ms: number) => Promise<void>
}

export interface WellPrices {
  /** Em Exalted, na ordem das opções; null: anúncios de menos para confiar. */
  prices: (number | null)[]
  verdict: WellVerdict
  /** Os preços vêm de itens mais fracos que o do jogador. */
  approx: boolean
  /** O trade pediu uma espera longa demais. */
  wait?: number
  error?: string
}

/** Os mais baratos entre itens iguais ou melhores mandam no preço; entre itens mais fracos, o do meio representa melhor. */
const priceOf = (r: Extract<TradeResult, { kind: 'listings' }>, strict: boolean): number | null =>
  r.total >= (strict ? MIN_LISTINGS : MIN_WEAKER) && (r.rows?.length ?? 0) >= MIN_LISTINGS ? (strict ? r.suggested : r.median) : null

/** Preço do item com cada opção. Todas passam pela mesma comparação, que só afrouxa quando falta anúncio para alguma. null: o jogador foi embora. */
export async function priceWell(item: ParsedItem, options: WellOption[], d: Deps): Promise<WellPrices | null> {
  const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const steps = options.map(wellSteps)
  const none = options.map(() => null)
  let known: Pick<WellPrices, 'prices' | 'approx'> = { prices: none, approx: false }
  let waited = 0
  // O que parou no meio fica com a última comparação completa.
  const stop = (extra: Partial<WellPrices> = {}): WellPrices => ({ ...known, verdict: pickBest(known.prices), ...extra })
  for (let i = 0; i < steps[0].length; i++) {
    const prices: (number | null)[] = []
    for (const s of steps) {
      for (;;) {
        if (!d.alive()) return null
        const r = await d.trade.priceStep(item, s[i], d.league, d.toExalted)
        if (r.kind === 'listings') {
          prices.push(priceOf(r, i === 0))
          break
        }
        if (r.kind !== 'wait') return stop({ error: r.kind === 'error' ? r.message : 'sem resposta' })
        if (waited + r.seconds > MAX_WAIT_SECONDS) return stop({ wait: r.seconds })
        waited += r.seconds
        await sleep(r.seconds * 1000 + 300)
      }
      // Já se sabe que esta comparação não serve para as três: passa para a mais folgada sem gastar o resto das buscas.
      if (prices.includes(null) && i < steps[0].length - 1) break
    }
    const full = [...prices, ...none].slice(0, options.length)
    // Com o mesmo tanto de preços, fica a comparação mais exigente.
    if (full.filter((p) => p !== null).length > known.prices.filter((p) => p !== null).length) known = { prices: full, approx: i > 0 }
    if (full.every((p) => p !== null)) break
  }
  return d.alive() ? stop() : null
}
