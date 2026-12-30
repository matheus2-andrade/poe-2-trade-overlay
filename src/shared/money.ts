/* Em que moeda mostrar um valor: Divine; se não chega a 1 Divine, Caos; se não chega a 1 Caos, Exalted. */
import type { PriceSnapshot } from './types'

export type Unit = 'div' | 'caos' | 'ex'

/** Cotações da coleta atual, em Exalted. */
export interface Rates {
  divineInExalted: number
  /** Ausente quando o poe.ninja não trouxe o Chaos Orb. */
  chaosInExalted?: number
}

export function ratesOf(snap: PriceSnapshot | null | undefined): Rates {
  return {
    divineInExalted: snap?.divineInExalted ?? 0,
    chaosInExalted: snap?.items.find((i) => i.category === 'Currency' && i.id === 'chaos')?.exalted
  }
}

/** Os preços vêm arredondados: 0,9996 Divine é 1 Divine. */
const ALMOST = 0.9995

/**
 * A maior moeda em que o valor dá pelo menos `min`.
 * A cotação muda durante a liga: o Caos só entra enquanto valer mais que 1 Exalted e menos que 1 Divine.
 */
export function inUnit(exalted: number, { divineInExalted: div, chaosInExalted: chaos }: Rates, min = 1): { value: number; unit: Unit } {
  const reaches = (rate: number): boolean => Math.abs(exalted) >= rate * min * ALMOST
  if (div > 0 && reaches(div)) return { value: exalted / div, unit: 'div' }
  if (chaos && chaos > 1 && (div <= 0 || chaos < div) && reaches(chaos)) return { value: exalted / chaos, unit: 'caos' }
  return { value: exalted, unit: 'ex' }
}

const num = (v: number, max: number, min = 0): string =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max })

/** Preço da tabela: "1,2 div", "3,5 caos", "0,927 ex". */
export function formatPrice(exalted: number, rates: Rates): string {
  const { value: v, unit } = inUnit(exalted, rates)
  return `${num(v, v >= 100 ? 0 : v >= 10 ? 1 : v >= 1 ? 2 : 3)} ${unit}`
}

/** Valor curto para caber no espaço de um item: "1,59 div", "3,4 caos", "0,4 ex". */
export function stackText(exalted: number, rates: Rates): string {
  const { value: v, unit } = inUnit(exalted, rates)
  if (unit === 'div') {
    const digits = v >= 100 ? 0 : v >= 10 ? 1 : 2
    return `${num(v, digits, digits)} div`
  }
  if (unit === 'caos') return `${num(v, v >= 10 ? 0 : 1)} caos`
  if (v >= 10) return `${num(v, 0)} ex`
  return v < 0.05 ? '< 0,1 ex' : `${num(v, 1, 1)} ex`
}

/** Valor mínimo de um item em dúvida: "2 caos+". */
export const atLeast = (exalted: number, rates: Rates): string => `${stackText(exalted, rates).replace('< ', '')}+`

/** Total de uma aba ou do inventário, com duas casas quando é em Divine. */
export function totalText(exalted: number, rates: Rates): string {
  const { value: v, unit } = inUnit(exalted, rates)
  if (unit !== 'div') return stackText(exalted, rates)
  const digits = v >= 1000 ? 0 : 2
  return `${num(v, digits, digits)} div`
}

/** Preço nas telas do jogo e do trade: Exalted sempre inteiro (não existe 0,9 Exalted). */
export function gamePrice(exalted: number, rates: Rates): string {
  const { value, unit } = inUnit(exalted, rates)
  if (unit !== 'ex') return `${num(value, value >= 10 ? 0 : 1)} ${unit}`
  return exalted < 0.95 ? '< 1 ex' : `${num(value, 0)} ex`
}

/**
 * Preço inteiro para anunciar. A moeda só sobe a partir de 2 unidades: anunciar 1,4 Divine
 * como "1 div" perderia quase um terço do valor, então ele sai como "35 caos".
 * Quando a moeda é outra que a da etiqueta, mostra as duas: "35 caos (≈ 1,4 div)".
 */
export function salePrice(exalted: number, rates: Rates): string {
  const { value, unit } = inUnit(exalted, rates, 2)
  const whole = `${num(Math.max(1, Math.round(value)), 0)} ${unit}`
  return inUnit(exalted, rates).unit === unit ? whole : `${whole} (≈ ${gamePrice(exalted, rates)})`
}

/** Lucro com sinal: "+1,5 div", "−3 caos". */
export function signedPrice(exalted: number, rates: Rates): string {
  const { value, unit } = inUnit(exalted, rates)
  return `${value < 0 ? '−' : '+'}${num(Math.abs(value), unit === 'div' ? 2 : 1)} ${unit}`
}
