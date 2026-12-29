import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { SettingsStore } from '../src/main/settings'

const tempFile = async (): Promise<string> => join(await mkdtemp(join(tmpdir(), 'vaalet-')), 'settings.json')

it('a dica de crafting vem desligada numa instalação nova', async () => {
  expect((await new SettingsStore(await tempFile()).load()).showCraft).toBe(false)
})

it('a escolha de ligar a dica de crafting continua depois de reabrir', async () => {
  const file = await tempFile()
  await writeFile(file, JSON.stringify({ priceKey: 'P' }))
  const store = new SettingsStore(file)
  expect(await store.load()).toMatchObject({ priceKey: 'P', showCraft: false })
  await store.set({ showCraft: true })
  expect((await new SettingsStore(file).load()).showCraft).toBe(true)
})

it('apaga do arquivo o token do GitHub das versões antigas e mantém o resto', async () => {
  const file = await tempFile()
  await writeFile(file, JSON.stringify({ priceKey: 'P', updateToken: 'github_pat_teste' }))
  await new SettingsStore(file).load()
  const saved = await readFile(file, 'utf8')
  expect(saved).not.toContain('oken')
  expect(JSON.parse(saved).priceKey).toBe('P')
})

it('abrir na inicialização vem ligado, também para quem já tinha o app, e fica desligado se a pessoa desligar', async () => {
  const file = await tempFile()
  await writeFile(file, JSON.stringify({ priceKey: 'P' }))
  const store = new SettingsStore(file)
  expect((await store.load()).openAtLogin).toBe(true)
  await store.set({ openAtLogin: false })
  expect((await new SettingsStore(file).load()).openAtLogin).toBe(false)
})

it('a tecla de esconder os preços vem vazia, fica salva e dá para tirar', async () => {
  const file = await tempFile()
  const store = new SettingsStore(file)
  expect((await store.load()).hideKey).toBe('')
  await store.set({ hideKey: 'Q' })
  expect((await new SettingsStore(file).load()).hideKey).toBe('Q')
  expect((await store.set({ hideKey: '' })).hideKey).toBe('')
})
