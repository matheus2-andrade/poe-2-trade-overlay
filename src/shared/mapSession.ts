/* Lucro por mapa: compara o inventário lido no começo do mapa com as leituras seguintes.
 * Só usa prints que o jogador pediu com o atalho; nada é lido sozinho. */
import type { GridReport } from './gridValue'

export interface InventoryRead {
  at: string
  /** Quantidade de cada item reconhecido. */
  counts: Record<string, number>
  /** Teve item reconhecido sem a quantidade: a comparação fica incompleta. */
  partial: boolean
}

export interface MapRecord {
  number: number
  startedAt: string
  /** Última leitura que valeu para o lucro; vazio enquanto não houver nenhuma depois do começo. */
  endedAt?: string
  profitExalted?: number
  profitDivine?: number
  partial?: boolean
}

export interface MapLog {
  start: InventoryRead | null
  /** O primeiro é o mapa atual. */
  maps: MapRecord[]
}

export const EMPTY_LOG: MapLog = { start: null, maps: [] }
const KEEP = 200

export function readInventory(report: GridReport, at: string): InventoryRead {
  const counts: Record<string, number> = {}
  for (const i of report.items) if (i.count) counts[i.name] = (counts[i.name] ?? 0) + i.count
  return { at, counts, partial: report.items.some((i) => i.problem) }
}

/** Valor do que entrou menos o que saiu, tudo pelo preço de agora. */
export function profit(start: InventoryRead, end: InventoryRead, price: (name: string) => number | undefined): number {
  let sum = 0
  for (const name of new Set([...Object.keys(start.counts), ...Object.keys(end.counts)])) {
    sum += ((end.counts[name] ?? 0) - (start.counts[name] ?? 0)) * (price(name) ?? 0)
  }
  return sum
}

export function startMap(log: MapLog, read: InventoryRead): MapLog {
  const map: MapRecord = { number: (log.maps[0]?.number ?? 0) + 1, startedAt: read.at }
  return { start: read, maps: [map, ...log.maps].slice(0, KEEP) }
}

/**
 * Leitura no meio ou no fim do mapa. O registro guarda a de maior lucro: depois de esvaziar o
 * inventário no baú, uma leitura nova daria um prejuízo que não existiu.
 */
export function readDuringMap(
  log: MapLog,
  read: InventoryRead,
  price: (name: string) => number | undefined,
  divineInExalted: number
): { log: MapLog; exalted: number; partial: boolean } | null {
  const [map, ...older] = log.maps
  if (!log.start || !map) return null
  const exalted = profit(log.start, read, price)
  const partial = log.start.partial || read.partial
  if (map.profitExalted !== undefined && exalted <= map.profitExalted) return { log, exalted, partial }
  const next: MapRecord = { ...map, endedAt: read.at, profitExalted: exalted, profitDivine: exalted / divineInExalted, partial }
  return { log: { ...log, maps: [next, ...older] }, exalted, partial }
}

export interface MapSummary {
  maps: number
  exalted: number
  /** Minutos somados dos mapas com lucro medido. */
  minutes: number
}

export function summarize(maps: MapRecord[]): MapSummary {
  const done = maps.filter((m) => m.endedAt && m.profitExalted !== undefined)
  const minutes = done.reduce((t, m) => t + (Date.parse(m.endedAt!) - Date.parse(m.startedAt)) / 60_000, 0)
  return { maps: done.length, exalted: done.reduce((t, m) => t + m.profitExalted!, 0), minutes }
}
