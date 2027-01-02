import { join } from 'node:path'
import { buildAdjustedQuery, type AdjustSearch } from '../../shared/adjust'
import { baseCounts, baseFeatures, rareFeatures, tradeCategory, uniqueFeatures, type Feature } from '../../shared/itemFeatures'
import { missingGemLevel } from '../../shared/gems'
import type { ParsedItem } from '../../shared/itemText'
import type { NameCandidate } from '../../shared/screenMatch'
import { baseTypes, buildStatMatchers, buildTranslation, findBaseType, namePairs, normKey, portugueseNames, readMods, readOptions, type StatMatcher, type TradeItemsData, type TradeStaticData, type TradeStatsData } from '../../shared/tradeData'
import { buildUpgradeQuery, compareItems, listedFeatures, missingFeatures, orient, singles, upgradeData, wantedFeatures, type ListedItem, type UpgradeData, type UpgradeListing, type UpgradeResult, type UpgradeSearch } from '../../shared/upgrade'
import craftTable from '../../shared/craftMods.json'
import type { ModTable } from '../../shared/craft'
import { buildFeatureQuery, buildTradeQuery, isTooComplex, lighten, MAX_COST, rareSteps, searchCost, settle, stepsFor, summarize, type Slack, type Step } from '../../shared/tradeQuery'
import type { Comparison, ListingRow, TradeResult } from '../../shared/types'
import { CachedHttp, type FetchFn } from '../prices/http'

const DAY = 24 * 60 * 60_000
/** Anúncios iguais ou melhores que bastam para confiar no preço deles. */
const ENOUGH = 3
/** Só da mesma base, exige mais: com 3 anúncios, um preço baixo vira "isca" e sobra o que um vendedor sonhou. A comparação com as outras bases desempata. */
const ENOUGH_BASE = 5
/** Raros: com menos anúncios que isto, é mais difícil o mais barato ser isca (medido em 126 raros que sumiram do trade, 31/12/2026). */
const FEW = 15
/** A partir daqui a ordem por preço do trade deixa de ser confiável. */
const CROWDED = 3000
const RESULT_TTL = 10 * 60_000
/** Parte do limite de buscas que a conta de crafting pode usar. */
const SPARE_SHARE = 0.75

/** Itens cujo preço depende do que cada um tem: atributos ou, nos equipamentos brancos, nível, qualidade e soquetes. */
export const isCompared = (item: ParsedItem): boolean =>
  item.rarity === 'Unique' || item.rarity === 'Rare' || item.rarity === 'Magic' || (item.rarity === 'Normal' && !!item.itemLevel && (!!tradeCategory(item.itemClass) || !!item.uses))

/** Raros e mágicos de equipamento: os únicos têm os mesmos atributos em todos os anúncios. */
export const isUpgradable = (item: ParsedItem): boolean => (item.rarity === 'Rare' || item.rarity === 'Magic') && !item.unidentified && !!tradeCategory(item.itemClass)
const TOO_COMPLEX = 'são atributos demais para o site. Desmarque alguns.'
/** Tipo da exigência de nível de personagem nos anúncios. */
const LEVEL_REQUIREMENT = 62

type ToExalted = (amount: number, currency: string) => number | null
type Listings = Extract<TradeResult, { kind: 'listings' }>
/** Espera a vez no limite do trade. Quem passa isto tem tempo: faz todas as comparações e deixa uma folga para os preços que o jogador pedir. */
export type Pause = (seconds: number) => Promise<void>
const host = (lang: 'en' | 'pt'): string => (lang === 'pt' ? 'https://br.pathofexile.com' : 'https://www.pathofexile.com')

