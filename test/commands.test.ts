import { describe, expect, it } from 'vitest'
import { commandGroups } from '../src/shared/commands'

describe('lista de comandos', () => {
  it('usa as letras configuradas em todos os textos', () => {
    const groups = commandGroups({ priceKey: 'G', mapKey: 'K' })
    const keys = groups.flatMap((g) => g.commands.flatMap((c) => (c.keys ? [c.keys.join('+')] : [])))
    expect(keys).toEqual(['Ctrl+G', 'Ctrl+Alt+G', 'Ctrl+Shift+G', 'Ctrl+Shift+K', 'Esc'])
    expect(JSON.stringify(groups)).toContain('Ctrl+Shift+G')
    expect(JSON.stringify(groups)).not.toMatch(/Ctrl\+((Shift|Alt)\+)?[DM]\b/)
  })
})
