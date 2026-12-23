/** Teste ponta a ponta do cliente do trade (roda no CI, que alcança a GGG). */
import { join } from 'node:path'
import { parseItemText } from '../src/shared/itemText'
import { TradeClient } from '../src/main/trade/client'

const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const client = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'poe2-trade-overlay-cli/0.3 (uso pessoal)')
const seen = new Set<string>()
const toEx = (amount: number, cur: string): number | null => {
  seen.add(cur)
  const v = ({ exalted: 1, divine: 300, chaos: 14, alch: 0.3, regal: 0.4, vaal: 1 } as Record<string, number>)[cur]
  return v ? amount * v : null
}

await client.ensureData('pt')
console.log('tradução:', client.translate('Catafrato de Podridão Titânica'), '|', client.translate('Orbe Divino'), '|', client.translate('Couraça Maraketh'))
const samples = [
  `Classe do Item: Anéis
Raridade: Raro
Nó Agonia
Anel Prismático
--------
Requer: Nível 43
--------
Nível do Item: 57
--------
{ Modificador Implícito — Elemental, Fogo, Frio, Eletricidade, Resistência }
+8(7-10)% a todas as resistências elementais
--------
{ Modificador de Prefixo "Corpulento"(Nível: 4) — Vida }
+71(60-79) de vida máxima
{ Modificador de Prefixo "Cerúleo"(Nível: 8) — Mana }
+63(55-64) de mana máximo
{ Modificador de Prefixo "Vaporoso"(Nível: 3) — Evasão }
+167(142-174) de evasão
{ Modificador de Sufixo "do Temporal"(Nível: 5) — Elemental, Eletricidade, Resistência }
+21(21-25)% à resistência a dano elétrico
{ Modificador de Sufixo "da Arqueologia"(Nível: 1) — Queda }
Raridade de itens encontrados aumentada em 16(15-18)%`,
  `Classe do Item: Botas
Raridade: Mágico
Sabatões de Veterano Viris da Peliça
--------
Requer: Nível 65, 47 For, 47 Des
--------
Nível do Item: 70
--------
{ Modificador de Prefixo "Viril"(Nível: 8) — Vida }
+131(120-149) de vida máxima
{ Modificador de Sufixo "da Peliça"(Nível: 4) }
+40(36-40)% da armadura também se aplica ao dano elemental`,
  `Classe do Item: Cetros
Raridade: Raro
Golpe Mente
Cetro Apertado
--------
Espírito: 176 (augmented)
--------
Nível do Item: 72
--------
{ Modificador de Prefixo "do Ministro"(Nível: 4) }
Espírito aumentado em 24(23-26)%
+33(29-33) de mana máximo
{ Modificador de Prefixo "do Duque"(Nível: 3) }
Espírito aumentado em 52(51-55)%
{ Modificador de Prefixo "Recozido"(Nível: 4) — Dano, Físico, Ataque }
Aliados em sua presença causam de 7(6-10) a 15(12-17) de dano de ataque físico adicionado
{ Modificador de Sufixo "do Apto"(Nível: 4) }
Requisitos de atributo reduzidos em 20%
--------
Nota: ~b/o 1 divine`,
  `Classe do Item: Cajados
Raridade: Raro
Chamado Matança
Cajado Sonoro
--------
Nível do Item: 72
--------
{ Modificador de Prefixo "Azul"(Nível: 1) — Mana }
+318(299-328) de mana máximo
{ Modificador de Prefixo "Atormentador"(Nível: 3) — Físico, Conjurador, Gema }
+3 ao nível de todas as habilidades de magias físicas
{ Modificador de Sufixo "da Felicidade"(Nível: 3) — Mana }
Velocidade de regeneração de mana aumentada em 73(60-74)%
{ Modificador de Sufixo "do Prestidigitação"(Nível: 2) — Conjurador, Velocidade }
Velocidade de conjuração aumentada em 38(38-42)%
{ Modificador de Sufixo "da Eletrocussão"(Nível: 3) — Elemental, Eletricidade, Afecção }
Chance de eletrificar aumentada em 77(71-80)%
--------
Nota: ~b/o 1 chaos`,
  `Classe do Item: Espadas de Uma Mão
Raridade: Mágico
Espada Mortuária do Caçador do Esplendor
--------
Dano Físico: 40-67
--------
Nível do Item: 73
--------
{ Modificador Implícito }
Penalidade de Aparo dura +1 segundo adicional
--------
{ Modificador de Prefixo "do Caçador"(Nível: 3) — Ataque }
+295(237-346) de precisão
{ Modificador de Sufixo "do Esplendor"(Nível: 1) — Ataque }
+45(41-60) de precisão
Campo de visão aumentado em 15%`,
  `Classe do Item: Cintos
Raridade: Normal
Cinto de Utilidade
--------
Requer: Nível 55
--------
Nível do Item: 72
--------
{ Modificador Implícito }
20% da recuperação do frasco é aplicada instantaneamente
{ Modificador Implícito — Patuá }
Tem 2(1-2) espaços de patuá`,
  `Classe do Item: Cintos
Raridade: Normal
Cinto Pesado
--------
Requer: Nível 50
--------
Nível do Item: 73
--------
{ Modificador Implícito }
Resistência-limite a atordoamento aumentada em 23(20-30)%
{ Modificador Implícito — Patuá }
Tem 2(1-2) espaços de patuá`,
  `Item Class: Skill Gems
Rarity: Gem
Animus Exchange
--------
Level: 20 (Max)`
]
for (const text of samples) {
  const item = parseItemText(text)!
  const r = await client.search(item, league, toEx)
  console.log(item.lang, item.rarity, item.name, '=>', JSON.stringify(r))
  console.log('   anúncios (última busca):', client.lastPrices.join(' | '), '·', client.lastSearchUrl)
  await new Promise((res) => setTimeout(res, 6000))
}
console.log('moedas vistas nos anúncios:', [...seen].join(', '))
