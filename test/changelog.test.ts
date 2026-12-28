import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { isSnoozed, notesBetween, parseChangelog, sanitizeSnooze, SNOOZE_MS } from '../src/shared/changelog'

const md = readFileSync('CHANGELOG.md', 'utf8')

it('a versão do package.json tem novidades escritas, e é a primeira da lista', () => {
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'))
  expect(parseChangelog(md)[0].version).toBe(version)
})

it('todo item do CHANGELOG tem título e texto', () => {
  for (const n of parseChangelog(md)) for (const i of n.items) expect(i.title && i.text, `${n.version}: ${i.text}`).toBeTruthy()
})

it('junta as novidades de quem pulou versões, da mais nova para a mais antiga', () => {
  const text = ['0.9.0', '0.11.0', '0.10.0', '0.12.0'].map((v) => `## ${v}\n\n- **T ${v}.** Texto\n`).join('\n')
  expect(notesBetween(text, '0.9.0', '0.11.0').map((n) => n.version)).toEqual(['0.11.0', '0.10.0'])
})

it('release sem CHANGELOG (HTML do GitHub ou nada) não mostra novidades', () => {
  expect(notesBetween('<p>Instalador gerado a partir de b675cb5.</p>', '0.1.0', '0.2.0')).toEqual([])
  expect(notesBetween(null, '0.1.0', '0.2.0')).toEqual([])
})

it('adiar cala só a versão adiada e só até o prazo', () => {
  const now = 1_000_000
  const s = { version: '0.29.0', until: now + SNOOZE_MS }
  expect(isSnoozed(s, '0.29.0', now + SNOOZE_MS - 1)).toBe(true)
  expect(isSnoozed(s, '0.29.0', now + SNOOZE_MS)).toBe(false)
  expect(isSnoozed(s, '0.30.0', now)).toBe(false)
  expect(sanitizeSnooze(s, now)).toEqual(s)
  expect(sanitizeSnooze({ ...s, until: now + 10 * SNOOZE_MS }, now)).toBeUndefined()
  expect(sanitizeSnooze('x', now)).toBeUndefined()
})
