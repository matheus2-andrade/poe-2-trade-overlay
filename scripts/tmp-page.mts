import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const b = await chromium.launch()
const p = await b.newPage({ locale: 'pt-BR' })
for (const u of [...readFileSync('out.txt', 'utf8').matchAll(/LINK (\S+)/g)].map((m) => m[1]).slice(0, 2)) {
  const r = await p.goto(u, { waitUntil: 'domcontentloaded' }).catch((e: Error) => { console.log('PAGE', e.message); return null })
  await p.waitForTimeout(9000)
  const t = (await p.locator('body').innerText()).replace(/\s+/g, ' ')
  const rows = await p.locator('.resultset .row').evaluateAll((els) => els.map((e) => (e.querySelector('.price')?.textContent ?? '').replace(/\s+/g, ' ').trim()))
  console.log('PAGE', r?.status(), p.url(), '\n  linhas', JSON.stringify(rows), '\n  texto', t.slice(0, rows.length ? 200 : 700))
}
await b.close()
