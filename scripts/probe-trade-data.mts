// Diagnóstico: compara os dados de itens do trade em inglês e em português.
const UA = 'poe2-trade-overlay-probe/0.1 (uso pessoal)'
async function get(url: string): Promise<any> {
  const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } })
  console.log(url, r.status, r.headers.get('x-rate-limit-ip'), r.headers.get('x-rate-limit-policy'))
  return r.ok ? r.json() : null
}
for (const kind of ['items', 'static']) {
  const en = await get(`https://www.pathofexile.com/api/trade2/data/${kind}`)
  const br = await get(`https://br.pathofexile.com/api/trade2/data/${kind}`)
  if (!en || !br) continue
  console.log(kind, 'groups en', en.result.length, 'br', br.result.length)
  for (let g = 0; g < Math.min(en.result.length, 40); g++) {
    const a = en.result[g], b = br.result[g]
    console.log(` [${g}] ${a.id}/${a.label} -> ${b.id}/${b.label} entries ${a.entries.length}/${b.entries.length}`)
    console.log('   en', JSON.stringify(a.entries.slice(0, 2)))
    console.log('   br', JSON.stringify(b.entries.slice(0, 2)))
  }
  const flat = (x: any) => x.result.flatMap((g: any) => g.entries)
  const hit = flat(br).find((e: any) => JSON.stringify(e).includes('Catafrato'))
  console.log('catafrato:', JSON.stringify(hit))
  const hit2 = flat(br).find((e: any) => JSON.stringify(e).includes('Divin'))
  console.log('divin:', JSON.stringify(hit2))
}
