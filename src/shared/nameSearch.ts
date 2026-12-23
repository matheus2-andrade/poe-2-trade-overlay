/** Para buscar sem depender de maiúsculas, acentos ou do tipo de apóstrofo. */
export const searchable = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    .toLowerCase()

/**
 * Filtro da busca da tabela: aceita o nome em inglês ou em português.
 * As palavras podem vir em qualquer ordem e pela metade ("runa visao" acha
 * "Runa da Visão"), mas todas precisam estar no mesmo nome.
 */
export function nameFilter(query: string): (name: string, pt?: string) => boolean {
  const words = searchable(query).split(/\s+/).filter(Boolean)
  const has = (name: string): boolean => {
    const s = searchable(name)
    return words.every((w) => s.includes(w))
  }
  return (name, pt) => has(name) || (pt !== undefined && has(pt))
}
