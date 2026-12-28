import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { SettingsStore } from '../src/main/settings'

it('a dica de crafting vem ligada, também para quem já tinha configurações, e fica desligada depois de reabrir', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'vaalet-')), 'settings.json')
  await writeFile(file, JSON.stringify({ priceKey: 'P' }))
  const store = new SettingsStore(file)
  expect(await store.load()).toMatchObject({ priceKey: 'P', showCraft: true })
  await store.set({ showCraft: false })
  expect(JSON.parse(await readFile(file, 'utf8')).showCraft).toBe(false)
  expect((await new SettingsStore(file).load()).showCraft).toBe(false)
})
