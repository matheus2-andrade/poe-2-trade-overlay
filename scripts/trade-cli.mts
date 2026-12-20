/** Teste ponta a ponta do cliente do trade (roda no CI, que alcança a GGG). */
import { join } from 'node:path'
import { parseItemText } from '../src/shared/itemText'
import { TradeClient } from '../src/main/trade/client'

const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'poe2-trade-overlay-cli/0.3 (uso pessoal)')
const toEx = (amount: number, cur: string): number | null => ({ exalted: 1, divine: 300, chaos: 14, alch: 0.3, regal: 0.4 })[cur] ?? null

await client.ensureData('pt')
console.log('tradução:', client.translate('Catafrato de Podridão Titânica'), '|', client.translate('Orbe Divino'), '|', client.translate('Couraça Maraketh'))
const samples = [
  `Classe do Item: Peitorais
Raridade: Único
Catafrato de Podridão Titânica
Couraça Maraketh
--------
Armadura: 958`,
  `Item Class: Rings
Rarity: Rare
Dire Whorl
Sapphire Ring
--------
Item Level: 80
--------
+128 to maximum Life
17% increased Rarity of Items found
+30% to Cold Resistance`,
  `Classe do Item: Anéis
Raridade: Raro
Laço do Crepúsculo
Anel de Safira
--------
Nível do Item: 80
--------
+128 de vida máxima
+30% à resistência a dano de frio`
]
for (const text of samples) {
  const item = parseItemText(text)!
  const r = await client.search(item, league, toEx)
  console.log(item.lang, item.rarity, item.name, '=>', JSON.stringify(r))
  await new Promise((res) => setTimeout(res, 2500))
}
