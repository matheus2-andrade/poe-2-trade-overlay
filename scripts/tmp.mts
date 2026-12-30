import { parseItemText } from '../src/shared/itemText'
const m = process.argv[2], UA = 'vaalet-cli/0.4 (uso pessoal)', H = { 'User-Agent': UA, 'Content-Type': 'application/json' }, L = 'Conquerors of Wraeclast', api = 'https://br.pathofexile.com/api/trade2'
const R: Record<string, number> = { exalted: 1, divine: 303, chaos: 12, annul: 60, alch: 0.3, regal: 0.4, vaal: 1 }
const T = `Classe do Item: Anéis
Raridade: Único
Aposta de Ventor
Anel de Ouro
--------
Requer: Nível 64
--------
Nível do Item: 79
--------
{ Modificador Implícito — Queda }
Raridade de itens encontrados aumentada em 13(6-15)%
--------
{ Modificador Único — Vida }
+70(0-80) de vida máxima
{ Modificador Único }
+11(0-20) de espírito
{ Modificador Único — Queda }
Raridade de itens encontrados reduzida em 11(25--25)%
{ Modificador Único — Elemental, Fogo, Resistência }
-22(-40-+40)% à resistência a dano de fogo
{ Modificador Único — Elemental, Frio, Resistência }
+10(-40-+40)% à resistência a dano de frio
{ Modificador Único — Elemental, Eletricidade, Resistência }
-1(-40-+40)% à resistência a dano elétrico
--------
Em grande estilo,
Uma anomalia fazendo o impossível`
if (m !== 'site') {
  const { TradeClient } = await import((m === 'antes' ? '../old/' : '../') + 'src/main/trade/client')
  const f = async (u: string, i: any) => { const r = await fetch(u, i); if (u.includes('/search/')) console.log('  busca', ((await r.clone().json().catch(() => ({}))) as any).total, JSON.stringify(JSON.parse(i.body).query.stats)); return r }
  const c = new TradeClient('.cache', f as never, () => UA)
  const r: any = await c.search(parseItemText(T)!, L, (a: number, x: string) => (R[x] ? a * R[x] : null))
  console.log(m, 'sugerido', r.suggested, 'min', r.min, 'mediana', r.median, 'total', r.total, r.compared?.basis, 'não lidos', r.compared?.unread, c.lastPrices)
} else {
  const q = async (label: string, filters: any[]) => {
    await new Promise((r) => setTimeout(r, 6000))
    const s: any = await (await fetch(`${api}/search/poe2/${encodeURIComponent(L)}`, { method: 'POST', headers: H, body: JSON.stringify({ query: { status: { option: 'securable' }, name: 'Aposta de Ventor', type: 'Anel de Ouro', stats: [{ type: 'and', filters }], filters: { misc_filters: { filters: { corrupted: { option: 'false' } } } } }, sort: { price: 'asc' } }) })).json()
    if (!s.result?.length) return console.log(label, s.total, s.error?.message ?? '')
    const g: any = await (await fetch(`${api}/fetch/${s.result.slice(0, 10).join(',')}?query=${s.id}`, { headers: H })).json()
    console.log(label, s.total, g.result.filter(Boolean).map((x: any) => x.listing.price?.amount + ' ' + x.listing.price?.currency).join(', '))
  }
  const e = (n: string, min: number) => ({ id: 'explicit.stat_' + n, value: { min } })
  const base = [e('3299347043', 70), e('3981240776', 11), e('3917489142', -11)]
  await q('qualquer um', [])
  await q('sem as resistências', base)
  await q('com as resistências', [...base, e('3372524247', -22), e('4220027924', 10), e('1671376347', -1)])
  await q('vida 78+', [e('3299347043', 78)])
  await q('raridade 20+', [e('3917489142', 20)])
  await q('bom em tudo', [e('3299347043', 60), e('3917489142', 15), e('3372524247', 20), e('4220027924', 20), e('1671376347', 20)])
}
