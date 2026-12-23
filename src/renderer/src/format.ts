export const fmtDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

/** Só a hora quando é hoje; senão, a data junto. */
export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('pt-BR', { timeStyle: 'short' }) : fmtDate(iso)
}

/** Para buscar sem depender de maiúsculas, acentos ou do tipo de apóstrofo. */
export const searchable = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/’/g, "'")
    .toLowerCase()

const CATEGORIES: Record<string, string> = {
  Currency: 'Moedas',
  Fragments: 'Fragmentos',
  Abyss: 'Abismo',
  UncutGems: 'Gemas brutas',
  LineageSupportGems: 'Gemas de linhagem',
  Essences: 'Essências',
  SoulCores: 'Núcleos de alma',
  Idols: 'Ídolos',
  Runes: 'Runas',
  Expedition: 'Expedição',
  Delirium: 'Delírio',
  Breach: 'Fenda',
  UniqueWeapons: 'Únicos: armas',
  UniqueArmours: 'Únicos: armaduras',
  UniqueAccessories: 'Únicos: acessórios',
  UniqueFlasks: 'Únicos: frascos',
  UniqueCharms: 'Únicos: amuletos de cinto',
  UniqueJewels: 'Únicos: joias',
  UniqueSanctumRelics: 'Únicos: relíquias',
  UniqueTablets: 'Únicos: tabuletas',
  PrecursorTablets: 'Tabuletas precursoras'
}

/** Nome da categoria do poe.ninja em português; as que não têm tradução ficam como vieram. */
export const categoryName = (id: string): string => CATEGORIES[id] ?? id
