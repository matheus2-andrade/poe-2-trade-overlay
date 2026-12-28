/**
 * Refaz src/shared/craftMods.json: os mods que cada tipo de item pode receber, com nível e peso, das páginas do poe2db.
 * Os pesos são estimativas da comunidade: a GGG não publica os de verdade. Rode de novo a cada patch grande.
 * Uso: npx tsx scripts/craft-mods.mts
 */
import { writeFile } from 'node:fs/promises'
import { BY_ATTRIBUTE, POE2DB_PAGES } from '../src/shared/quick'

interface Raw { Level: string; ModGenerationTypeID: string; ModFamilyList: string[]; DropChance: string | number; str: string }

const ATTRIBUTES = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int']
const pages = [
  ...Object.entries(POE2DB_PAGES).flatMap(([category, page]) => (BY_ATTRIBUTE.has(category) ? ATTRIBUTES.map((a) => `${page}_${a}`) : [page])),
  'Body_Armours_str_dex_int',
  'Tower_Shields',
  'Crest_Shields',
  'Targes'
]

const ENTITIES: Record<string, string> = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&nbsp;': ' ' }
const plain = (html: string): string =>
  html
    .replace(/<br[^>]*>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&[^;]+;/g, (e) => ENTITIES[e] ?? e)
    .replace(/[—–]/g, '-')

/** O valor de `"normal":[…]` dentro da página: os mods que saem com orbs comuns. */
function normalMods(html: string): Raw[] {
  const start = html.indexOf('"normal":[') + '"normal":'.length
  if (start < 20) throw new Error('a página não tem a lista de mods')
  let depth = 0
  let quoted = false
  for (let i = start; i < html.length; i++) {
    const c = html[i]
    if (c === '\\') i++
    else if (c === '"') quoted = !quoted
    else if (!quoted && c === '[') depth++
    else if (!quoted && c === ']' && --depth === 0) return JSON.parse(html.slice(start, i + 1))
  }
  throw new Error('a lista de mods não termina')
}

const mods: string[] = []
const at = new Map<string, number>()
const classes: Record<string, number[]> = {}
for (const page of pages) {
  const res = await fetch(`https://poe2db.tw/us/${page}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`${page}: HTTP ${res.status}`)
  classes[page] = normalMods(await res.text()).map((m) => {
    // Peso 1 é só um marcador do poe2db para "ninguém mediu": vira 0.
    const weight = Number(m.DropChance) > 1 ? Number(m.DropChance) : 0
    const row = JSON.stringify([m.ModFamilyList.join('|'), m.ModGenerationTypeID === '1' ? 'p' : 's', Number(m.Level), weight, plain(m.str)])
    if (!at.has(row)) at.set(row, mods.push(row) - 1)
    return at.get(row)!
  })
  console.log(page, classes[page].length)
}
const date = new Date().toISOString().slice(0, 10)
await writeFile('src/shared/craftMods.json', `{"date":"${date}","mods":[\n${mods.join(',\n')}\n],"classes":${JSON.stringify(classes)}}\n`)
