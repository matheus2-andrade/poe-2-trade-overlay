import { readFileSync } from 'node:fs'
import { gunzipSync, gzipSync } from 'node:zlib'
import { TradeClient } from '../../src/main/trade/client'
import type { Feature } from '../../src/shared/itemFeatures'
import { parseItemText } from '../../src/shared/itemText'
const UA = 'poe2-trade-overlay-cli/0.4 (uso pessoal)'
const headers = { 'User-Agent': UA, 'Content-Type': 'application/json' }
const api = 'https://www.pathofexile.com/api/trade2', league = 'Conquerors of Wraeclast'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const RATES: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1, annul: 60 }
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
const STRATEGIES: Record<string, (f: Feature[]) => Feature[]> = { atual: (f) => f.filter((x) => !x.minor), nova: (f) => f, forte: (f) => f.map((x) => ({ ...x, minor: false })) }
let change = STRATEGIES.atual
const client = new TradeClient('.cache', ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => UA)
const plain = client.describe.bind(client)
client.describe = (item) => { const d = plain(item); return { ...d, features: change(d.features) } }
let trace: any[] = []
const run = (client as any).runSearch.bind(client)
;(client as any).runSearch = async (...a: any[]) => { const r = await run(...a); if (r.kind === 'listings') trace.push([r.total, (r.rows ?? []).map((x: any) => x.exalted === null ? null : Math.round(x.exalted * 10) / 10)]); return r }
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
const band = (x: any) => `${x.category} ${Math.round(toEx(x.price.amount, x.price.currency)!)}`
console.log('CORTES', JSON.stringify(cut.map((x) => [x.category, toEx(x.price.amount, x.price.currency), toEx(live.get(x.id).listing.price?.amount, live.get(x.id).listing.price?.currency)])))
const count: Record<string, number> = {}
for (const x of gone) count[band(x)] = (count[band(x)] ?? 0) + 1
console.log('FAIXAS', JSON.stringify(count))
// Um por categoria e preço de cada vez, para não pesar só as baratas; e um vendedor não domina.
const groups = new Map<string, any[]>()
for (const x of gone) groups.set(band(x), [...(groups.get(band(x)) ?? []), x])
const picks: any[] = []
for (let n = 0; picks.length < 30 && n < 20; n++) for (const g of groups.values()) if (g[n] && picks.length < 30) picks.push(g[n])
const until = Date.now() + 11 * 60_000
for (const x of picks) {
  if (Date.now() > until) break
  const item = parseItemText(asText(x.item))!
  const row: any = { id: x.id, cat: x.category, sold: Math.round(toEx(x.price.amount, x.price.currency)!), listed: x.indexed, r: {} }
  for (const [name, c] of Object.entries(STRATEGIES)) {
    change = c
    ;(client as any).recent.clear(); trace = []
    let r = await client.search(item, league, toEx)
    for (let i = 0; r.kind === 'wait' && i < 3; i++) { await sleep((r.seconds + 1) * 1000); r = await client.search(item, league, toEx) }
    if (r.kind === 'listings') { row.r[name] = [r.suggested && Math.round(r.suggested), r.compared!.basis, r.total, r.min && Math.round(r.min), r.compared!.better ?? null, trace]; row.f ??= r.compared!.features.map((f) => `${f.minor ? '~' : ''}${f.label}${/\d/.test(f.label) ? '' : ` ${f.value?.toFixed(0)}`}${f.tier ? ` T${f.tier}` : ''}`) } else row.r[name] = [r.kind, (r as any).message ?? '']
  }
  console.log('ROW:' + JSON.stringify(row))
}
