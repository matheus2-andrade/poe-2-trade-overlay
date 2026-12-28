const H = { 'User-Agent': 'vaalet-cli/0.4 (uso pessoal)' }
for (const h of ['www', 'br']) {
  const d: any = await (await fetch(`https://${h}.pathofexile.com/api/trade2/data/stats`, { headers: H })).json()
  const all = d.result.flatMap((g: any) => g.entries)
  console.log(h, 'LOCAL', [...new Set(all.filter((e: any) => /\(local\)/i.test(e.text)).map((e: any) => `${e.id.split('.')[1]} ${e.text}`))].join('\n'))
  console.log(h, 'TRAVESSAO', all.filter((e: any) => / [—–] /.test(e.text)).map((e: any) => e.id + ' ' + e.text).slice(0, 20))
  const bar = d.result.map((g: any) => [g.id, [...new Set(g.entries.filter((e: any) => e.id.includes('|')).map((e: any) => e.id.split('|')[0]))].map((i: any) => i + ' ' + g.entries.find((e: any) => e.id.startsWith(i)).text)])
  console.log(h, 'BARRA', JSON.stringify(bar))
  const runes = d.result.find((g: any) => g.id === 'rune').entries.filter((e: any) => !/^(Bonded|Vinculado)/.test(e.text))
  console.log(h, 'RUNAS', runes.length, runes.map((e: any) => e.text.replace(/\n/g, '\\n')).join(' ;; '))
}
