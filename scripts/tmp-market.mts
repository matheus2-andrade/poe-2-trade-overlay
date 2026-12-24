const UA = { 'User-Agent': 'poe2-trade-overlay-cli/0.3 (uso pessoal)', 'Content-Type': 'application/json' }
const L = encodeURIComponent('Conquerors of Wraeclast')
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
const clean = (s: string) => s.replace(/\[([^\]|]+\|)?([^\]]+)\]/g, '$2').replace(/\n/g, ' ')
let n = 0
async function look(label: string, query: any, o: { lang?: string; dump?: number; pages?: number } = {}) {
  if (n++) await sleep(4300)
  const lang = o.lang ?? 'www'
  const r = await fetch(`https://${lang}.pathofexile.com/api/trade2/search/poe2/${L}`, { method: 'POST', headers: UA, body: JSON.stringify({ query: { status: { option: 'securable' }, ...query }, sort: { price: 'asc' } }) })
  const s: any = await r.json()
  console.log(`\n### ${label}: ${r.status} total ${s.total} ids ${s.result?.length} ${s.error?.message ?? ''}`)
  const ids: string[] = s.result ?? []
  for (let p = 0; p < (o.pages ?? 1) && ids.length > p * 10; p++) {
    const f: any = await (await fetch(`https://${lang}.pathofexile.com/api/trade2/fetch/${ids.slice(p * 10, p * 10 + 10).join(',')}?query=${s.id}`, { headers: UA })).json()
    for (const [i, x] of (f.result ?? []).entries()) {
      const it = x.item
      if (!p && i < (o.dump ?? 0)) console.log('DUMP', JSON.stringify({ properties: it.properties, req: it.requirements, imp: it.implicitMods, enc: it.enchantMods, rune: it.runeMods, exp: it.explicitMods, des: it.desecratedMods, fr: it.fracturedMods, gs: it.grantedSkills, sockets: it.sockets, ext: it.extended, keys: Object.keys(it) }))
      const ms = (k: string) => (it[k] ?? []).map((m: any) => k[0].toUpperCase() + ':' + clean(m.description ?? m))
      console.log(`${x.listing.price?.amount} ${x.listing.price?.currency}${it.corrupted ? ' C' : ''} s${it.sockets?.length ?? 0} q${(it.properties ?? []).find((q: any) => q.type === 6)?.values[0][0] ?? 0} ${x.listing.indexed.slice(5, 16)} ${(it.grantedSkills ?? []).map((g: any) => g.values[0][0]).join()} :: ${[...ms('enchantMods'), ...ms('implicitMods'), ...ms('explicitMods'), ...ms('desecratedMods'), ...ms('fracturedMods')].join(' / ').slice(0, 330)}`)
    }
    await sleep(800)
  }
}
const g = { name: 'Radiant Grief', type: 'Lace Hood' }
const no = { misc_filters: { filters: { corrupted: { option: 'false' } } } }
const yes = { misc_filters: { filters: { corrupted: { option: 'true' } } } }
const and = (...f: [string, number][]) => [{ type: 'and', filters: f.map(([id, min]) => ({ id, value: { min } })) }]
const EV = 'explicit.stat_124859000', LIFE = 'explicit.stat_3299347043', FIRE = 'explicit.stat_3372524247', LR = 'explicit.stat_1263695895', SK = 'skill.radiance'
const price = (min: number) => ({ trade_filters: { filters: { price: { min, option: 'divine' } } } })
const jobs: Record<string, () => Promise<void>> = {
  a: async () => {
    const chest = { type_filters: { filters: { rarity: { option: 'rare' }, category: { option: 'armour.chest' } } }, ...price(1) }
    const f = (id: string, min?: number) => ({ id, ...(min ? { value: { min } } : {}) })
    await look('explicit spirit E desecrated spirit', { filters: chest, stats: [{ type: 'and', filters: [f('explicit.stat_3981240776', 38), f('desecrated.stat_3981240776', 38)] }] })
    const F = 'stat_3372524247'
    await look('pseudo fogo so de runa', { filters: chest, stats: [{ type: 'and', filters: [f('pseudo.pseudo_total_fire_resistance', 10)] }, { type: 'not', filters: ['explicit', 'implicit', 'desecrated', 'crafted', 'fractured'].map((g) => f(`${g}.${F}`)) }, { type: 'and', filters: [f(`rune.${F}`)] }] }, { dump: 1 })
    await look('pseudo vida sem vida, com forca', { filters: chest, stats: [{ type: 'and', filters: [f('pseudo.pseudo_total_life', 20)] }, { type: 'not', filters: ['explicit', 'implicit', 'desecrated', 'crafted', 'fractured', 'rune'].map((g) => f(`${g}.stat_3299347043`)) }] })
    await look('muitos count', { filters: chest, stats: ['stat_3981240776', F, 'stat_3299347043', 'stat_1671376347', 'stat_4220027924', 'stat_2923486259'].map((x) => ({ type: 'count', value: { min: 1 }, filters: ['explicit', 'desecrated', 'crafted', 'fractured'].map((g) => f(`${g}.${x}`, 5)) })) })
    await look('collapse', { ...g, filters: { ...no, trade_filters: { filters: { collapse: { option: 'true' } } } }, stats: and([SK, 18]) })
    await look('1 dia', { ...g, filters: { ...no, trade_filters: { filters: { collapse: { option: 'true' }, indexed: { option: '1day' } } } }, stats: and([SK, 18]) })
    const flt: any = await (await fetch('https://br.pathofexile.com/api/trade2/data/filters', { headers: UA })).json()
    console.log(JSON.stringify(flt.result[1].filters[0].option.options.map((o: any) => [o.id, o.text])))
  }
}
await jobs[process.argv[2]]()
