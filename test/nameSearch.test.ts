import { describe, expect, it } from 'vitest'
import { nameFilter } from '../src/shared/nameSearch'
import { normKey, portugueseNames } from '../src/shared/tradeData'

describe('busca da tabela', () => {
  const finds = (q: string, en: string, pt?: string): boolean => nameFilter(q)(en, pt)

  it('acha pelo nome em português ou em inglês', () => {
    expect(finds('orbe divino', 'Divine Orb', 'Orbe Divino')).toBe(true)
    expect(finds('divine', 'Divine Orb', 'Orbe Divino')).toBe(true)
    expect(finds('orbe exaltado', 'Divine Orb', 'Orbe Divino')).toBe(false)
  })
  it('ignora acentos, maiúsculas, ordem das palavras e palavras pela metade', () => {
    expect(finds('VISAO runa', 'Vision Rune', 'Runa da Visão')).toBe(true)
    expect(finds('  run vis ', 'Vision Rune', 'Runa da Visão')).toBe(true)
  })
  it('não mistura palavras dos dois idiomas', () => {
    expect(finds('orbe divine', 'Divine Orb', 'Orbe Divino')).toBe(false)
  })
  it('sem o nome em português, continua achando em inglês', () => {
    expect(finds('divine orb', 'Divine Orb')).toBe(true)
    expect(finds('orbe divino', 'Divine Orb')).toBe(false)
  })
  it('busca vazia mostra tudo', () => expect(finds('  ', 'Divine Orb')).toBe(true))
  it('guarda o nome em português com a grafia original', () => {
    const names = portugueseNames([{ pt: 'Orbe Divino', en: 'Divine Orb' }])
    expect(names[normKey('Divine Orb')]).toBe('Orbe Divino')
  })
})
