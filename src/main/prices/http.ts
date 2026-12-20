import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

export type FetchFn = (url: string, init?: { headers?: Record<string, string> }) => Promise<{
  status: number
  ok: boolean
  headers: { get(name: string): string | null }
  json(): Promise<unknown>
}>

interface CachedResponse {
  url: string
  etag?: string
  lastModified?: string
  savedAt: string
  body: unknown
}

export interface GetResult {
  body: unknown
  /** "network" = resposta nova; "not-modified" = 304, usou o cache; "stale" = rede falhou, usou o cache. */
  source: 'network' | 'not-modified' | 'stale'
}

export class HttpError extends Error {
  constructor(
    public readonly url: string,
    public readonly status: number
  ) {
    super(`HTTP ${status} em ${url}`)
  }
}

/**
 * GET com ETag e cache em disco, como o poe.ninja pede ("use conditional requests").
 * Cada URL fica num arquivo próprio, então o app abre e funciona sem internet.
 */
export class CachedHttp {
  constructor(
    private readonly dir: string,
    private readonly fetchFn: FetchFn,
    private readonly userAgent: () => string
  ) {}

  private file(url: string): string {
    return join(this.dir, createHash('sha1').update(url).digest('hex') + '.json')
  }

  async readCache(url: string): Promise<CachedResponse | null> {
    try {
      return JSON.parse(await readFile(this.file(url), 'utf8')) as CachedResponse
    } catch {
      return null
    }
  }

  private async writeCache(entry: CachedResponse): Promise<void> {
    await mkdir(this.dir, { recursive: true })
    const target = this.file(entry.url)
    const tmp = `${target}.${process.pid}.tmp`
    await writeFile(tmp, JSON.stringify(entry))
    await rename(tmp, target)
  }

  /** Como get(), mas nem consulta a rede se o cache tiver menos de maxAgeMs. */
  async getFresh(url: string, maxAgeMs: number): Promise<GetResult> {
    const cached = await this.readCache(url)
    if (cached && Date.now() - Date.parse(cached.savedAt) < maxAgeMs) return { body: cached.body, source: 'not-modified' }
    return this.get(url)
  }

  async get(url: string): Promise<GetResult> {
    const cached = await this.readCache(url)
    const headers: Record<string, string> = { 'User-Agent': this.userAgent(), Accept: 'application/json' }
    if (cached?.etag) headers['If-None-Match'] = cached.etag
    if (cached?.lastModified) headers['If-Modified-Since'] = cached.lastModified

    let res: Awaited<ReturnType<FetchFn>>
    try {
      res = await this.fetchFn(url, { headers })
    } catch (err) {
      if (cached) return { body: cached.body, source: 'stale' }
      throw err
    }

    if (res.status === 304 && cached) return { body: cached.body, source: 'not-modified' }
    if (!res.ok) {
      // 404 = categoria/liga que não existe: não adianta usar cache velho.
      if (cached && res.status !== 404) return { body: cached.body, source: 'stale' }
      throw new HttpError(url, res.status)
    }
    const body = await res.json()
    await this.writeCache({
      url,
      etag: res.headers.get('etag') ?? undefined,
      lastModified: res.headers.get('last-modified') ?? undefined,
      savedAt: new Date().toISOString(),
      body
    })
    return { body, source: 'network' }
  }
}
