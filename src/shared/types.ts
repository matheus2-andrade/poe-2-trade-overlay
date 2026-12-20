/** Um item com preço, já normalizado a partir das respostas do poe.ninja. */
export interface PriceEntry {
  /** Id estável do poe.ninja (ex.: "divine", "the-adorned"). */
  id: string
  name: string
  /** Categoria do poe.ninja (ex.: "Currency", "Runes", "UniqueWeapons"). */
  category: string
  /** URL do ícone (base para o reconhecimento de imagem da fase 3). */
  icon?: string
  /** Valor de 1 unidade em Exalted Orbs. */
  exalted: number
  /** Valor de 1 unidade em Divine Orbs. */
  divine: number
  /** Quantidade de anúncios ou volume, quando o poe.ninja informa. */
  volume?: number
  /** Para únicos: variação (ex.: número de links) quando existir. */
  variant?: string
}

export interface League {
  id: string
  name: string
}

/** O "JSON único" do plano: tudo que o overlay precisa para precificar. */
export interface PriceSnapshot {
  version: 1
  league: League
  fetchedAt: string
  /** Quantos Exalted vale 1 Divine nesta coleta. */
  divineInExalted: number
  items: PriceEntry[]
  /** Categorias que falharam nesta coleta (o resto continua valendo). */
  failedCategories: string[]
}

export interface Settings {
  /** "auto" usa a liga atual (primeira da lista do poe.ninja). */
  league: string
  /** Minutos entre atualizações automáticas (mínimo 30). */
  refreshMinutes: number
  /** Contato opcional enviado no User-Agent, como o poe.ninja pede. */
  contact: string
}

export type PriceStatus =
  | { state: 'idle' }
  | { state: 'updating'; done: number; total: number }
  | { state: 'error'; message: string; at: string }

export interface PriceState {
  snapshot: PriceSnapshot | null
  status: PriceStatus
  /** Ligas disponíveis na última consulta. */
  leagues: League[]
  /** true quando o snapshot veio do disco e a internet falhou. */
  offline: boolean
  nextRefreshAt: string | null
}

export interface OverlayApi {
  getState(): Promise<PriceState>
  refresh(): Promise<PriceState>
  getSettings(): Promise<Settings>
  setSettings(patch: Partial<Settings>): Promise<Settings>
  onState(cb: (state: PriceState) => void): () => void
}
