import { EventEmitter } from 'node:events'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { League, PriceEntry, PriceSnapshot, PriceState } from '../../shared/types'
import { EXCHANGE_TYPES, STASH_TYPES, exchangeUrl, leaguesUrl, stashUrl } from './categories'
import { CachedHttp, type FetchFn } from './http'
import {
  conversionFromCore,
  normalizeExchange,
  normalizeStash,
  parseLeagues,
  type NinjaExchangeOverview,
  type NinjaStashOverview
} from './normalize'

/** O poe.ninja atualiza o PoE2 ~1x por hora; o plano fixa no mínimo 30 min entre coletas. */
export const MIN_REFRESH_MINUTES = 30

export interface PriceServiceOptions {
  dataDir: string
  fetchFn: FetchFn
  userAgent: () => string
  /** "auto" ou id de liga. */
  league: () => string
  /** Pausa entre requisições, para não martelar o poe.ninja. */
  requestGapMs?: number
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

export class PriceService extends EventEmitter {
  private readonly http: CachedHttp
  private readonly snapshotFile: string
  private timer: NodeJS.Timeout | null = null
  private running: Promise<PriceState> | null = null
  state: PriceState = { snapshot: null, status: { state: 'idle' }, leagues: [], offline: false, nextRefreshAt: null }

  constructor(private readonly opts: PriceServiceOptions) {
    super()
    this.http = new CachedHttp(join(opts.dataDir, 'http-cache'), opts.fetchFn, opts.userAgent)
    this.snapshotFile = join(opts.dataDir, 'prices.json')
  }

  private setState(patch: Partial<PriceState>): void {
    this.state = { ...this.state, ...patch }
    this.emit('state', this.state)
  }

  /** Carrega o último JSON salvo, para o app abrir rápido e funcionar offline. */
  async loadFromDisk(): Promise<PriceSnapshot | null> {
    try {
      const snap = JSON.parse(await readFile(this.snapshotFile, 'utf8')) as PriceSnapshot
      if (snap?.version !== 1 || !Array.isArray(snap.items)) return null
      this.setState({ snapshot: snap })
      return snap
    } catch {
      return null
    }
  }

  private async saveToDisk(snap: PriceSnapshot): Promise<void> {
    await mkdir(this.opts.dataDir, { recursive: true })
    const tmp = `${this.snapshotFile}.tmp`
    await writeFile(tmp, JSON.stringify(snap, null, 1))
    await rename(tmp, this.snapshotFile)
  }

