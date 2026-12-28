const H = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)', 'Content-Type': 'application/json' }
const L = 'Conquerors of Wraeclast', api = 'https://www.pathofexile.com/api/trade2'
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2')
async function s(name: string, query: any, detail = 0) {
  await sleep(11000)
  const r: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query, sort: { price: 'asc' } }) })).json().catch(() => ({}))
  if (!r.result?.length) return console.log(`### ${name}: total ${r.total} ${r.error?.message ?? ''}`)
  const n = Math.min(r.result.length, 100)
  const pick = n <= 10 ? r.result.slice(0, 10) : [...r.result.slice(0, 5), ...[0.25, 0.5, 0.75, 0.9, 1].map((q) => r.result[Math.floor((n - 1) * q)])]
  const f: any = await (await fetch(`${api}/fetch/${pick.join(',')}?query=${r.id}`, { headers: H })).json()
  console.log(`### ${name}: total ${r.total} | ${f.result.map((x: any) => `${x?.listing.price?.amount} ${x?.listing.price?.currency}`).join(', ')}`)
  for (const x of f.result.slice(0, detail)) { const i = x.item; console.log(`   ${x.listing.price?.amount} ${x.listing.price?.currency} ${i.typeLine}${i.corrupted ? ' corr' : ''}${i.sanctified ? ' sanct' : ''}: ${[...(i.runeMods ?? []).filter((m: any) => !/Bonded/.test(m.description)).map((m: any) => 'R:' + clean(m.description)), ...(i.explicitMods ?? []).map((m: any) => clean(m.description))].join(' / ')}`) }
}
const st = { option: 'securable' }
const q = (category: string, f: [string, number?][], eq: any = {}, extra: any = {}) => ({ status: st, stats: [{ type: 'and', filters: f.map(([id, min]) => ({ id, ...(min ? { value: { min } } : {}) })) }], filters: { type_filters: { filters: { category: { option: category }, rarity: { option: 'nonunique' } } }, equipment_filters: { filters: eq }, misc_filters: { filters: { corrupted: { option: 'false' }, ...extra } } } })
const m = process.argv[2]
const C = 'explicit.stat_4226189338', SP = 'explicit.stat_2886964002', W = 'explicit.stat_3973629633', CA = 'explicit.stat_2891184298'
if (m === 'cajado') {
  const fl: any = await (await fetch(`${api}/data/filters`, { headers: H })).json(); console.log(JSON.stringify(fl.result.find((g: any) => g.id === 'misc_filters')))
  const ex: any = await (await fetch(`${api}/data/stats`, { headers: H })).json(); const GC = ex.result[1].entries.find((e: any) => /^Gain #% of Damage as Extra Chaos Damage$/i.test(e.text)).id; console.log(GC)
  const t = (n: string, f: any, d = 0) => s(n, q('weapon.staff', f), d)
  await t('chaos5', [[C, 5]]); await t('chaos5 spell45', [[C, 5], [SP, 45]], 3); await t('chaos5 wither30', [[C, 5], [W, 30]], 5); await t('chaos5 extra30', [[C, 5], [GC, 30]], 4)
  await t('chaos5 spell42 extra29', [[C, 5], [SP, 42], [GC, 29]], 10); await t('chaos5 wither30 spell42', [[C, 5], [SP, 42], [W, 30]], 10); await t('chaos5 wither30 extra29', [[C, 5], [GC, 29], [W, 30]], 10)
  await t('chaos5 cast24 wither30', [[C, 5], [CA, 24], [W, 30]], 10); await t('4 mods', [[C, 5], [SP, 30], [GC, 20], [W, 20]], 10); await t('5 mods soltos', [[C, 4], [SP, 28], [GC, 20], [W, 20], [CA, 16]], 10)
}
if (m === 'cajado2') {
  const t = (n: string, f: any, d = 0) => s(n, q('weapon.staff', f), d)
  const R1 = 'rune.stat_124131830', R2 = 'rune.stat_805298720'
  await t('runa spell', [[C, 5], [R1, 1]], 5); await t('sem exigir', [[C, 5], [SP, 40]]); await t('spell40 + runa', [[C, 5], [SP, 40], [R1, 1]], 5); await t('spell40 + 2 runas', [[C, 5], [SP, 40], [R1, 1], [R2, 1]], 5); await t('runa maldicao', [[C, 5], [R2, 1]], 5)
  await t('wither30+runa', [[C, 5], [W, 30], [R1, 1]], 10)
  await s('santificados', q('weapon.staff', [[C, 5]], {}, { sanctified: { option: 'true' } }), 5)
}
const RES = 'pseudo.pseudo_total_elemental_resistance', RAR = 'explicit.stat_3917489142', ACC = 'explicit.stat_803737631'
const DEC = 'rune.stat_2547063279', RW = 'rune.stat_3973629633'
const g = (n: string, f: any, es: number, d = 0) => s(n, q('armour.gloves', f, { es: { min: es } }), d)
if (m === 'luva') {
  await g('es215 res79 rar15', [[RES, 79], [RAR, 15]], 215, 10); await g('es175 res64 rar12', [[RES, 64], [RAR, 12]], 175, 5); await g('es175 rar12', [[RAR, 12]], 175); await g('es215 rar15', [[RAR, 15]], 215, 5); await g('es215 res79', [[RES, 79]], 215, 5); await g('acc es175 res64 rar12', [[RES, 64], [RAR, 12], [ACC, 250]], 175, 10); await g('es215', [], 215)
}
if (m === 'luva2') {
  await g('decay es175', [[DEC]], 175, 3); await g('decay es175 rar12 res64', [[DEC], [RES, 64], [RAR, 12]], 175, 10); await g('runa wither es175', [[RW, 20]], 175, 5); await g('runa wither es175 rar12 res64', [[RW, 20], [RES, 64], [RAR, 12]], 175, 10); await g('2 runas', [[RW, 20], [DEC]], 175, 5); await g('2 runas sem es', [[RW, 20], [DEC]], 1, 5)
}
const j = (n: string, f: string[], c = 'false', d = 0) => s(n, { status: st, name: "Pale Sovereign's Demand", stats: [{ type: 'and', filters: f.map((id) => ({ id })) }], filters: { misc_filters: { filters: { corrupted: { option: c } } } } }, d)
const LE = 'explicit.stat_1867001943|', MO = 'explicit.stat_3850797892|', GR = 'explicit.stat_2541588780|'
if (m === 'joia') { await j('as 3', [LE + 11, MO + 58, GR + 16], 'false', 10); await j('ruina+arcana', [MO + 58, GR + 16], 'false', 10); await j('egide+arcana', [LE + 11, GR + 16], 'false', 5); await j('egide+ruina', [LE + 11, MO + 58], 'false', 5); await j('so arcana maior', [GR + 16], 'false', 5); await j('so ruina', [MO + 58], 'false', 5); await j('so egide', [LE + 11], 'false', 5); await j('nenhum', []) }
if (m === 'joia2') { for (const n of [1, 5, 8, 12, 19]) await j('maior ' + n, [GR + n], 'false', 2); for (const n of [2, 24, 43, 55]) await j('moderada ' + n, [MO + n], 'false', 2) }
