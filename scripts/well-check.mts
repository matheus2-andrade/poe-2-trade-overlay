/**
 * Passa as opções do Poço das Almas pelo app, com os dados e os preços reais do trade.
 * Uso: npx tsx scripts/well-check.mts [número da amostra]
 */
import { join } from 'node:path'
import { TradeClient } from '../src/main/trade/client'
import { priceWell } from '../src/main/well'
import { parseItemText } from '../src/shared/itemText'
import { optionTemplates, readOption, withOption } from '../src/shared/well'

const league = process.env.LEAGUE ?? 'Conquerors of Wraeclast'
const trade = new TradeClient(join(process.cwd(), '.cache'), ((u: string, i?: RequestInit) => fetch(u, i)) as never, () => 'vaalet-cli/0.4 (uso pessoal)')
await Promise.all([trade.ensureData('pt'), trade.ensureData('en')])
const toEx = (amount: number, cur: string): number | null => {
  const v = ({ exalted: 1, divine: 300, chaos: 12, alch: 0.3, regal: 0.4, vaal: 1 } as Record<string, number>)[cur]
  return v ? amount * v : null
}

const head = (itemClass: string, base: string, props: string): string => `Classe do Item: ${itemClass}\nRaridade: Raro\nTeste\n${base}\n--------\n${props}\n--------\nNível do Item: 80\n--------\n`
const samples: { name: string; text: string; options: string[][] }[] = [
  {
    name: 'Peitoral do print',
    text: `${head('Peitorais', 'Glorious Plate', 'Armadura: 467')}+149 de vida máxima\nRequisitos de atributo reduzidos em 30%\n+182 à resistência-limite a atordoamento\nDuração dos envenenamentos em você reduzida em 57%\nPrefixo Profanado`,
    options: [['ARMADURA AUMENTADA EM 65%'], ['64 A 142 DE DANO DE ESPINHOS FÍSICO'], ['+204 DE ARMADURA']]
  },
  {
    name: 'Anel com vida e resistências',
    text: `${head('Anéis', 'Anel Prismático', 'Requer: Nível 60')}+110 de vida máxima\n+35% à resistência a dano de fogo\n+38% à resistência a dano elétrico\nSufixo Profanado`,
    options: [['+37% À RESISTÊNCIA A DANO DE FRIO'], ['+25 À DESTREZA'], ['+20% À RESISTÊNCIA A DANO DE CAOS']]
  },
  {
    name: 'Botas com velocidade',
    text: `${head('Botas', 'Botas', 'Escudo de Energia: 150')}Velocidade de movimento aumentada em 30%\n+90 de vida máxima\n+40% à resistência a dano de fogo\nSufixo Profanado`,
    options: [['+38% À RESISTÊNCIA A DANO DE FRIO'], ['+30 À INTELIGÊNCIA'], ['+24% À RESISTÊNCIA A DANO DE CAOS']]
  },
  {
    name: 'Luvas fortes, com o jogo em inglês',
    text: 'Item Class: Gloves\nRarity: Rare\nTest\nGrand Manchettes\n--------\nArmour: 200\n--------\nItem Level: 81\n--------\nAdds 20 to 35 Physical Damage to Attacks\nAdds 25 to 40 Fire damage to Attacks\n+120 to maximum Life\n14% increased Attack Speed\n+35% to Cold Resistance\nDesecrated Suffix',
    options: [['+40% TO FIRE RESISTANCE'], ['+30 TO DEXTERITY'], ['25% INCREASED CRITICAL DAMAGE BONUS']]
  },
  {
    name: 'Amuleto forte',
    text: `${head('Amuletos', 'Amuleto Solar', 'Requer: Nível 70')}+115 de vida máxima\n+40% à resistência a dano de fogo\n+38% à resistência a dano elétrico\n+48 ao Espírito\nPrefixo Profanado`,
    options: [['ESCUDO DE ENERGIA MÁXIMO AUMENTADO EM 42%'], ['+150 DE MANA MÁXIMO'], ['+30 À DESTREZA']]
  },
  {
    name: 'Espada do Matheus (só 3 anúncios com a postura preparada)',
    text: `${head('Espadas de Uma Mão', 'Sabre', 'Dano Físico: 55-95\nAtaques por Segundo: 1.99')}Adiciona de 13 a 25 de dano físico\n+21% ao bônus de dano crítico\nVelocidade de ataque aumentada em 28%\n+3 ao nível de todas as habilidades corpo a corpo\nSufixo Profanado`,
    options: [['ADICIONA DE 3 A 70 DE DANO ELÉTRICO'], ['HABILIDADES USADAS COM POSTURA PREPARADA TÊM A ÁREA', 'DE EFEITO AUMENTADA EM 8%'], ['ACERTOS COM ESTA ARMA IGNORAM 25% DA RESISTÊNCIA A', 'DANO ELÉTRICO']]
  }
]
// Um item por vez, a pedido: o limite de buscas do trade é por minuto.
for (const s of process.argv[2] ? [samples[Number(process.argv[2])]] : samples) {
  const item = parseItemText(s.text)!
  console.log(`\n== ${s.name}`)
  const own = trade.statMatchers(item.lang)
  const templates = optionTemplates(own)
  const options = s.options.map((o) => {
    const mods = readOption(o, templates, item, own)
    if (!mods) console.log('NÃO LIDA', o)
    return mods && withOption(item, mods, own, trade.statMatchers('en'))
  }).filter((o) => o !== null)
  for (const o of options) console.log(o.label, '| ganha', o.gained.join(), '|', o.features.map((f) => `${f.label}=${f.value}${f.minor ? ' (fraco)' : ''}`).join('; '))
  const t0 = Date.now()
  let searches = 0
  const spy = { priceStep: async (...a: Parameters<TradeClient['priceStep']>) => {
    const r = await trade.priceStep(...a)
    if (r.kind === 'listings') console.log(`  ${++searches}. ${a[1].basis}: ${r.total} anúncios, sugerido ${r.suggested}, meio ${r.median}`)
    else console.log('  ', JSON.stringify(r))
    return r
  } }
  const r = await priceWell(item, options, { trade: spy, league, toExalted: toEx, alive: () => true })
  console.log(`${Math.round((Date.now() - t0) / 1000)} s`, JSON.stringify(r))
}
