/**
 * Refaz src/shared/essences.json: o mod que cada essência garante em cada tipo de item, das páginas do poe2db.
 * Rode de novo a cada patch grande. Uso: npx tsx scripts/essences.mts
 */
import { writeFile } from 'node:fs/promises'
import type { EssenceRow } from '../src/shared/craft'

const get = async (page: string): Promise<string> => {
  const res = await fetch(`https://poe2db.tw/us/${page}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`${page}: HTTP ${res.status}`)
  return res.text()
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&#39;': "'", '&quot;': '"', '&nbsp;': ' ' }
const plain = (html: string): string =>
  html
    .replace(/<br[^>]*>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&[^;]+;/g, (e) => ENTITIES[e] ?? e)
    .replace(/[—–]/g, '-')
    .trim()

const pages = [...new Set([...(await get('Essence')).matchAll(/href="(?:\/us\/)?((?:(?:Lesser|Greater|Perfect)_)?Essence_of_[A-Za-z_]+|Bloodbound_Essence)"/g)].map((m) => m[1]))]
if (pages.length < 60) throw new Error(`só achei ${pages.length} essências`)

const classes: Record<string, EssenceRow[]> = {}
for (const page of pages) {
  const html = await get(page)
  const name = page.replaceAll('_', ' ')
  // Umas transformam o mágico em raro; as outras trocam um mod do raro.
  const swap = /Removes a random modifier/.test(html)
  if (!swap && !/Upgrades a Magic item to a Rare item/.test(html)) throw new Error(`${name}: não sei o que ela faz`)
  const at = html.indexOf('Required Level')
  if (at < 0) throw new Error(`${name}: a página não tem a tabela de mods`)
  const table = html.slice(at, html.indexOf('</table>', at))
  for (const [, row] of table.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
    const cells = [...row.matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map((c) => plain(c[1]))
    if (cells.length !== 4) continue
    const [cls, text, side, level] = cells
    ;(classes[cls.replaceAll(' ', '_')] ??= []).push([name, swap, side === 'Prefix' ? 'p' : 's', Number(level), text])
  }
}
const date = new Date().toISOString().slice(0, 10)
const body = Object.entries(classes).map(([c, rows]) => `${JSON.stringify(c)}:[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]`)
await writeFile('src/shared/essences.json', `{"date":"${date}","classes":{\n${body.join(',\n')}\n}}\n`)
console.log(pages.length, 'essências;', Object.entries(classes).map(([c, r]) => `${c} ${r.length}`).join(', '))
