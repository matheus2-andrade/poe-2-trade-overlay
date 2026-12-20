const UA = 'poe2-trade-overlay-cli/0.3 (uso pessoal)'
for (const h of ['www', 'br']) {
  const st: any = await (await fetch(`https://${h}.pathofexile.com/api/trade2/data/stats`, { headers: { 'User-Agent': UA } })).json()
  for (const g of st.result) for (const e of g.entries) if (/precis|Accuracy|Campo de vis|Light Radius|Life$|vida máxima$/i.test(e.text)) console.log(h, g.id, e.id, JSON.stringify(e.text))
}
