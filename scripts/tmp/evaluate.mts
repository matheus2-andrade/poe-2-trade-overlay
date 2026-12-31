import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
// antes/ e depois/ são cópias do repositório nas duas versões comparadas (veja eval-workflow.yml).
import { TradeClient as Antes } from '../../antes/src/main/trade/client'
import { TradeClient as Depois } from '../../depois/src/main/trade/client'
import type { Feature } from '../../depois/src/shared/itemFeatures'
import { parseItemText } from '../../depois/src/shared/itemText'
import { rareSteps } from '../../depois/src/shared/tradeQuery'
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
const same = (f: Feature[]) => f
let change: (f: Feature[]) => Feature[] = same
let trace: any[] = []
const memo = new Map<string, any>()
const make = (C: any): any => {
  const c = new C('.cache', (u: string, i?: RequestInit) => fetch(u, i), () => UA)
  const describe = c.describe.bind(c), run = c.runSearch.bind(c)
  c.describe = (item: any) => { const d = describe(item); return { ...d, features: change(d.features) } }
  c.runSearch = async (...a: any[]) => { const r = await run(...a); if (r.kind === 'listings') trace.push([r.total, (r.rows ?? []).map((x: any) => (x.exalted === null ? null : Math.round(x.exalted * 10) / 10))]); return r }
  return c
}
const antes = make(Antes), client = make(Depois)
// As duas versões dividem o mesmo limite do trade e as mesmas buscas.
const waitReal = client.waitSeconds.bind(client), find = client.find.bind(client)
// O trade deixa ler anúncios 50 vezes a cada 5 minutos, e passar disso bloqueia por mais 5.
const reads: number[] = []
const pace = async () => { while (reads.filter((t) => Date.now() - t < 305_000).length >= 45) await sleep(2000); reads.push(Date.now()) }
const shared = async (lang: string, lg: string, q: any) => {
  const key = JSON.stringify(q)
  if (memo.has(key)) return memo.get(key)
  for (let i = 0; i < 8; i++) {
    for (let w = waitReal(); w > 0; w = waitReal()) await sleep((w + 1) * 1000)
    await pace()
    const r = await find(lang, lg, q)
    if (r.kind !== 'wait') { if (r.kind === 'found') memo.set(key, r); return r }
  }
  return { kind: 'error', message: 'limite' }
}
for (const c of [antes, client]) { c.waitSeconds = () => 0; c.find = shared }
// depois: a regra do PR 62. meio: ela com os fracos a 80%. forte: ela com os fracos tratados como os que pesam.
const STRATEGIES: Record<string, [any, (f: Feature[]) => Feature[]]> = {
  antes: [antes, same], depois: [client, same], meio: [client, weak(0.8)], forte: [client, (f) => f.map((x) => (x.addon ? x : { ...x, minor: false }))]
}
const data: any[] = JSON.parse(gunzipSync(Buffer.from([...readFileSync(process.argv[2], 'utf8').matchAll(/DATA:(\S+)/g)].map((m) => m[1]).join(''), 'base64')).toString())
const live = new Map<string, any>()
for (let i = 0; i < data.length; i += 10) {
  const ids = data.slice(i, i + 10).map((x) => x.id)
  await pace()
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
for (let n = 0; picks.length < 90 && n < 60; n++) for (const g of groups.values()) if (g[n] && picks.length < 90) picks.push(g[n])
const until = Date.now() + Number(process.env.MINUTES ?? 40) * 60_000
for (const x of picks) {
  memo.clear()
  if (Date.now() > until) break
  const item = parseItemText(asText(x.item))!
  const row: any = { id: x.id, cat: x.category, corrupted: !!x.item.corrupted, sellerAlive: x.seller ? alive.has(x.seller) : null, sold: Math.round(toEx(x.price.amount, x.price.currency)!), listed: x.indexed, r: {} }
  for (const [name, [c, how]] of Object.entries(STRATEGIES)) {
    change = how
    c.recent.clear(); trace = []
    let r = await c.search(item, league, toEx)
    for (let i = 0; r.kind === 'wait' && i < 3; i++) { await sleep((r.seconds + 1) * 1000); r = await c.search(item, league, toEx) }
    if (r.kind === 'listings') { row.r[name] = [r.suggested && Math.round(r.suggested), r.compared!.basis, r.total, r.min && Math.round(r.min), r.compared!.better ?? null, trace]; row.f ??= r.compared!.features.map((f: Feature) => `${f.minor ? '~' : ''}${f.label}${/\d/.test(f.label) ? '' : ` ${f.value?.toFixed(0)}`}`) } else row.r[name] = [r.kind, (r as any).message ?? '']
  }
  // Itens com implícito: a primeira comparação só com a mesma base e com qualquer uma, para testar regras depois sem buscar de novo.
  if (x.item.implicitMods?.length && item.baseType) {
    change = same
    const first = rareSteps(client.describe(item).features)[0]
    row.base = { name: item.baseType }
    for (const [name, sameBase] of [['mesma', true], ['qualquer', false]] as const) {
      ;(client as any).recent.clear(); trace = []
      const r = await client.priceStep(item, { ...first, sameBase }, league, toEx)
      row.base[name] = r.kind === 'listings' ? [r.suggested && Math.round(r.suggested), r.total, r.min && Math.round(r.min), trace] : [r.kind, (r as any).message ?? '']
    }
  }
  console.log('ROW:' + JSON.stringify(row))
}
