import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { TradeClient } from '../../src/main/trade/client'
import type { Feature } from '../../src/shared/itemFeatures'
import { parseItemText } from '../../src/shared/itemText'
import { rareSteps } from '../../src/shared/tradeQuery'
import { readMods, readOptions } from '../../src/shared/tradeData'
const UA = 'vaalet-cli/0.4 (uso pessoal)'
const headers = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const api = 'https://www.pathofexile.com/api/trade2', league = process.env.LEAGUE!
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const RATES: Record<string, number> = JSON.parse(process.env.RATES!)
const toEx = (a: number, c: string) => (RATES[c] ? a * RATES[c] : null)
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')
export function asText(it: any): string {
  const mod = (kind: string, m: any) => {
    const mags = (m.mods ?? []).length === 1 ? m.mods[0].magnitudes : []
    const tier = Math.min(...(m.mods ?? []).map((x: any) => Number(String(x.tier ?? '').slice(1)) || 99))
    let i = 0
    return `{ ${kind}${tier < 99 ? ` "x" (Tier: ${tier})` : ''} }\n` + clean(m.description).replace(/\d+(?:\.\d+)?/g, (n) => { const g = mags[i++]; return g && g.min !== g.max && !g.min.startsWith('-') ? `${n}(${g.min}-${g.max})` : n })
  }
  return [`Item Class: ${clean(it.properties?.[0]?.name ?? '')}`, `Rarity: ${it.rarity}`, ...(it.name ? [it.name] : []), it.typeLine, '--------',
    ...(it.properties ?? []).slice(1).filter((p: any) => p.values.length).map((p: any) => `${clean(p.name)}: ${p.values.map((v: any) => v[0]).join(', ')}`),
    ...(it.sockets?.length ? [`Sockets: ${it.sockets.map(() => 'S').join(' ')}`] : []), '--------', `Item Level: ${it.ilvl}`, '--------',
    ...(it.enchantMods ?? []).map((m: any) => `${clean(m.description)} (enchant)`), ...(it.runeMods ?? []).map((m: any) => `${clean(m.description)} (rune)`),
    ...(it.grantedSkills ?? []).map((g: any) => `${g.name}: ${clean(g.values[0][0])}`), ...(it.implicitMods ?? []).map((m: any) => mod('Implicit Modifier', m)), '--------',
    ...[...(it.explicitMods ?? []), ...(it.fracturedMods ?? []), ...(it.desecratedMods ?? [])].map((m: any) => mod('Prefix Modifier', m)), ...(it.corrupted ? ['--------', 'Corrupted'] : [])].join('\n')
}
const weak = (part: number) => (f: Feature[]) => f.map((x) => (x.minor && !x.addon && x.value !== null ? { ...x, value: (x.value * part) / 0.6 } : x))
// nova: a regra de hoje. meio: fracos a 80%. forte: fracos tratados como os que pesam.
const STRATEGIES: Record<string, (f: Feature[]) => Feature[]> = { nova: (f) => f, meio: weak(0.8), forte: (f) => f.map((x) => (x.addon ? x : { ...x, minor: false })) }
let change = STRATEGIES.nova
const client = new TradeClient('.cache', ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => UA)
const plain = client.describe.bind(client)
client.describe = (item) => { const d = plain(item); return { ...d, features: change(d.features) } }
let trace: any[] = []
const memo = new Map<string, any>()
const c = client as any
const waitReal = c.waitSeconds.bind(client), find = c.find.bind(client), run = c.runSearch.bind(client)
c.waitSeconds = () => 0
c.find = async (lang: string, lg: string, q: any) => {
  const key = JSON.stringify(q)
  if (memo.has(key)) return memo.get(key)
  for (let i = 0; i < 8; i++) {
    for (let w = waitReal(); w > 0; w = waitReal()) await sleep((w + 1) * 1000)
    const r = await find(lang, lg, q)
    if (r.kind !== 'wait') { if (r.kind === 'found') memo.set(key, r); return r }
  }
  return { kind: 'error', message: 'limite' }
}
c.runSearch = async (...a: any[]) => { const r = await run(...a); if (r.kind === 'listings') trace.push([r.total, (r.rows ?? []).map((x: any) => (x.exalted === null ? null : Math.round(x.exalted * 10) / 10))]); return r }
const data: any[] = JSON.parse(gunzipSync(Buffer.from([...readFileSync(process.argv[2], 'utf8').matchAll(/DATA:(\S+)/g)].map((m) => m[1]).join(''), 'base64')).toString())
const live = new Map<string, any>()
for (let i = 0; i < data.length; i += 10) {
  const ids = data.slice(i, i + 10).map((x) => x.id)
  const f = await fetch(`${api}/fetch/${ids.join(',')}?realm=poe2`, { headers })
  if (i === 0) console.log('STATUS', f.status, f.headers.get('x-rate-limit-ip'))
  if (f.status === 429) { await sleep(1000 * Number(f.headers.get('retry-after') ?? 30)); i -= 10; continue }
  const j: any = await f.json().catch(() => null)
  if (!j?.result) { for (const id of ids) live.set(id, 'erro'); continue }
  for (const x of j.result) if (x && !x.gone) live.set(x.id, x)
  await sleep(1100)
}
const gone = data.filter((x) => !live.has(x.id))
const cut = data.filter((x) => { const l = live.get(x.id); return l?.listing && (l.listing.price?.amount !== x.price.amount || l.listing.price?.currency !== x.price.currency) })
console.log('RESUMO', new Date().toISOString(), 'total', data.length, 'sumiram', gone.length, 'mudaram preço', cut.length)
const BAND = [150, 330, 1300, 3400, 9500, Infinity]
const band = (x: any) => `${x.category} <${BAND.find((b) => toEx(x.price.amount, x.price.currency)! < b)}`
console.log('CORTES', JSON.stringify(cut.map((x) => [x.category, toEx(x.price.amount, x.price.currency), toEx(live.get(x.id).listing.price?.amount, live.get(x.id).listing.price?.currency)])))
const count: Record<string, number> = {}
for (const x of gone) count[band(x)] = (count[band(x)] ?? 0) + 1
console.log('FAIXAS', JSON.stringify(count))
// Vendedor que sumiu inteiro pode só ter fechado a loja.
const alive = new Set(data.filter((x) => live.has(x.id)).map((x) => x.seller))
// Um por categoria e preço de cada vez, para não pesar só as baratas; e um vendedor não domina.
const groups = new Map<string, any[]>()
const seen = new Set<string>()
for (const x of [...gone].sort((a, b) => toEx(b.price.amount, b.price.currency)! - toEx(a.price.amount, a.price.currency)!)) { if (x.seller) { if (seen.has(x.seller)) continue; seen.add(x.seller) }; groups.set(band(x), [...(groups.get(band(x)) ?? []), x]) }
const picks: any[] = []
for (let n = 0; picks.length < 400 && n < 60; n++) for (const g of groups.values()) if (g[n] && picks.length < 400) picks.push(g[n])
const until = Date.now() + Number(process.env.MINUTES ?? 7) * 60_000
const COUNTED = /to maximum Life|Resistances?$|to (Strength|Dexterity|Intelligence|all Attributes)|increased Movement Speed|to maximum Mana/i
await client.ensureData('en')
const only = picks.filter((x) => (x.item.implicitMods ?? []).some((m: any) => !COUNTED.test(clean(m.description))))
console.log('PICKS', picks.length, 'com implícito ignorado', only.length)
for (const x of only) {
  memo.clear()
  if (Date.now() > until) break
  const item = parseItemText(asText(x.item))!
  const { features } = client.describe(item)
  if (!features.length) continue
  const row: any = { id: x.id, cat: x.category, base: x.item.baseType, imp: x.item.implicitMods.map((m: any) => clean(m.description)), corrupted: !!x.item.corrupted, sellerAlive: alive.has(x.seller), sold: Math.round(toEx(x.price.amount, x.price.currency)! * 10) / 10, listed: x.indexed, w: {} }
  // Sem a regra da base: nome de base que ela não reconhece, busca pela categoria.
  const any = { ...item, baseType: 'x', name: 'x' }
  trace = []
  const r = await client.search(any as any, league, toEx)
  row.any = r.kind === 'listings' ? { s: r.suggested, basis: r.compared!.basis, total: r.total, trace } : r
  const steps = rareSteps(features)
  for (const k of [0, 1]) {
    trace = []
    const b: any = await client.priceStep(item, { ...steps[k], sameBase: true }, league, toEx)
    row['b' + k] = b.kind === 'listings' ? { s: b.suggested, med: b.median, total: b.total, trace } : b
    if (b.kind !== 'listings' || b.total >= 5) break
  }
  console.log('ROW:' + JSON.stringify(row))
}
