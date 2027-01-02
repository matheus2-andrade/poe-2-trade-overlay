import { describe, expect, it } from 'vitest'
import { DEFAULT_QUICK } from '../src/shared/quick'
import { commandGroups } from '../src/shared/commands'

describe('lista de comandos', () => {
  it('usa as letras configuradas em todos os textos', () => {
    const groups = commandGroups({ priceKey: 'P', mapKey: 'K', hideKey: '', quick: DEFAULT_QUICK })
    const keys = groups.flatMap((g) => g.commands.flatMap((c) => (c.keys ? [c.keys.join('+')] : [])))
    expect(keys).toEqual(['Ctrl+P', 'Ctrl+P', 'Ctrl+Alt+P', 'Ctrl+Shift+P', 'Ctrl+Shift+K', 'Esc', 'F5', 'Ctrl+Alt+F', 'Ctrl+Alt+B', 'F6', 'Alt+F6'])
    const withHide = commandGroups({ priceKey: 'P', mapKey: 'K', hideKey: 'Ctrl+H', quick: DEFAULT_QUICK })
    expect(withHide[0].commands.at(-1)?.keys).toEqual(['Ctrl', 'H'])
    expect(JSON.stringify(groups)).toContain('Ctrl+Shift+P')
    expect(JSON.stringify(groups)).not.toMatch(/Ctrl\+((Shift|Alt)\+)?[DM]\b/)
  })
})
