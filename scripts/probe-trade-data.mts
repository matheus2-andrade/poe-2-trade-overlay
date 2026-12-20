// Diagnóstico: alinhamento dos únicos entre os dados do trade em inglês e português.
const UA = 'poe2-trade-overlay-probe/0.1 (uso pessoal)'
const get = async (u: string): Promise<any> => (await fetch(u, { headers: { 'User-Agent': UA } })).json()
const en = await get('https://www.pathofexile.com/api/trade2/data/items')
const br = await get('https://br.pathofexile.com/api/trade2/data/items')
for (let g = 0; g < en.result.length; g++) {
  const a = en.result[g].entries, b = br.result[g].entries
  const ua = a.filter((e: any) => e.flags?.unique), ub = b.filter((e: any) => e.flags?.unique)
  const na = a.filter((e: any) => !e.flags?.unique), nb = b.filter((e: any) => !e.flags?.unique)
  console.log(en.result[g].id, 'uniques', ua.length, ub.length, 'bases', na.length, nb.length)
  const i = ub.findIndex((e: any) => e.name === 'Catafrato de Podridão Titânica')
  if (i >= 0) for (let k = Math.max(0, i - 2); k <= i + 2; k++) console.log('  ', JSON.stringify(ua[k]), '<->', JSON.stringify(ub[k]))
  // amostra de alinhamento no fim da lista
  if (ua.length && ub.length) console.log('   last', ua.at(-1)?.name, '<->', ub.at(-1)?.name, '| first', ua[0]?.name, '<->', ub[0]?.name)
  const extra = na.filter((e: any) => e.disc).length
  console.log('   disc en', extra, 'disc br', nb.filter((e: any) => e.disc).length, 'sample keys', Object.keys(a[0] ?? {}).join(','))
}
