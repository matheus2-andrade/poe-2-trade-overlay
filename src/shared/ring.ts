/* Anéis que mostram no chão o alcance de habilidades centradas no personagem. Só um desenho por cima da tela: nada é lido do jogo, por isso o tamanho
 * depende do raio informado e de um ajuste feito uma vez, sobre um print, com o círculo de Presença que o próprio jogo mostra. */

export interface RingSkill {
  name: string
  /** Raio da habilidade, em metros (2,4 no Radiance sem qualidade). */
  radius: number
  /** Soma dos aumentos de área, em %. */
  increased: number
  color: string
  /** Aparece quando o jogador liga os anéis. */
  on: boolean
}

/** O ajuste do tamanho é da câmera, não da habilidade: vale para todos os anéis. */
export interface RingSettings {
  skills: RingSkill[]
  /** Pés do personagem, em fração da tela. */
  x: number
  y: number
  /** Quanto 1 metro ocupa de lado a lado, em fração da altura da tela. */
  metre: number
  /** Achatamento do chão visto pela câmera (1 = visto de cima). */
  flat: number
  /** Raio do círculo do jogo usado no ajuste, em metros. */
  reference: number
  /** O jogador já ajustou o tamanho; antes disso ele é um palpite. */
  calibrated: boolean
}

/* x, y e flat foram medidos em prints 1920×1080 do refúgio (as juntas do piso de pedra são quadradas).
 * metre é palpite: nenhum print tinha um tamanho conhecido. */
export const DEFAULT_RING: RingSettings = {
  skills: [{ name: 'Radiance', radius: 2.4, increased: 0, color: '#7fe3ff', on: true }],
  x: 0.5,
  y: 0.43,
  metre: 0.1,
  flat: 0.72,
  reference: 4,
  calibrated: false
}

/** Distância dos pés ao horizonte, em alturas de tela, medida nos mesmos prints: é o que deixa a frente do anel maior que o fundo. */
const HORIZON = 1.7

export type RingShape = Pick<RingSettings, 'x' | 'y' | 'metre' | 'flat'>
export interface Point {
  x: number
  y: number
}
export interface Size {
  width: number
  height: number
}

/** Aumento de área não é aumento de raio: 40% a mais de área dão 18% a mais de raio. */
export const ringMetres = (r: Pick<RingSkill, 'radius' | 'increased'>): number => r.radius * Math.sqrt(1 + r.increased / 100)

/** Ponto da tela para um lugar do chão, em metros a partir dos pés (para a direita e para perto da câmera). */
export function groundPoint(s: RingShape, screen: Size, right: number, near: number): Point {
  const depth = 1 - (near * s.metre * s.flat) / HORIZON
  return {
    x: s.x * screen.width + (right * s.metre * screen.height) / depth,
    y: s.y * screen.height + (near * s.metre * s.flat * screen.height) / depth
  }
}

/** Contorno de um círculo do chão, para o "d" de um <path>. */
export function ringPath(s: RingShape, screen: Size, metres: number): string {
  const steps = 120
  const points = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * 2 * Math.PI
    const p = groundPoint(s, screen, metres * Math.cos(a), metres * Math.sin(a))
    return `${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  })
  return `M${points.join('L')}Z`
}

export type RingHandle = 'move' | 'size' | 'flat'

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v))
const METRE = [0.02, 0.4] as const
const FLAT = [0.3, 1] as const

/** Onde fica cada alça: nos pés, na ponta direita e na frente do círculo. */
export function handlePoint(s: RingShape, screen: Size, metres: number, handle: RingHandle): Point {
  return groundPoint(s, screen, handle === 'size' ? metres : 0, handle === 'flat' ? metres : 0)
}

/** O anel depois de levar uma alça até o ponto. */
export function dragHandle(s: RingShape, screen: Size, metres: number, handle: RingHandle, to: Point): RingShape {
  const shape = { x: s.x, y: s.y, metre: s.metre, flat: s.flat }
  if (handle === 'move') return { ...shape, x: clamp(to.x / screen.width, 0, 1), y: clamp(to.y / screen.height, 0, 1) }
  if (handle === 'size') return { ...shape, metre: clamp((to.x - s.x * screen.width) / screen.height / metres, ...METRE) }
  const down = Math.max(0, to.y / screen.height - s.y)
  return { ...shape, flat: clamp(down / (1 + down / HORIZON) / (s.metre * metres), ...FLAT) }
}

export const resize = (s: RingShape, factor: number): RingShape => ({ x: s.x, y: s.y, flat: s.flat, metre: clamp(s.metre * factor, ...METRE) })

export const MAX_SKILLS = 8
const COLORS = ['#7fe3ff', '#ffb35c', '#c59bff', '#8be28b', '#ff8fa3', '#f4f4f4', '#ffe45c', '#5c9bff']

/** Linha nova, com uma cor que ainda não está em uso. */
export function newSkill(skills: RingSkill[]): RingSkill {
  return { name: '', radius: 3, increased: 0, color: COLORS.find((c) => !skills.some((s) => s.color === c)) ?? COLORS[0], on: true }
}

type Loose = Record<string, unknown>
const loose = (value: unknown): Loose => (value && typeof value === 'object' ? (value as Loose) : {})
const number = (n: unknown, min: number, max: number, fallback: number): number =>
  typeof n === 'number' && Number.isFinite(n) ? clamp(n, min, max) : fallback

function sanitizeSkill(value: unknown): RingSkill {
  const v = loose(value)
  const [base] = DEFAULT_RING.skills
  return {
    name: typeof v.name === 'string' ? v.name.trim().slice(0, 40) : '',
    radius: number(v.radius, 0.5, 20, base.radius),
    increased: number(v.increased, -90, 1000, base.increased),
    color: typeof v.color === 'string' && /^#[0-9a-f]{6}$/i.test(v.color) ? v.color : base.color,
    on: v.on !== false
  }
}

/** Arruma o que veio do arquivo ou da tela. */
export function sanitizeRing(value: unknown): RingSettings {
  const v = loose(value)
  const num = (key: 'x' | 'y' | 'metre' | 'flat' | 'reference', min: number, max: number): number => number(v[key], min, max, DEFAULT_RING[key])
  return {
    // Até a v0.26 o anel era só do Radiance, com o raio e a cor soltos.
    skills: Array.isArray(v.skills) ? v.skills.slice(0, MAX_SKILLS).map(sanitizeSkill) : [sanitizeSkill({ ...v, name: 'Radiance', on: true })],
    x: num('x', 0, 1),
    y: num('y', 0, 1),
    metre: num('metre', ...METRE),
    flat: num('flat', ...FLAT),
    reference: num('reference', 0.5, 20),
    calibrated: v.calibrated === true
  }
}

/** O que a janela do anel desenha. */
export interface RingView {
  ring: RingSettings
  /** Atalho que abre o ajuste, para o aviso de tamanho ainda não ajustado. */
  adjustKey: string
  /** Print congelado: presente só durante o ajuste. */
  shot?: string
}
