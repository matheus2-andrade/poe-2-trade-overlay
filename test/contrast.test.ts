import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(join(__dirname, '../src/renderer/src/styles.css'), 'utf8')
const color = (name: string): string => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)![1]
const luminance = (hex: string): number =>
  [0.2126, 0.7152, 0.0722].reduce((sum, weight, i) => {
    const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255
    return sum + weight * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
  }, 0)
const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

describe('contraste das cores', () => {
  // Sobre o jogo o texto é pequeno e lido de relance: 7:1, acima dos 4,5:1 mínimos.
  it.each(['div', 'caos', 'ex', 'warn', 'text', 'dim'])('%s nas etiquetas sobre o jogo', (name) => {
    expect(contrast(color(name), color('overlay'))).toBeGreaterThanOrEqual(7)
  })
  it.each(['text', 'dim', 'brand-text', 'good', 'warn', 'bad'])('%s em todos os fundos da janela', (name) => {
    for (const bg of ['side', 'bg', 'raised', 'hover', 'sunken']) expect(contrast(color(name), color(bg))).toBeGreaterThanOrEqual(4.5)
  })
  it('selo de mapa perdido', () => {
    expect(contrast(color('bad'), color('bad-soft'))).toBeGreaterThanOrEqual(4.5)
  })
  it('texto branco nos botões', () => {
    for (const bg of ['brand', 'brand-hover']) expect(contrast('#ffffff', color(bg))).toBeGreaterThanOrEqual(4.5)
  })
})
