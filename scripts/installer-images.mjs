// Desenha as imagens do instalador (build/installer/*.svg) nos .bmp de 24 bits que o NSIS aceita.
// Precisa do Playwright com o Chromium: node scripts/installer-images.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { PNG } from 'pngjs'

const { chromium } = createRequire(import.meta.url)('playwright')
const font = readFileSync('src/renderer/src/fonts/sofia-sans-latin.woff2').toString('base64')
const css = `@font-face{font-family:Sofia;src:url(data:font/woff2;base64,${font});font-weight:1 1000}body{margin:0}svg{display:block;font-family:Sofia}`

const browser = await chromium.launch()
for (const [name, out] of [['sidebar', 'installerSidebar'], ['header', 'installerHeader']]) {
  const svg = readFileSync(`build/installer/${name}.svg`, 'utf8')
  const page = await browser.newPage()
  await page.setContent(`<style>${css}</style>${svg}`)
  await page.evaluate(() => document.fonts.ready)
  writeFileSync(`build/${out}.bmp`, bmp(PNG.sync.read(await page.locator('svg').screenshot())))
}
await browser.close()

/** BMP de 24 bits sem compressão: linhas de baixo para cima, em BGR, com múltiplo de 4 bytes. */
function bmp({ width, height, data }) {
  const row = Math.ceil((width * 3) / 4) * 4
  const buf = Buffer.alloc(54 + row * height)
  buf.write('BM')
  buf.writeUInt32LE(buf.length, 2)
  buf.writeUInt32LE(54, 10)
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(width, 18)
  buf.writeInt32LE(height, 22)
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(row * height, 34)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4
      const to = 54 + (height - 1 - y) * row + x * 3
      buf[to] = data[from + 2]
      buf[to + 1] = data[from + 1]
      buf[to + 2] = data[from]
    }
  return buf
}