interface Listed {
  listing?: { indexed?: string; price?: { amount?: number; currency?: string }; account?: { name?: string } }
  item?: ListedItem
}
interface Found {
  kind: 'found'
  total: number
  url: string
  /** Os primeiros anúncios, na ordem do site. */
  listed: Listed[]
}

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
  private readonly recent = new Map<string, { result: Listings; at: number }>()
  private readonly upgrades = new Map<string, { result: UpgradeResult; at: number }>()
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
    this.matchers[lang] = buildStatMatchers(stats, ['explicit', 'implicit', 'desecrated', 'fractured', 'crafted', 'rune', 'enchant', 'skill'])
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

  /** `share`: parte do limite que esta busca pode usar; o resto fica para os próximos preços. */
  private waitSeconds(share = 1): number {
    const now = Date.now()
    if (now < this.blockedUntil) return Math.ceil((this.blockedUntil - now) / 1000)
    for (const rule of this.policy) {
      const inWindow = this.history.filter((t) => now - t < rule.period * 1000)
      // Deixa uma folga de 1 busca em cada janela.
      const max = Math.max(1, Math.floor((rule.hits - 1) * share))
      // Espera sair da janela a busca que abre a vaga.
      if (inWindow.length >= max) return Math.ceil((rule.period * 1000 - (now - inWindow[inWindow.length - max])) / 1000)
    }
    return 0
  }

  /** Dá para fazer mais uma busca? Com `pause`, espera até dar. */
  private async free(pause?: Pause): Promise<boolean> {
    for (;;) {
      const wait = this.waitSeconds(pause ? SPARE_SHARE : 1)
      if (!wait) return true
      if (!pause) return false
      await pause(wait)
    }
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

  /** O que não dá para buscar, com o motivo. */
  private refuse(item: ParsedItem): TradeResult | null {
    if (missingGemLevel(item)) return { kind: 'error', message: 'Não li o nível desta gema, e o preço depende dele.' }
    if (item.unidentified) return { kind: 'error', message: 'Identifique o item: o preço depende dos atributos.' }
    return null
  }

  private cached(key: string, remember = true): Listings | null {
    const known = this.recent.get(key)
    if (!known || Date.now() - known.at >= RESULT_TTL) return null
    if (remember) this.lastSearchUrl = known.result.url
    return known.result
  }

  private keep(key: string, r: TradeResult): void {
    if (r.kind !== 'listings') return
    this.lastSearchUrl = r.url
    for (const [k, v] of this.recent) if (Date.now() - v.at >= RESULT_TTL) this.recent.delete(k)
    this.recent.set(key, { result: r, at: Date.now() })
  }

  /** Os atributos que contam no preço e a base do item. Precisa dos dados da língua (ensureData). */
  describe(item: ParsedItem): { features: Feature[]; unread: number; category?: string; baseType?: string; ownBase?: boolean } {
    if (item.rarity === 'Normal') return { features: baseFeatures(item), unread: 0, baseType: item.name }
    const { mods, unread, fixed, unreadImplicit } = readMods(item.lines, this.matchers[item.lang] ?? [], readOptions(item))
    const unique = item.rarity === 'Unique'
    const baseType = item.rarity === 'Magic' ? findBaseType(item.name, this.bases[item.lang] ?? []) : item.baseType
    return {
      features: unique ? uniqueFeatures(item, mods) : rareFeatures(item, mods),
      // Num único, o mod sem faixa é igual em todos e não muda o preço. Joias e tábuas são a exceção: sorteiam qual mod vem.
      unread: unique && !item.uses && !/jewel|joia/i.test(item.itemClass) ? unread.length - fixed : unread.length,
      category: unique ? undefined : tradeCategory(item.itemClass),
      baseType,
      ownBase: !!baseType && baseCounts(item, mods, unreadImplicit)
    }
  }

  /** Os reconhecedores de mods de uma língua (vazio antes de carregar). */
  statMatchers(lang: 'en' | 'pt'): StatMatcher[] {
    return this.matchers[lang] ?? []
  }

  /** Preço dos itens iguais ou melhores que um conjunto de atributos: uma comparação só, sem afrouxar nem usar o limite todo do trade. */
  async priceFeatures(item: ParsedItem, features: Feature[], league: string, toExalted: ToExalted, sameBase = false): Promise<TradeResult> {
    return this.priceStep(item, { ...rareSteps(features)[0], sameBase }, league, toExalted, SPARE_SHARE)
  }

  /** Preço dos itens que passam numa comparação escolhida por quem chama. `share`: parte do limite do trade que ela pode usar. */
  async priceStep(item: ParsedItem, step: Step, league: string, toExalted: ToExalted, share = 1): Promise<TradeResult> {
    const category = step.sameBase && item.baseType ? undefined : tradeCategory(item.itemClass)
    const query = (recent: boolean): Record<string, unknown> => buildFeatureQuery(item, step.features, { ...step, category, baseType: item.baseType, recent })
    const key = JSON.stringify([league, item.lang, query(false)])
    const known = this.cached(key, false)
    if (known) return known
    const wait = this.waitSeconds(share)
    if (wait > 0) return { kind: 'wait', seconds: wait }
    // O menu da bandeja abre a última busca: tem de continuar sendo a do preço, não a de um item que não existe.
    const opened = this.lastSearchUrl
    const r = await this.cheapest(item, league, query, toExalted)
    this.keep(key, r)
    this.lastSearchUrl = opened
    return r
  }

  /** Busca com os atributos e limites que o jogador escolheu na janela ajustável. */
  async searchAdjusted(item: ParsedItem, adjust: AdjustSearch, league: string, toExalted: ToExalted): Promise<TradeResult> {
    const refused = this.refuse(item)
    if (refused) return refused
    await this.ensureData(item.lang)
    const { features, category, baseType } = this.describe(item)
    const query = (recent: boolean): Record<string, unknown> =>
      isCompared(item) ? buildAdjustedQuery(item, features, adjust, { category, baseType }, recent) : buildTradeQuery(item, [])
    // Voltar a uma busca que já foi feita não gasta outra.
    const key = JSON.stringify([league, item.lang, query(false)])
    const known = this.cached(key)
    if (known) return known
    const wait = this.waitSeconds()
    if (wait > 0) return { kind: 'wait', seconds: wait }
    const r = isCompared(item) ? await this.cheapest(item, league, query, toExalted) : await this.runSearch(item, league, query(false), toExalted)
    if (r.kind === 'error' && isTooComplex(r.message)) return { kind: 'error', message: TOO_COMPLEX }
    this.keep(key, r)
    return r
  }

  /** O que dá para manter e acrescentar numa busca de melhoria; undefined quando o item não tem com o que comparar. */
  async describeUpgrade(item: ParsedItem): Promise<UpgradeData | undefined> {
    if (!isUpgradable(item)) return undefined
    // A tabela do que cada tipo de item pode ter está em inglês.
    await Promise.all([this.ensureData(item.lang), this.ensureData('en')])
    const features = orient(this.describe(item).features)
    return features.length ? upgradeData(features, this.missing(item)) : undefined
  }

  private missing(item: ParsedItem): Feature[] {
    return missingFeatures(item, this.statMatchers(item.lang), this.statMatchers('en'), craftTable as unknown as ModTable)
  }

  /** Itens com o que o jogador quer manter e o que falta no dele, dentro do orçamento. */
  async searchUpgrade(item: ParsedItem, search: UpgradeSearch, league: string, toExalted: ToExalted): Promise<UpgradeResult> {
    await Promise.all([this.ensureData(item.lang), this.ensureData('en')])
    const { category, ...described } = this.describe(item)
    const features = orient(described.features)
    const wanted = wantedFeatures(features, this.missing(item), search)
    if (!wanted.length) return { kind: 'error', message: 'Marque pelo menos um atributo.' }
    const query = (missing: number, recent = false): Record<string, unknown> => buildUpgradeQuery(item, wanted, search, { category, missing, recent })

    const key = JSON.stringify([league, item.lang, item.lines, query(0)])
    const known = this.upgrades.get(key)
    if (known && Date.now() - known.at < RESULT_TTL) return known.result
    const wait = this.waitSeconds()
    if (wait > 0) return { kind: 'wait', seconds: wait }

    let found = await this.find(item.lang, league, query(0))
    if (found.kind === 'found' && !search.first && found.total >= CROWDED && this.waitSeconds() === 0) {
      const fresh = await this.find(item.lang, league, query(0, true))
      if (fresh.kind === 'found' && fresh.total >= ENOUGH) found = { ...fresh, total: found.total }
    }
    // Ninguém tem tudo: mostrar a quem falta uma coisa só diz o que está travando a busca.
    let oneMissing = false
    if (found.kind === 'found' && !found.total && wanted.filter((f) => f.kind === 'stat' && !f.alternatives?.length).length > 1 && this.waitSeconds() === 0) {
      const near = await this.find(item.lang, league, query(1))
      if (near.kind === 'found' && near.total) {
        found = near
        oneMissing = true
      }
    }
    if (found.kind === 'error' && isTooComplex(found.message)) return { kind: 'error', message: TOO_COMPLEX }
    if (found.kind !== 'found') return found

    const { mods } = readMods(item.lines, this.statMatchers(item.lang), readOptions(item))
    const mine = [...features, ...singles(mods)]
    const ids = wanted.map((f) => f.id)
    const rows = found.listed.flatMap((x): UpgradeListing[] => {
      const row = this.listingRow(x, item.lang, toExalted)
      if (!row || !x.item) return []
      const level = x.item.requirements?.find((r) => r.type === LEVEL_REQUIREMENT)?.values?.[0]?.[0]
      return [
        {
          ...row,
          name: x.item.baseType ?? x.item.typeLine ?? '',
          ...(x.item.corrupted ? { corrupted: true } : {}),
          ...(level ? { level: Number(level) } : {}),
          changes: compareItems(mine, listedFeatures(item, x.item, this.statMatchers(item.lang)), ids)
        }
      ]
    })
    const result: UpgradeResult = { kind: 'upgrades', total: found.total, rows, url: found.url, oneMissing }
    for (const [k, v] of this.upgrades) if (Date.now() - v.at >= RESULT_TTL) this.upgrades.delete(k)
    this.upgrades.set(key, { result, at: Date.now() })
    return result
  }

  /** Com milhares de anúncios o trade não devolve os mais baratos de verdade; só com os do último dia, devolve. */
  private async cheapest(item: ParsedItem, league: string, query: (recent: boolean) => Record<string, unknown>, toExalted: ToExalted, pause?: Pause): Promise<TradeResult> {
    const first = await this.runSearch(item, league, query(false), toExalted)
    if (first.kind !== 'listings' || first.total < CROWDED || !(await this.free(pause))) return first
    const fresh = await this.runSearch(item, league, query(true), toExalted)
    return fresh.kind === 'listings' && fresh.total >= ENOUGH ? { ...fresh, total: first.total } : first
  }

  async search(item: ParsedItem, league: string, toExalted: ToExalted, pause?: Pause): Promise<TradeResult> {
    const refused = this.refuse(item)
    if (refused) return refused
    // O mesmo item de novo em poucos minutos não gasta outra busca.
    const key = JSON.stringify([league, item.name, item.baseType, item.corrupted, item.gemLevel, item.gemQuality, item.lines])
    const known = this.cached(key)
    if (known) return known
    if (!(await this.free(pause))) return { kind: 'wait', seconds: this.waitSeconds() || 1 }
    await this.ensureData(item.lang)
    const opened = this.lastSearchUrl
    const r = isCompared(item) ? await this.compare(item, league, toExalted, pause) : await this.runSearch(item, league, buildTradeQuery(item, []), toExalted)
    this.keep(key, r)
    // O menu da bandeja abre a última busca do jogador, não uma que o app fez sozinho.
    if (pause) this.lastSearchUrl = opened
    return r
  }

  /**
   * Preço de um item cujo valor depende dos atributos. Começa pelos anúncios iguais ou melhores em tudo;
   * se forem poucos, aceita itens um pouco piores e, por último, só o que mais pesa.
   */
  private async compare(item: ParsedItem, league: string, toExalted: ToExalted, pause?: Pause): Promise<TradeResult> {
    const { features, unread, ownBase, ...base } = this.describe(item)
    if (item.rarity !== 'Unique' && !features.length) return { kind: 'error', message: 'Não reconheci os mods deste item.' }
    const run = (fs: Feature[], opts: { slack: Slack; missing?: number; sameBase?: boolean }): Promise<TradeResult> =>
      this.cheapest(item, league, (recent) => buildFeatureQuery(item, fs, { ...base, ...opts, ...(opts.sameBase ? { category: undefined } : {}), recent }), toExalted, pause)

    const steps = stepsFor(item, features, ownBase)
    /** O que sobrou de cada comparação que o trade recusou inteira. */
    const lighter = new Map<number, Feature[]>()
    /** O maior custo que ainda pode passar: as comparações seguintes já começam dentro dele. */
    let allowed = Infinity
    let sameBase: Listings | null = null
    let better: Listings | null = null
    let last: { r: Listings; i: number } | null = null
    for (const [i, step] of steps.entries()) {
      // Já há preço com todos os mods menos um: quem só tem um deles vale menos.
      if (step.basis === 'part' && last && last.r.total >= ENOUGH && steps[last.i].basis === 'part' && step.features.length < steps[last.i].features.length) break
      // Sem folga no limite do trade: mostra o que já achou.
      if (i > 0 && !(await this.free(pause))) break
      let used = searchCost(step.features) > allowed ? lighten(step.features, allowed) : step.features
      if (used !== step.features) lighter.set(i, used)
      let r = await run(used, step)
      while (r.kind === 'error' && isTooComplex(r.message) && used.length > 1 && (await this.free(pause))) {
        allowed = searchCost(used) - 1
        used = lighten(used, Math.min(allowed, MAX_COST))
        lighter.set(i, used)
        r = await run(used, step)
      }
      if (r.kind !== 'listings') {
        if (last) break
        return r.kind === 'error' && isTooComplex(r.message) ? { kind: 'error', message: 'este item tem atributos demais para a busca do site.' } : r
      }
      if (step.sameBase) sameBase = r
      else if (step.basis === 'equal') better = r
      if (step.basis === 'part') {
        // O seu item tem tudo o que cada grupo destes tem: vale pelo menos o mais caro deles.
        // Com um ou dois anúncios, o preço é o que um vendedor quis pedir: só serve se não houver outro.
        const rank = (x: Listings): number => (x.total >= ENOUGH ? 1e12 : 0) + (x.suggested ?? 0)
        if (r.total && (!last || steps[last.i].basis !== 'part' || rank(r) > rank(last.r))) last = { r, i }
        continue
      }
      if (!last || r.total > last.r.total) last = { r, i }
      if (r.total >= (step.sameBase ? ENOUGH_BASE : ENOUGH)) break
    }
    const { r, i } = last!
    const { basis } = steps[i]
    const used = lighter.get(i) ?? steps[i].features
    const compared: Comparison = { basis, step: i, features, weak: used.filter((f) => f.minor && !f.addon).length, unread }
    if (used.length < steps[i].features.length) compared.dropped = steps[i].features.filter((f) => !used.includes(f)).map((f) => f.id)
    if (sameBase) compared.base = { name: base.baseType!, total: sameBase.total, min: sameBase.min, used: !!steps[i].sameBase }
    if (basis === 'equal' || !better) return { ...r, compared }
    compared.better = { total: better.total, min: better.min }
    // Aqui os mais baratos são justamente os piores que o seu: o preço do meio representa melhor.
    return { ...r, suggested: settle(basis === 'part' ? r.suggested : r.median, better.suggested), compared }
  }

  /** Uma busca e a leitura dos primeiros anúncios. */
  private async find(lang: 'en' | 'pt', league: string, query: Record<string, unknown>): Promise<Found | Extract<TradeResult, { kind: 'wait' | 'error' }>> {
    const base = `${host(lang)}/api/trade2`
    const leaguePath = encodeURIComponent(league)
    const headers = { 'User-Agent': this.userAgent(), 'Content-Type': 'application/json', Accept: 'application/json' }
    this.history = [...this.history.filter((t) => Date.now() - t < 3600_000), Date.now()]
    const res = await this.fetchFn(`${base}/search/poe2/${leaguePath}`, { method: 'POST', headers, body: JSON.stringify(query) })
    this.readLimits(res.headers, res.status)
    if (res.status === 429) return { kind: 'wait', seconds: Math.ceil((this.blockedUntil - Date.now()) / 1000) }
    // Em manutenção ou sobrecarregado, o site responde uma página em vez dos dados.
    const body = (await res.json().catch(() => ({}))) as { id?: string; total?: number; result?: string[]; error?: { message?: string } }
    if (!res.ok || !body.id) return { kind: 'error', message: body.error?.message ?? `o site não respondeu direito (HTTP ${res.status}). Tente de novo.` }

    const url = `${host(lang)}/trade2/search/poe2/${leaguePath}/${body.id}`
    this.lastSearchUrl = url
    const ids = (body.result ?? []).slice(0, 10)
    if (!ids.length) return { kind: 'found', total: 0, url, listed: [] }

    const f = await this.fetchFn(`${base}/fetch/${ids.join(',')}?query=${body.id}`, { headers })
    // Sem isto, o limite na leitura dos anúncios pareceria "há anúncios, mas sem preço".
    if (f.status === 429) {
      const seconds = Number(f.headers.get('retry-after')) || 60
      this.blockedUntil = Date.now() + seconds * 1000
      return { kind: 'wait', seconds }
    }
    const fetched = (await f.json().catch(() => ({}))) as { result?: (Listed | null)[] }
    return { kind: 'found', total: body.total ?? ids.length, url, listed: (fetched.result ?? []).filter((x): x is Listed => !!x) }
  }

  private listingRow({ listing: l }: Listed, lang: 'en' | 'pt', toExalted: ToExalted): ListingRow | null {
    const { amount, currency } = l?.price ?? {}
    return amount && currency ? { amount, currency: this.shortName(currency, lang), exalted: toExalted(amount, currency), indexed: l?.indexed } : null
  }

  private async runSearch(item: ParsedItem, league: string, query: Record<string, unknown>, toExalted: ToExalted): Promise<TradeResult> {
    const found = await this.find(item.lang, league, query)
    if (found.kind !== 'found') return found
    const { total, url, listed } = found
    if (!total) return { kind: 'listings', total: 0, min: null, median: null, suggested: null, url }
    // Um preço por vendedor (o mais barato), para ninguém ditar o preço sozinho. O filtro do próprio trade
    // para isso não garante que fique o mais barato de cada um.
    const sellers = new Set<string>()
    const raw = listed.filter((x) => {
      const name = x.listing?.account?.name
      if (!name) return true
      if (sellers.has(name)) return false
      sellers.add(name)
      return true
    })
    this.lastPrices = raw.map(({ listing: l }) => (l?.price ? `${l.price.amount} ${l.price.currency}` : '?'))
    const rows = raw.flatMap((x) => this.listingRow(x, item.lang, toExalted) ?? [])
    const made = item.rarity === 'Rare' || item.rarity === 'Magic'
    const s = summarize(rows.map((r) => r.exalted).filter((v): v is number => v !== null), made && total < FEW)
    return {
      kind: 'listings',
      total,
      min: s?.min ?? null,
      median: s?.median ?? null,
      suggested: s?.suggested ?? null,
      url,
      rows
    }
  }

  /** "divine" → "div"; as moedas sem apelido saem com o nome delas. */
  private shortName(id: string, lang: 'en' | 'pt'): string {
    const short: Record<string, string> = { exalted: 'ex', divine: 'div', chaos: 'caos' }
    const en = this.currencyNames.get(id)
    return short[id] ?? (lang === 'pt' && en ? this.ptNames?.[normKey(en)] : undefined) ?? en ?? id
  }
}
