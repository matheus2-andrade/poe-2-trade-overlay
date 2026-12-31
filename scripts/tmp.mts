import { TradeClient } from '../src/main/trade/client'
import { parseItemText } from '../src/shared/itemText'
import { summarize, buildFeatureQuery, stepsFor } from '../src/shared/tradeQuery'
import { clean, ptText } from './ptText.mjs'
const m = process.argv[2], UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2'
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1, aug: 0.1 }
const post = async (body: any) => { await new Promise((r) => setTimeout(r, 6500)); const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify(body) })).json(); if (!s.result?.length) return { total: s.total, err: s.error?.message, items: [] as any[] }; const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json(); return { total: s.total, items: (g.result ?? []).filter(Boolean) } }
const show = (l: string, r: any) => { const p = r.items.map((x: any) => x.listing.price).filter(Boolean); console.log(`  ${l}: ${r.total} anúncios, sugerido ${summarize(p.map((x: any) => (R[x.currency] ?? 0) * x.amount))?.suggested} ex | ${r.err ?? p.map((x: any) => x.amount + ' ' + x.currency).join(', ')}`) }
const E = ['3489782002','2482852589','3917489142','2974417149','2891184298','587431675','3556824919','2866361420','2106365538','124859000','3981240776','3299347043'].map((n) => ({ id: 'explicit.stat_' + n, value: { min: 5 } }))
const P = ['total_life','total_elemental_resistance','total_attributes','total_mana'].map((n) => ({ id: 'pseudo.pseudo_' + n, value: { min: 5 } }))
const C = [['3981240776','2704225257'],['587431675','2194114101'],['3556824919','1604736568']].map((p) => ({ type: 'count', value: { min: 1 }, filters: p.map((n) => ({ id: 'explicit.stat_' + n, value: { min: 5 } })) }))
const Q = (e: number, p: number, c: number, o: any = {}) => ({ query: { status: { option: 'securable' }, ...(o.base ? { type: 'Amuleto Solar' } : {}), stats: [...(e + p ? [{ type: 'and', filters: [...P.slice(0, p), ...E.slice(0, e)] }] : []), ...C.slice(0, c)], filters: { type_filters: { filters: { ...(o.base ? {} : { category: { option: 'accessory.amulet' } }), rarity: { option: 'nonunique' } } }, misc_filters: { filters: { corrupted: { option: 'false' } } } } }, sort: { price: 'asc' } })
const T: Record<string, [number, number, number, any?][]> = {
  cA: [[6,0,0],[8,0,0],[10,0,0],[12,0,0],[4,2,0],[6,2,0],[8,2,0]],
  cB: [[3,3,0],[5,3,0],[4,4,0],[1,3,0],[2,4,0],[7,1,0],[9,1,0]],
  cC: [[1,0,1],[3,0,1],[5,0,1],[7,0,1],[2,2,1],[3,2,1],[4,2,1]],
  cD: [[0,0,2],[2,0,2],[4,0,2],[1,1,2],[2,1,2],[2,2,2],[0,2,2]],
  cE: [[2,2,1,{base:1}],[4,2,1,{base:1}],[2,2,2,{base:1}],[4,2,2,{base:1}],[8,2,0,{base:1}],[4,4,0,{base:1}],[0,0,3]],
  cF: [[2,3,1],[3,3,1],[1,3,1],[3,1,2],[4,1,1],[5,1,1],[6,1,1]]
}
if (T[m]) { for (const [e, p, c, o] of T[m]) { await new Promise((r) => setTimeout(r, 6000)); const r = await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify(Q(e, p, c, o)) }); const b: any = await r.json().catch(() => ({})); console.log(`mods ${e} totais ${p} grupos ${c}${o ? ' base' : ''} → ${b.total ?? b.error?.message?.slice(0, 40) ?? r.status}`) } }
else {
  const cats = ({ sring: ['accessory.ring'], samulet: ['accessory.amulet'], sbelt: ['accessory.belt', 'armour.quiver'], sarmour: ['armour.chest', 'armour.gloves', 'armour.boots', 'armour.helmet', 'armour.shield', 'armour.focus'], sweapon: ['weapon.warstaff', 'weapon.bow', 'weapon.crossbow', 'weapon.spear', 'weapon.onemace', 'weapon.twomace', 'weapon.sceptre'] } as any)[m]
  const c: any = new TradeClient('.cache', ((u: string, i: any) => fetch(u, i)) as never, () => UA); await c.ensureData('pt')
  const seen = new Map<string, { n: number; counted: boolean; cat: string }>()
  for (const cat of cats) for (const [lo, hi] of cats.length > 2 ? [[1, 40]] : [[0.3, 1], [1, 3], [3, 40]]) {
    const r = await post({ query: { status: { option: 'securable' }, stats: [{ type: 'and', filters: [] }], filters: { type_filters: { filters: { category: { option: cat }, rarity: { option: 'rare' } } }, misc_filters: { filters: { corrupted: { option: 'false' } } }, trade_filters: { filters: { indexed: { option: '1day' }, price: { min: lo, max: hi, option: 'divine' } } } } }, sort: { price: 'desc' } })
    if (r.err) console.log(cat, r.err)
    for (const x of r.items) for (const im of x.item.implicitMods ?? []) {
      const i = parseItemText(ptText({ ...x.item, explicitMods: [], runeMods: [], enchantMods: [], grantedSkills: [] })); if (!i) continue
      const k = `${cat} | ${x.item.baseType} | ${clean(im.description).replace(/\d+(\.\d+)?/g, '#')}`
      const s = seen.get(k) ?? { n: 0, counted: c.describe(i).features.some((f: any) => /^(pseudo|explicit|implicit|skill)/.test(f.id)), cat }; s.n++; seen.set(k, s)
    }
  }
  for (const [k, v] of [...seen].sort((a, b) => b[1].n - a[1].n)) console.log(v.counted ? 'conta ' : 'IGNORA', v.n, k)
}
