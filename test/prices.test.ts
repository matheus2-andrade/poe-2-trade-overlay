import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildIndex, findPrice, formatPrice } from '../src/shared/lookup'
import { CachedHttp, type FetchFn } from '../src/main/prices/http'
import { conversionFromCore, normalizeExchange, normalizeStash, parseLeagues } from '../src/main/prices/normalize'
import { PriceService } from '../src/main/prices/service'

const currencyBody = {
  core: {
    primary: 'divine',
    secondary: 'exalted',
    rates: { exalted: 400, chaos: 25 },
    items: [
      { id: 'divine', name: 'Divine Orb', image: '/gen/image/divine.png', category: 'Currency' },
      { id: 'exalted', name: 'Exalted Orb', image: '/gen/image/exalted.png', category: 'Currency' },
      { id: 'mirror', name: 'Mirror of Kalandra', image: 'https://web.poecdn.com/mirror.png', category: 'Currency' }
    ]
  },
  lines: [
    { id: 'exalted', primaryValue: 0.0025, volumePrimaryValue: 1000 },
    { id: 'mirror', primaryValue: 120, volumePrimaryValue: 5 }
  ]
}

const runesBody = {
  core: { primary: 'divine', rates: { exalted: 400 }, items: [{ id: 'iron-rune', name: 'Iron Rune', image: '/r.png' }] },
  lines: [{ id: 'iron-rune', primaryValue: 0.005 }]
}

const uniquesBody = {
  lines: [
    { id: 1, detailsId: 'the-adorned', name: 'The Adorned', category: 'Jewel', primaryValue: 2, listingCount: 40, icon: 'https://x/a.png' },
    { id: 2, name: 'Broken', primaryValue: 0 }
  ]
}

describe('normalize', () => {
  it('lê ligas', () => {
    expect(parseLeagues([{ id: 'Dawn', name: 'Dawn of the Hunt' }, { id: 'Standard', name: 'Standard' }])).toEqual([
      { id: 'Dawn', name: 'Dawn of the Hunt' },
      { id: 'Standard', name: 'Standard' }
    ])
  })

  it('converte com taxas "unidades por 1 primary"', () => {
    const c = conversionFromCore(currencyBody.core)!
    expect(c.exaltedPerPrimary).toBe(400)
    expect(c.divinePerPrimary).toBe(1)
  })

  it('detecta taxas na direção inversa', () => {
    const c = conversionFromCore({ primary: 'divine', rates: { exalted: 1 / 400 } })!
    expect(c.exaltedPerPrimary).toBeCloseTo(400)
  })

  it('funciona com primary = exalted usando a linha da divine', () => {
    const c = conversionFromCore({ primary: 'exalted', rates: {} }, [{ id: 'divine', primaryValue: 400 }])!
    expect(c.exaltedPerPrimary).toBe(1)
    expect(c.divinePerPrimary).toBeCloseTo(1 / 400)
  })

  it('normaliza o exchange, com ícone absoluto e a moeda de referência', () => {
    const conv = conversionFromCore(currencyBody.core, currencyBody.lines)!
    const items = normalizeExchange('Currency', currencyBody, conv)
    const ex = items.find((i) => i.id === 'exalted')!
    expect(ex).toMatchObject({ name: 'Exalted Orb', exalted: 1, divine: 0.0025, icon: 'https://web.poecdn.com/gen/image/exalted.png' })
    expect(items.find((i) => i.id === 'mirror')).toMatchObject({ exalted: 48000, divine: 120 })
    expect(items.find((i) => i.id === 'divine')).toMatchObject({ exalted: 400, divine: 1 })
  })

  it('normaliza únicos e ignora linhas sem preço', () => {
    const conv = conversionFromCore(currencyBody.core)!
    const items = normalizeStash('UniqueJewels', uniquesBody, conv)
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: 'the-adorned', exalted: 800, divine: 2, volume: 40 })
  })
})

