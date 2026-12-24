import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

/** Nome do app até a v0.16.0, que também era o nome da pasta de dados. */
const OLD_NAME = 'PoE2 Trade Overlay'
const ITEMS = ['settings.json', 'maps.json', 'prices']

/**
 * Copia configurações, histórico de mapas e cache de preços da pasta do nome antigo.
 * Só copia o que ainda não existe na pasta nova, e deixa a antiga como está.
 */
export function copyOldData(appData: string, userData: string): void {
  const oldDir = join(appData, OLD_NAME)
  for (const item of ITEMS) {
    const from = join(oldDir, item)
    const to = join(userData, item)
    if (!existsSync(from) || existsSync(to)) continue
    try {
      mkdirSync(userData, { recursive: true })
      cpSync(from, to, { recursive: true })
    } catch (err) {
      console.error(`Falha ao copiar ${item} da pasta antiga`, err)
    }
  }
}
