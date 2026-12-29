const H = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)' }
for (const h of ['br', 'www']) {
  const d: any = await (await fetch(`https://${h}.pathofexile.com/api/trade2/data/stats`, { headers: H })).json()
  const all = d.result.filter((g: any) => g.id === 'explicit').flatMap((g: any) => g.entries)
  const norm = (t: string) => t.replace(/\s*\((local|Local)\)$/, '').toLowerCase()
  const local = all.filter((e: any) => /\((local|Local)\)$/.test(e.text))
  for (const l of local) {
    const same = all.filter((e: any) => !/\((local|Local)\)$/.test(e.text) && norm(e.text) === norm(l.text))
    console.log(h, l.id, JSON.stringify(l.text), '=>', same.map((s: any) => s.id).join(' ') || 'SEM GLOBAL IGUAL')
  }
  for (const e of all) if (['2866361420', '2106365538', '2482852589', '709508406', '803737631'].some((i) => e.id.endsWith(i)) || /^(#% increased (Global )?(Armour|Evasion)|(Armadura|Evasão|Taxa).{0,20}aumentad)/i.test(e.text)) console.log(h, 'TEXTO', e.id, JSON.stringify(e.text))
}
