/* Lucro por mapa: compara o inventário lido no começo do mapa com as leituras seguintes.
 * Só usa prints que o jogador pediu com o atalho; nada é lido sozinho. */
import type { GridReport } from './gridValue'
import type { MapBatch, MapExtra } from './mapBatch'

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
  /** Quando foi encerrado ou, sem isso, a última leitura que valeu para o lucro. */
  endedAt?: string
  profitExalted?: number
  profitDivine?: number
  partial?: boolean
  /** Id do lote em que o mapa entrou. */
  batch?: number
  /** Nome dado pelo jogador, no lugar de "Mapa 12". */
  name?: string
  /** O jogador morreu e perdeu o mapa: o custo conta mesmo sem lucro medido. */
  lost?: boolean
  /** Ids dos custos do lote que este mapa não gastou. */
  skip?: number[]
  extra?: MapExtra
}

export interface MapLog {
  /** Leitura do começo do mapa em andamento; vazio depois que ele é encerrado. */
  start: InventoryRead | null
  /** Do mais novo para o mais antigo. */
  maps: MapRecord[]
  /** Do mais novo para o mais antigo. */
  batches: MapBatch[]
  /** Lote que recebe os próximos mapas. */
  activeBatch: number | null
}

export const EMPTY_LOG: MapLog = { start: null, maps: [], batches: [], activeBatch: null }
/** Quantos mapas sem lote ficam no histórico; os de um lote ficam até ele ser apagado. */
const KEEP = 200
/** Mapa esquecido aberto por mais que isto não vale mais: o próximo aperto começa outro. */
const FORGOTTEN_MS = 3 * 60 * 60_000

/** O mapa em andamento, ou null se não há nenhum. */
export function openMap(log: MapLog, at: string): MapRecord | null {
  if (!log.start || !log.maps[0]) return null
  return Date.parse(at) - Date.parse(log.start.at) < FORGOTTEN_MS ? log.maps[0] : null
}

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
  const map: MapRecord = { number: (log.maps[0]?.number ?? 0) + 1, startedAt: read.at, batch: log.activeBatch ?? undefined }
  let loose = 0
  return { ...log, start: read, maps: [map, ...log.maps].filter((m) => m.batch !== undefined || ++loose <= KEEP) }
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
  const map = openMap(log, read.at)
  if (!log.start || !map) return null
  const exalted = profit(log.start, read, price)
  const partial = log.start.partial || read.partial
  if (map.profitExalted !== undefined && exalted <= map.profitExalted) return { log, exalted, partial }
  const next: MapRecord = { ...map, endedAt: read.at, profitExalted: exalted, profitDivine: exalted / divineInExalted, partial }
  return { log: { ...log, maps: [next, ...log.maps.slice(1)] }, exalted, partial }
}

/** Última leitura: encerra o mapa em andamento, que fica com o maior lucro lido nele. */
export function endMap(
  log: MapLog,
  read: InventoryRead,
  price: (name: string) => number | undefined,
  divineInExalted: number
): { log: MapLog; map: MapRecord } | null {
  const last = readDuringMap(log, read, price, divineInExalted)
  if (!last) return null
  const [current, ...older] = last.log.maps
  const map = { ...current, endedAt: read.at }
  return { log: { ...last.log, start: null, maps: [map, ...older] }, map }
}
