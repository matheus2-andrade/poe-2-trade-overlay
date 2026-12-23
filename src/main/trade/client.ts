import { join } from 'node:path'
import { missingGemLevel } from '../../shared/gems'
import type { ParsedItem } from '../../shared/itemText'
import type { NameCandidate } from '../../shared/screenMatch'
import { baseTypes, buildStatMatchers, buildTranslation, findBaseType, matchMods, namePairs, portugueseNames, type StatMatcher, type TradeItemsData, type TradeStaticData, type TradeStatsData } from '../../shared/tradeData'
import { buildTradeQuery, summarize } from '../../shared/tradeQuery'
import type { TradeResult } from '../../shared/types'
import { CachedHttp, type FetchFn } from '../prices/http'

const DAY = 24 * 60 * 60_000
/** Com pelo menos isso de anúncios com todos os mods, não precisa da busca parecida. */
const MIN_EXACT = 4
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
  private ptNames: Record<string, string> | null = null
  private gems: NameCandidate[] = []
  private currencyNames = new Map<string, string>()
  private bases: Partial<Record<'en' | 'pt', string[]>> = {}
  private matchers: Partial<Record<'en' | 'pt', StatMatcher[]>> = {}
  private loading: Partial<Record<'en' | 'pt', Promise<void>>> = {}
  private blockedUntil = 0
  private history: number[] = []
  private policy: { hits: number; period: number }[] = [{ hits: 5, period: 10 }]
  lastSearchUrl: string | null = null
  /** Preços crus dos anúncios da última busca (para diagnóstico). */
  lastPrices: string[] = []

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
    this.bases[lang] = baseTypes(await get<TradeItemsData>(`${host(lang)}/api/trade2/data/items`))
    if (lang === 'pt') {
      const [enItems, ptItems, enStatic, ptStatic] = [
        await get<TradeItemsData>(`${host('en')}/api/trade2/data/items`),
        await get<TradeItemsData>(`${host('pt')}/api/trade2/data/items`),
        enStaticData,
        await get<TradeStaticData>(`${host('pt')}/api/trade2/data/static`)
      ]
      const pairs = namePairs(enItems, ptItems, enStatic, ptStatic)
      this.translation = buildTranslation(pairs)
      this.ptNames = portugueseNames(pairs)
      const gems = new Set(enItems.result.filter((g) => g.id === 'gem').flatMap((g) => g.entries.map((e) => e.type)))
      this.gems = [...pairs.filter((p) => gems.has(p.en)).map((p) => ({ display: p.pt, en: p.en })), ...[...gems].map((en) => ({ display: en, en }))]
    }
  }

  /** Dicionário português → inglês (chaves já normalizadas), ou null antes de carregar. */
  get translationMap(): Map<string, string> | null {
    return this.translation
  }

  /** Nomes em português pelo nome em inglês normalizado, ou null antes de carregar. */
  get portugueseNames(): Record<string, string> | null {
    return this.ptNames
  }

  /** Gemas de habilidade e de reforço, em português e inglês (vazio antes de carregar). */
  get gemNames(): NameCandidate[] {
    return this.gems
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
    if (missingGemLevel(item)) return { kind: 'error', message: 'Não li o nível desta gema, e o preço depende dele.' }
    const wait = this.waitSeconds()
    if (wait > 0) return { kind: 'wait', seconds: wait }
    await this.ensureData(item.lang)
    const mods = item.rarity === 'Unique' || item.rarity === 'Gem' ? [] : matchMods(item.lines, this.matchers[item.lang] ?? [], { preferLocal: item.hasLocalMods })
    // Sem mods reconhecidos: raro ainda busca pela base; mágico não tem como.
    if (item.rarity === 'Magic' && !mods.length) return { kind: 'error', message: 'Não reconheci os mods deste item mágico.' }

    const baseType = item.rarity === 'Magic' ? findBaseType(item.name, this.bases[item.lang] ?? []) : undefined
    const explicitCount = mods.filter((m) => m.group !== 'implicit').length

    const similarNeed = explicitCount <= 2 ? explicitCount : Math.ceil(explicitCount * 0.7)
    let exact: TradeResult | null = null
    // Com 3+ mods: primeiro só itens com TODOS os mods. Se houver anúncios suficientes, é a melhor comparação.
    if (explicitCount >= 3 && item.rarity !== 'Unique') {
      exact = await this.runSearch(item, league, buildTradeQuery(item, mods, { baseType, allMods: true }), toExalted)
      if (exact.kind !== 'listings') return exact
      if (exact.total >= MIN_EXACT) return { ...exact, mods: explicitCount, need: explicitCount }
      const wait = this.waitSeconds()
      if (wait > 0) return { ...exact, mods: explicitCount, need: explicitCount }
    }
    const exactInfo = exact?.kind === 'listings' ? { total: exact.total, min: exact.min, url: exact.url } : undefined

    let r = await this.runSearch(item, league, buildTradeQuery(item, mods, { baseType }), toExalted)
    // Nada parecido: tenta uma vez com filtros folgados (metade dos mods, sem valor mínimo).
    if (r.kind === 'listings' && r.total === 0 && explicitCount > 1 && this.waitSeconds() === 0) {
      const relaxed = await this.runSearch(item, league, buildTradeQuery(item, mods, { baseType, relaxed: true }), toExalted)
      if (relaxed.kind === 'listings') r = { ...relaxed, relaxed: true }
    }
    if (r.kind !== 'listings') return r
    // A última busca aberta pela bandeja continua sendo a dos itens parecidos.
    return { ...r, mods: explicitCount, need: r.relaxed ? undefined : similarNeed, exact: exactInfo }
  }

  private async runSearch(
    item: ParsedItem,
    league: string,
    query: Record<string, unknown>,
    toExalted: (amount: number, currency: string) => number | null
  ): Promise<TradeResult> {
    const base = `${host(item.lang)}/api/trade2`
    const leaguePath = encodeURIComponent(league)
    const headers = { 'User-Agent': this.userAgent(), 'Content-Type': 'application/json', Accept: 'application/json' }
    this.history = [...this.history.filter((t) => Date.now() - t < 3600_000), Date.now()]
    const res = await this.fetchFn(`${base}/search/poe2/${leaguePath}`, { method: 'POST', headers, body: JSON.stringify(query) })
    this.readLimits(res.headers, res.status)
    if (res.status === 429) return { kind: 'wait', seconds: Math.ceil((this.blockedUntil - Date.now()) / 1000) }
    const body = (await res.json()) as { id?: string; total?: number; result?: string[]; error?: { message?: string } }
    if (!res.ok || !body.id) return { kind: 'error', message: body.error?.message ?? `HTTP ${res.status}` }

    this.lastSearchUrl = `${host(item.lang)}/trade2/search/poe2/${leaguePath}/${body.id}`
    const ids = (body.result ?? []).slice(0, 10)
    if (!ids.length) return { kind: 'listings', total: 0, min: null, median: null, suggested: null, url: this.lastSearchUrl, mods: 0 }

    const f = await this.fetchFn(`${base}/fetch/${ids.join(',')}?query=${body.id}`, { headers })
    const fetched = (await f.json()) as { result?: ({ listing?: { price?: { amount?: number; currency?: string } } } | null)[] }
    const raw = (fetched.result ?? []).map((x) => x?.listing?.price)
    this.lastPrices = raw.map((p) => (p ? `${p.amount} ${p.currency}` : '?'))
    const prices = raw
      .map((p) => (p?.amount && p.currency ? toExalted(p.amount, p.currency) : null))
      .filter((v): v is number => v !== null)
    const s = summarize(prices)
    return {
      kind: 'listings',
      total: body.total ?? ids.length,
      min: s?.min ?? null,
      median: s?.median ?? null,
      suggested: s?.suggested ?? null,
      url: this.lastSearchUrl,
      mods: 0
    }
  }
}
