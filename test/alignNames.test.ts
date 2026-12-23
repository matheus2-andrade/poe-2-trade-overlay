import { describe, expect, it } from 'vitest'
import { alignNames } from '../src/shared/alignNames'

/* Trecho real das gemas do site de trade: "Imminent Doom" sumiu da lista em português. */
const en = ['Ignite I', 'Ignite II', 'Impending Doom', 'Imminent Doom', 'Inexorable Critical', 'Infernal Legion I', 'Infernal Legion III', "Viridi's Lead", 'Lockdown', "Uhtred's Omen"]
const pt = ['Incêndio I', 'Incêndio II', 'Destruição Iminente', 'Crítico Inexorável', 'Legião Infernal I', 'Legião Infernal III', 'Liderança de Viridi', 'Confinamento', 'Presságio de Uhtred']
const paired = (e: string[], p: string[]): Record<string, string | null> =>
  Object.fromEntries(alignNames(e, p).map((n, i) => [p[i], n === null ? null : e[n]]))

describe('alinhamento dos nomes em português', () => {
  it('acha os pares depois de um nome que falta', () => {
    const r = paired(en, pt)
    expect(r['Incêndio II']).toBe('Ignite II')
    expect(r['Liderança de Viridi']).toBe("Viridi's Lead")
    expect(r['Confinamento']).toBe('Lockdown')
    expect(r['Presságio de Uhtred']).toBe("Uhtred's Omen")
  })
  it('não chuta quando não dá para saber onde está o buraco', () => {
    const r = paired(en, pt)
    expect(r['Destruição Iminente']).toBeNull()
    expect(r['Crítico Inexorável']).toBeNull()
  })
  it('listas do mesmo tamanho seguem a ordem; listas estranhas ficam sem par', () => {
    expect(alignNames(['A', 'B'], ['C', 'D'])).toEqual([0, 1])
    expect(alignNames(['A'], ['C', 'D'])).toEqual([null, null])
  })
})