describe('lookup', () => {
  it('acha por nome e formata', () => {
    const idx = buildIndex({
      version: 1,
      league: { id: 'x', name: 'x' },
      fetchedAt: '',
      divineInExalted: 400,
      failedCategories: [],
      items: [{ id: 'mirror', name: 'Mirror of Kalandra', category: 'Currency', exalted: 48000, divine: 120 }]
    })
    const p = findPrice(idx, '  mirror of KALANDRA ')!
    expect(formatPrice(p)).toBe('120 div')
    expect(formatPrice({ exalted: 3.5, divine: 0.00875 })).toBe('3,5 ex')
    expect(formatPrice({ exalted: 1, divine: 0.0025 }, 20)).toBe('20 ex')
  })
})

// ---------- rede falsa ----------

type Route = { status: number; body?: unknown; etag?: string }
function fakeFetch(routes: (url: string, headers: Record<string, string>) => Route | Error): FetchFn & { calls: string[] } {
  const calls: string[] = []
  const fn = (async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push(url)
    const r = routes(url, init?.headers ?? {})
    if (r instanceof Error) throw r
    return {
      status: r.status,
      ok: r.status >= 200 && r.status < 300,
      headers: { get: (n: string) => (n.toLowerCase() === 'etag' ? (r.etag ?? null) : null) },
      json: async () => r.body
    }
  }) as FetchFn & { calls: string[] }
  fn.calls = calls
  return fn
}

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'poe2-'))
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('CachedHttp', () => {
  it('manda If-None-Match e usa o cache no 304', async () => {
    let seenEtag = ''
    const f = fakeFetch((_u, h) => {
      if (h['If-None-Match']) {
        seenEtag = h['If-None-Match']
        return { status: 304 }
      }
      return { status: 200, body: { a: 1 }, etag: 'W/"1"' }
    })
    const http = new CachedHttp(dir, f, () => 'test-ua')
    expect(await http.get('https://x/a')).toEqual({ body: { a: 1 }, source: 'network' })
    expect(await http.get('https://x/a')).toEqual({ body: { a: 1 }, source: 'not-modified' })
    expect(seenEtag).toBe('W/"1"')
  })

  it('cai para o cache quando a rede falha', async () => {
    let online = true
    const f = fakeFetch(() => (online ? { status: 200, body: { a: 2 } } : new Error('offline')))
    const http = new CachedHttp(dir, f, () => 'ua')
    await http.get('https://x/b')
    online = false
    expect(await http.get('https://x/b')).toEqual({ body: { a: 2 }, source: 'stale' })
  })
})

