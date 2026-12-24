import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyOldData } from '../src/main/oldData'

let appData: string
let oldDir: string
let newDir: string

beforeEach(() => {
  appData = mkdtempSync(join(tmpdir(), 'vaalet-'))
  oldDir = join(appData, 'PoE2 Trade Overlay')
  newDir = join(appData, 'Vaalet')
})
afterEach(() => rmSync(appData, { recursive: true, force: true }))

function fillOld(): void {
  mkdirSync(join(oldDir, 'prices', 'http-cache'), { recursive: true })
  writeFileSync(join(oldDir, 'settings.json'), 'antigo')
  writeFileSync(join(oldDir, 'maps.json'), 'mapas')
  writeFileSync(join(oldDir, 'prices', 'http-cache', 'a.json'), 'cache')
}

describe('copyOldData', () => {
  it('traz configurações, mapas e preços, e mantém a pasta antiga', () => {
    fillOld()
    copyOldData(appData, newDir)
    expect(readFileSync(join(newDir, 'settings.json'), 'utf8')).toBe('antigo')
    expect(readFileSync(join(newDir, 'maps.json'), 'utf8')).toBe('mapas')
    expect(readFileSync(join(newDir, 'prices', 'http-cache', 'a.json'), 'utf8')).toBe('cache')
    expect(existsSync(join(oldDir, 'settings.json'))).toBe(true)
  })

  it('não troca o que já existe na pasta nova', () => {
    fillOld()
    mkdirSync(newDir)
    writeFileSync(join(newDir, 'settings.json'), 'novo')
    copyOldData(appData, newDir)
    expect(readFileSync(join(newDir, 'settings.json'), 'utf8')).toBe('novo')
    expect(readFileSync(join(newDir, 'maps.json'), 'utf8')).toBe('mapas')
  })

  it('não faz nada numa instalação nova', () => {
    copyOldData(appData, newDir)
    expect(existsSync(newDir)).toBe(false)
  })
})