  /** Agenda coletas periódicas. A primeira acontece já se o cache estiver velho. */
  schedule(minutes: number): void {
    const every = Math.max(MIN_REFRESH_MINUTES, minutes) * 60_000
    if (this.timer) clearInterval(this.timer)
    const age = this.state.snapshot ? Date.now() - Date.parse(this.state.snapshot.fetchedAt) : Infinity
    const first = Math.max(0, every - age)
    const setNext = (ms: number): void => this.setState({ nextRefreshAt: new Date(Date.now() + ms).toISOString() })
    setNext(first)
    this.timer = setTimeout(() => {
      void this.refresh()
      this.timer = setInterval(() => {
        setNext(every)
        void this.refresh()
      }, every)
      setNext(every)
    }, first)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  refresh(): Promise<PriceState> {
    if (!this.running) this.running = this.doRefresh().finally(() => (this.running = null))
    return this.running
  }

  private async doRefresh(): Promise<PriceState> {
    const gap = this.opts.requestGapMs ?? 400
    const total = 1 + EXCHANGE_TYPES.length + STASH_TYPES.length
    let done = 0
    let anyNetwork = false
    const progress = (): void => this.setState({ status: { state: 'updating', done, total } })
    progress()

    try {
      const leaguesRes = await this.http.get(leaguesUrl())
      anyNetwork ||= leaguesRes.source !== 'stale'
      const leagues = parseLeagues(leaguesRes.body)
      if (!leagues.length) throw new Error('O poe.ninja não retornou nenhuma liga.')
      const wanted = this.opts.league()
      const league: League = (wanted !== 'auto' && leagues.find((l) => l.id === wanted)) || leagues[0]
      done++
      progress()

      // A tela de Currency define a conversão para Exalted/Divine; vem primeiro.
      const currency = (await this.http.get(exchangeUrl(league.id, 'Currency'))) as {
        body: NinjaExchangeOverview
        source: string
      }
      anyNetwork ||= currency.source !== 'stale'
      const conv = conversionFromCore(currency.body.core, currency.body.lines)
      if (!conv) throw new Error('Não deu para converter preços para Exalted/Divine (formato do poe.ninja mudou?).')

      const prev = this.state.snapshot?.league.id === league.id ? this.state.snapshot : null
      const items: PriceEntry[] = normalizeExchange('Currency', currency.body, conv)
      const failed: string[] = []
      done++
      progress()

      const keepPrevious = (category: string): void => {
        failed.push(category)
        if (prev) items.push(...prev.items.filter((i) => i.category === category))
      }

      for (const type of EXCHANGE_TYPES.filter((t) => t !== 'Currency')) {
        await sleep(gap)
        try {
          const r = await this.http.get(exchangeUrl(league.id, type))
          anyNetwork ||= r.source !== 'stale'
          const body = r.body as NinjaExchangeOverview
          items.push(...normalizeExchange(type, body, conversionFromCore(body.core, body.lines) ?? conv))
        } catch {
          keepPrevious(type)
        }
        done++
        progress()
      }
      for (const type of STASH_TYPES) {
        await sleep(gap)
        try {
          const r = await this.http.get(stashUrl(league.id, type))
          anyNetwork ||= r.source !== 'stale'
          const body = r.body as NinjaStashOverview
          items.push(...normalizeStash(type, body, conversionFromCore(body.core) ?? conv))
        } catch {
          keepPrevious(type)
        }
        done++
        progress()
      }

      // Cada categoria traz a própria taxa de câmbio, tirada em horários um pouco
      // diferentes. Para a ordenação e as somas ficarem coerentes, o valor em Exalted
      // de tudo passa a ser o valor em Divine × a taxa única da tela de Currency.
      const divineInExalted = conv.exaltedPerPrimary / conv.divinePerPrimary
      for (const it of items) {
        if (it.id === 'exalted' && it.category === 'Currency') it.divine = round4(1 / divineInExalted)
        else if (!(it.id === 'divine' && it.category === 'Currency')) it.exalted = roundEx(it.divine * divineInExalted)
      }

      const snapshot: PriceSnapshot = {
        version: 1,
        league,
        fetchedAt: anyNetwork ? new Date().toISOString() : (prev?.fetchedAt ?? new Date().toISOString()),
        divineInExalted: Math.round(divineInExalted * 10) / 10,
        items: dedupe(items),
        failedCategories: failed
      }
      await this.saveToDisk(snapshot)
      this.setState({ snapshot, leagues, status: { state: 'idle' }, offline: !anyNetwork })
    } catch (err) {
      this.setState({
        status: { state: 'error', message: err instanceof Error ? err.message : String(err), at: new Date().toISOString() },
        offline: true
      })
    }
    return this.state
  }
}

const round4 = (v: number): number => Math.round(v * 10000) / 10000
const roundEx = (v: number): number => (v >= 100 ? Math.round(v * 10) / 10 : round4(v))

/** O mesmo id pode aparecer em duas categorias; fica o de maior volume. */
function dedupe(items: PriceEntry[]): PriceEntry[] {
  const map = new Map<string, PriceEntry>()
  for (const it of items) {
    const key = `${it.category}|${it.id}|${it.variant ?? ''}`
    const old = map.get(key)
    if (!old || (it.volume ?? 0) > (old.volume ?? 0)) map.set(key, it)
  }
  return [...map.values()]
}