describe('PriceService', () => {
  const routes = (failRunes = false) =>
    (url: string): Route | Error => {
      if (url.endsWith('/leagues')) return { status: 200, body: [{ id: 'Dawn', name: 'Dawn of the Hunt' }] }
      if (url.includes('type=Currency')) return { status: 200, body: currencyBody }
      if (url.includes('type=Runes')) return failRunes ? { status: 500 } : { status: 200, body: runesBody }
      if (url.includes('type=UniqueJewels')) return { status: 200, body: uniquesBody }
      return { status: 404 }
    }

  it('monta o JSON único, salva em disco e reabre offline', async () => {
    const svc = new PriceService({ dataDir: dir, fetchFn: fakeFetch(routes()), userAgent: () => 'ua', league: () => 'auto', requestGapMs: 0 })
    const st = await svc.refresh()
    expect(st.status).toEqual({ state: 'idle' })
    expect(st.snapshot!.league.id).toBe('Dawn')
    expect(st.snapshot!.divineInExalted).toBe(400)
    const names = st.snapshot!.items.map((i) => i.name)
    expect(names).toEqual(expect.arrayContaining(['Divine Orb', 'Exalted Orb', 'Mirror of Kalandra', 'Iron Rune', 'The Adorned']))

    const offline = new PriceService({
      dataDir: dir,
      fetchFn: fakeFetch(() => new Error('offline')),
      userAgent: () => 'ua',
      league: () => 'auto',
      requestGapMs: 0
    })
    const loaded = await offline.loadFromDisk()
    expect(loaded!.items.length).toBe(st.snapshot!.items.length)
    const after = await offline.refresh()
    // Rede caiu: segue com os dados do cache HTTP e marca offline.
    expect(after.offline).toBe(true)
    expect(after.snapshot!.items.length).toBe(st.snapshot!.items.length)
  })

  it('mantém os preços anteriores de uma categoria que falhou', async () => {
    const svc = new PriceService({ dataDir: dir, fetchFn: fakeFetch(routes()), userAgent: () => 'ua', league: () => 'auto', requestGapMs: 0 })
    await svc.refresh()
    const failing = new PriceService({ dataDir: join(dir, 'other'), fetchFn: fakeFetch(routes(true)), userAgent: () => 'ua', league: () => 'auto', requestGapMs: 0 })
    failing.state = { ...failing.state, snapshot: svc.state.snapshot }
    const st = await failing.refresh()
    expect(st.snapshot!.failedCategories).toContain('Runes')
    expect(st.snapshot!.items.some((i) => i.name === 'Iron Rune')).toBe(true)
  })

  it('reporta erro quando não há liga nem cache', async () => {
    const svc = new PriceService({ dataDir: dir, fetchFn: fakeFetch(() => new Error('offline')), userAgent: () => 'ua', league: () => 'auto', requestGapMs: 0 })
    const st = await svc.refresh()
    expect(st.status.state).toBe('error')
    expect(st.snapshot).toBeNull()
  })
})

describe('categorias', () => {
  it('usa sempre o tipo consultado como categoria (base do "manter preços anteriores")', () => {
    const conv = conversionFromCore(currencyBody.core)!
    expect(normalizeStash('UniqueJewels', uniquesBody, conv)[0].category).toBe('UniqueJewels')
    const vaal = { ...runesBody, core: { ...runesBody.core, items: [{ id: 'iron-rune', name: 'Iron Rune', category: 'Vaal' }] } }
    expect(normalizeExchange('Runes', vaal, conv)[0].category).toBe('Runes')
  })
})

describe('taxa única', () => {
  it('Exalted de todas as categorias = Divine × taxa da Currency', async () => {
    const d = await mkdtemp(join(tmpdir(), 'poe2-'))
    // Runes com taxa própria diferente (300 em vez de 400).
    const runesOwnRate = { ...runesBody, core: { ...runesBody.core, rates: { exalted: 300 } }, lines: [{ id: 'iron-rune', primaryValue: 2 }] }
    const corrupted = { lines: [{ id: 9, name: 'Temporalis', primaryValue: 3, corrupted: true }, { id: 8, name: 'Temporalis', primaryValue: 4 }] }
    const f = fakeFetch((url) => {
      if (url.endsWith('/leagues')) return { status: 200, body: [{ id: 'L', name: 'L' }] }
      if (url.includes('type=Currency')) return { status: 200, body: currencyBody }
      if (url.includes('type=Runes')) return { status: 200, body: runesOwnRate }
      if (url.includes('type=UniqueArmours')) return { status: 200, body: corrupted }
      return { status: 404 }
    })
    const svc = new PriceService({ dataDir: d, fetchFn: f, userAgent: () => 'ua', league: () => 'auto', requestGapMs: 0 })
    const st = await svc.refresh()
    const rune = st.snapshot!.items.find((i) => i.id === 'iron-rune')!
    expect(rune).toMatchObject({ divine: 2, exalted: 800 })
    const temps = st.snapshot!.items.filter((i) => i.name === 'Temporalis')
    expect(temps.map((t) => t.variant ?? '').sort()).toEqual(['', 'corrompido'])
    expect(st.snapshot!.items.find((i) => i.id === 'exalted')).toMatchObject({ exalted: 1, divine: 0.0025 })
    await rm(d, { recursive: true, force: true })
  })
})
