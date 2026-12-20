import { join } from 'node:path'
import type { ParsedItem } from '../../shared/itemText'
import { buildStatMatchers, buildTranslation, matchMods, type StatMatcher, type TradeItemsData, type TradeStaticData, type TradeStatsData } from '../../shared/tradeData'
import { buildTradeQuery, summarize } from '../../shared/tradeQuery'
import type { TradeResult } from '../../shared/types'
import { CachedHttp, type FetchFn } from '../prices/http'

const DAY = 24 * 60 * 60_000
const host = (lang: 'en' | 'pt'): string => (lang === 'pt' ? 'https://br.pathofexile.com' : 'https://www.pathofexile.com')

type PostFn = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string }
) => Promise<{ status: number; ok: boolean; headers: { get(n: string): string | null }; json(): Promise<unknown> }>

/**
 * Cliente do site de trade do PoE2. Faz no máximo uma busca (+1 leitura dos
 * anúncios) por aperto do atalho, e respeita os limites que a GGG manda nos headers.
 */
export class TradeClient {
  private readonly http: CachedHttp
  private translation: Map<string, string> | null = null
  private currencyNames = new Map<string, string>()
  private matchers: Partial<Record<'en' | 'pt', StatMatcher[]>> = {}
  private loading: Partial<Record<'en' | 'pt', Promise<void>>> = {}
  private blockedUntil = 0
  private history: number[] = []
  private policy: { hits: number; period: number }[] = [{ hits: 5, period: 10 }]
  lastSearchUrl: string | null = null

  constructor(
    dataDir: string,
    private readonly fetchFn: FetchFn & PostFn,
    private readonly userAgent: () => string
  ) {
    this.http = new CachedHttp(join(dataDir, 'trade-data'), fetchFn, userAgent)
  }

  /** Baixa (no máximo 1x por dia) os dados de itens e stats da língua do cliente. */
  ensureData(lang: 'en' | 'pt'): Promise<void> {
    if (!this.loading[lang]) {
      this.loading[lang] = this.loadData(lang).catch((err) => {
        delete this.loading[lang]
        throw err
      })
    }
    return this.loading[lang]!
  }

  private async loadData(lang: 'en' | 'pt'): Promise<void> {
    const get = async <T>(url: string): Promise<T> => (await this.http.getFresh(url, DAY)).body as T
    const stats = await get<TradeStatsData>(`${host(lang)}/api/trade2/data/stats`)
    const enStaticData = await get<TradeStaticData>(`${host('en')}/api/trade2/data/static`)
    for (const g of enStaticData.result) for (const e of g.entries) this.currencyNames.set(e.id, e.text)
    this.matchers[lang] = buildStatMatchers(stats, ['explicit', 'implicit', 'desecrated', 'fractured'])
    if (lang === 'pt') {
      const [enItems, ptItems, enStatic, ptStatic] = [
        await get<TradeItemsData>(`${host('en')}/api/trade2/data/items`),
        await get<TradeItemsData>(`${host('pt')}/api/trade2/data/items`),
        enStaticData,
        await get<TradeStaticData>(`${host('pt')}/api/trade2/data/static`)
      ]
      this.translation = buildTranslation(enItems, ptItems, enStatic, ptStatic)
    }
  }

  /** Nome em inglês de uma moeda pelo id do trade (ex.: "alch" → "Orb of Alchemy"). */
  currencyName(id: string): string | undefined {
    return this.currencyNames.get(id)
  }

  /** Nome em inglês para um nome copiado do cliente em português (ou undefined). */
  translate(name: string | undefined): string | undefined {
    if (!name || !this.translation) return undefined
    return this.translation.get(name.toLowerCase().normalize('NFC').replace(/[’']/g, "'").replace(/\s+/g, ' ').trim())
  }

  private waitSeconds(): number {
    const now = Date.now()
    if (now < this.blockedUntil) return Math.ceil((this.blockedUntil - now) / 1000)
    for (const rule of this.policy) {
      const inWindow = this.history.filter((t) => now - t < rule.period * 1000)
      // Deixa uma folga de 1 busca em cada janela.
      if (inWindow.length >= Math.max(1, rule.hits - 1)) return Math.ceil((rule.period * 1000 - (now - inWindow[0])) / 1000)
    }
    return 0
  }

  private readLimits(headers: { get(n: string): string | null }, status: number): void {
    const rules = headers.get('x-rate-limit-ip')
    if (rules) {
      this.policy = rules.split(',').map((r) => {
        const [hits, period] = r.split(':').map(Number)
        return { hits, period }
      })
    }
    const state = headers.get('x-rate-limit-ip-state')
    const restricted = state ? Math.max(...state.split(',').map((r) => Number(r.split(':')[2]) || 0)) : 0
    const retry = Number(headers.get('retry-after')) || 0
    const wait = Math.max(restricted, status === 429 ? retry || 60 : 0)
    if (wait) this.blockedUntil = Date.now() + wait * 1000
  }

  async search(item: ParsedItem, league: string, toExalted: (amount: number, currency: string) => number | null): Promise<TradeResult> {
    const wait = this.waitSeconds()
    if (wait > 0) return { kind: 'wait', seconds: wait }
    await this.ensureData(item.lang)
    const mods = item.rarity === 'Unique' ? [] : matchMods(item.lines, this.matchers[item.lang] ?? [])
    // Sem mods reconhecidos: raro ainda busca pela base; mágico não tem como.
    if (item.rarity === 'Magic' && !mods.length) return { kind: 'error', message: 'Não reconheci os mods deste item mágico.' }

    const base = `${host(item.lang)}/api/trade2`
    const leaguePath = encodeURIComponent(league)
    const headers = { 'User-Agent': this.userAgent(), 'Content-Type': 'application/json', Accept: 'application/json' }
    this.history = [...this.history.filter((t) => Date.now() - t < 3600_000), Date.now()]
    const res = await this.fetchFn(`${base}/search/poe2/${leaguePath}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(buildTradeQuery(item, mods))
    })
    this.readLimits(res.headers, res.status)
    if (res.status === 429) return { kind: 'wait', seconds: Math.ceil((this.blockedUntil - Date.now()) / 1000) }
    const body = (await res.json()) as { id?: string; total?: number; result?: string[]; error?: { message?: string } }
    if (!res.ok || !body.id) return { kind: 'error', message: body.error?.message ?? `HTTP ${res.status}` }

    this.lastSearchUrl = `${host(item.lang)}/trade2/search/poe2/${leaguePath}/${body.id}`
    const ids = (body.result ?? []).slice(0, 10)
    if (!ids.length) return { kind: 'listings', total: 0, min: null, median: null, url: this.lastSearchUrl, mods: mods.length }

    const f = await this.fetchFn(`${base}/fetch/${ids.join(',')}?query=${body.id}`, { headers })
    const fetched = (await f.json()) as { result?: ({ listing?: { price?: { amount?: number; currency?: string } } } | null)[] }
    const prices = (fetched.result ?? [])
      .map((r) => r?.listing?.price)
      .map((p) => (p?.amount && p.currency ? toExalted(p.amount, p.currency) : null))
      .filter((v): v is number => v !== null)
    const s = summarize(prices)
    return {
      kind: 'listings',
      total: body.total ?? ids.length,
      min: s?.min ?? null,
      median: s?.median ?? null,
      url: this.lastSearchUrl,
      mods: mods.length
    }
  }
}
