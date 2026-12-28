import { describe, expect, it } from 'vitest'
import { DEFAULT_RING, dragHandle, groundPoint, handlePoint, newSkill, ringMetres, ringPath, sanitizeRing } from '../src/shared/ring'

const screen = { width: 1920, height: 1080 }

describe('anéis de alcance', () => {
  it('aumento de área vale pela raiz no raio', () => {
    expect(ringMetres({ radius: 2.4, increased: 0 })).toBe(2.4)
    expect(ringMetres({ radius: 2.4, increased: 44 })).toBeCloseTo(2.88)
    expect(ringMetres({ radius: 2.4, increased: -19 })).toBeCloseTo(2.16)
  })

  it('a frente do anel fica maior que o fundo, como a câmera mostra', () => {
    const feet = groundPoint(DEFAULT_RING, screen, 0, 0)
    const front = groundPoint(DEFAULT_RING, screen, 0, 4).y - feet.y
    const back = feet.y - groundPoint(DEFAULT_RING, screen, 0, -4).y
    expect(feet).toEqual({ x: 960, y: 0.43 * 1080 })
    expect(front).toBeGreaterThan(back)
    expect(front).toBeLessThan(groundPoint(DEFAULT_RING, screen, 4, 0).x - feet.x)
    expect(ringPath(DEFAULT_RING, screen, 4)).toMatch(/^M1392\.0 464\.4L.*Z$/)
  })

  it('a alça fica onde o mouse a soltou', () => {
    for (const [handle, to] of [['move', { x: 900, y: 500 }], ['size', { x: 1300, y: 464.4 }], ['flat', { x: 960, y: 800 }]] as const) {
      const p = handlePoint(dragHandle(DEFAULT_RING, screen, 4, handle, to), screen, 4, handle)
      expect(p.x).toBeCloseTo(to.x)
      expect(p.y).toBeCloseTo(to.y)
    }
    // Do outro lado dos pés o tamanho não fica negativo.
    expect(dragHandle(DEFAULT_RING, screen, 4, 'size', { x: 100, y: 0 }).metre).toBe(0.02)
  })

  it('arruma o que vem salvo', () => {
    expect(sanitizeRing(undefined)).toEqual(DEFAULT_RING)
    expect(sanitizeRing({ skills: [{ name: 'Radiance', radius: 'x', increased: NaN, color: 'red' }], x: 5, calibrated: 1 })).toEqual({ ...DEFAULT_RING, x: 1 })
    expect(sanitizeRing({ ...DEFAULT_RING, skills: [], calibrated: true })).toEqual({ ...DEFAULT_RING, skills: [], calibrated: true })
  })

  it('mantém o Radiance e o ajuste salvos quando o anel era só dele', () => {
    const { skills: _, ...camera } = DEFAULT_RING
    const old = { ...camera, radius: 2.8, increased: 40, color: '#ff0000', metre: 0.12, calibrated: true }
    expect(sanitizeRing(old)).toEqual({
      ...DEFAULT_RING,
      metre: 0.12,
      calibrated: true,
      skills: [{ name: 'Radiance', radius: 2.8, increased: 40, color: '#ff0000', on: true }]
    })
  })

  it('habilidade nova vem com cor livre', () => {
    expect(newSkill(DEFAULT_RING.skills).color).not.toBe(DEFAULT_RING.skills[0].color)
  })
})
