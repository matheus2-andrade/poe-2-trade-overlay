export const fmtDate = (iso: string | null | undefined): string =>
  iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '—'

/** Só a hora quando é hoje; senão, a data junto. */
export function fmtWhen(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toDateString() === new Date().toDateString() ? d.toLocaleTimeString('pt-BR', { timeStyle: 'short' }) : fmtDate(iso)
}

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

/** Uma casa depois da vírgula: "2,4". */
export const decimal = (v: number): string => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

/** Número para um campo de texto: "2,5". */
export const comma = (v: number): string => String(v).replace('.', ',')
