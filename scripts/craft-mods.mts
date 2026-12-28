/**
 * Refaz src/shared/craftMods.json: os mods que cada tipo de item pode receber, com nível e peso, das páginas do poe2db.
 * Nos tipos em que o poe2db ainda não tem peso nenhum, o peso vem do Craft of Exile (nos outros, os dois sites batem quase sempre).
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

type Row = [family: string, side: 'p' | 's', level: number, weight: number, text: string]

const get = async (url: string): Promise<string> => {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`)
  return res.text()
}

interface Coe {
  classes: { entries: { id: number; label: number }[] }
  mods: { entries: { id: number; group: number; minlvl: number; stats: { range: unknown }[] }[] }
  modgroups: { entries: { id: number; families: number[]; type: number }[] }
  families: { entries: { id: number; key: string }[] }
  classmods: Record<string, Record<string, number>>
}

const numbers = (text: string): number[] => (text.match(/\d+(\.\d+)?/g) ?? []).map(Number)

/** Preenche os pesos de um tipo com os do Craft of Exile: mesmo lado, nível e família e, se sobrar mais de um, os números do texto. */
async function craftOfExile(): Promise<(page: string, rows: Row[]) => Row[]> {
  const site = 'https://beta.craftofexile.com/'
  const html = await get(`${site}?game=poe2`)
  // Os arquivos são "nome=valor": o JSON começa depois do sinal.
  const load = async (file: RegExp): Promise<any> => {
    const path = html.match(file)?.[0]
    if (!path) throw new Error(`Craft of Exile: não achei ${file}`)
    const text = await get(site + path)
    return JSON.parse(text.slice(text.indexOf('=') + 1).trim().replace(/;$/, ''))
  }
  const data: Coe = await load(/json\/poe2\/[\d.]+\/data\.json\?v=\d+/)
  const words: string[] = await load(/json\/poe2\/[\d.]+\/localization\/english\.json\?v=\d+/)
  const byId = <T extends { id: number }>(list: T[]): Map<number, T> => new Map(list.map((e) => [e.id, e]))
  const [all, groups, families] = [byId(data.mods.entries), byId(data.modgroups.entries), byId(data.families.entries)]
  return (page, rows) => {
    const name = page === 'Body_Armours_str_dex_int' ? 'Body Armours (STR/DEX/INT)' : page.replaceAll('_', ' ')
    const cls = data.classes.entries.find((c) => words[c.label] === name)
    if (!cls) throw new Error(`Craft of Exile: não achei ${name}`)
    const known = Object.entries(data.classmods[cls.id]).flatMap(([id, weight]) => {
      const mod = all.get(Number(id))
      const group = mod && groups.get(mod.group)
      if (!mod || !group || group.type > 2) return []
      return [{ weight, side: group.type === 1 ? 'p' : 's', level: mod.minlvl, families: group.families.map((f) => families.get(f)?.key), numbers: numbers(JSON.stringify(mod.stats.map((s) => s.range))) }]
    })
    return rows.map(([family, side, level, , text]) => {
      const own = numbers(text)
      const fits = known
        .filter((k) => k.side === side && k.level === level && k.families.some((f) => f && family.split('|').includes(f)))
        .map((k) => ({ weight: k.weight, score: own.filter((n) => k.numbers.includes(n)).length }))
        .sort((a, b) => b.score - a.score)
      const weights = new Set(fits.filter((f) => f.score === fits[0].score).map((f) => f.weight))
      if (weights.size !== 1) console.warn(`${page}: sem peso certo para "${text}"`)
      const weight = weights.size === 1 ? [...weights][0] : 0
      return [family, side, level, weight > 1 ? weight : 0, text]
    })
  }
}

const fill = await craftOfExile()
const mods: string[] = []
const at = new Map<string, number>()
const classes: Record<string, number[]> = {}
for (const page of pages) {
  let rows = normalMods(await get(`https://poe2db.tw/us/${page}`)).map((m): Row => {
    // Peso 1 é só um marcador para "ninguém mediu": vira 0.
    const weight = Number(m.DropChance) > 1 ? Number(m.DropChance) : 0
    return [m.ModFamilyList.join('|'), m.ModGenerationTypeID === '1' ? 'p' : 's', Number(m.Level), weight, plain(m.str)]
  })
  const filled = !rows.some((r) => r[3])
  if (filled) rows = fill(page, rows)
  classes[page] = rows.map((r) => {
    const row = JSON.stringify(r)
    if (!at.has(row)) at.set(row, mods.push(row) - 1)
    return at.get(row)!
  })
  console.log(page, rows.length, filled ? 'pesos do Craft of Exile' : '')
}
const date = new Date().toISOString().slice(0, 10)
await writeFile('src/shared/craftMods.json', `{"date":"${date}","mods":[\n${mods.join(',\n')}\n],"classes":${JSON.stringify(classes)}}\n`)
