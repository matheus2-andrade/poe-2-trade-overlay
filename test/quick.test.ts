import { describe, expect, it } from 'vitest'
import { parseItemText } from '../src/shared/itemText'
import { DEFAULT_QUICK, hotkeyFromPress, hotkeyOwner, itemPage, normalizeHotkey, quickActions, sameItemSearch, sanitizeHideKey, sanitizeQuick } from '../src/shared/quick'

const letters = { priceKey: 'D', mapKey: 'M' }
const item = (text: string): any => parseItemText(text)!

describe('atalhos do jogador', () => {
  it('aceita só teclas que não digitam nada no jogo', () => {
    expect(['f5', 'Alt + ctrl + h', 'Shift+F2', 'Alt+1'].map((k) => normalizeHotkey(k))).toEqual(['F5', 'Ctrl+Alt+H', 'Shift+F2', 'Alt+1'])
    expect(['H', 'Shift+H', 'Enter', 'Ctrl+Enter', 'F13', 'Meta+H', ''].map((k) => normalizeHotkey(k))).toEqual(Array(7).fill(null))
    expect(hotkeyFromPress({ code: 'Digit3', ctrlKey: true, shiftKey: false, altKey: false })).toBe('Ctrl+3')
    expect(hotkeyFromPress({ code: 'Numpad3', ctrlKey: true, shiftKey: false, altKey: false })).toBeNull()
  })

  it('diz quem já usa o atalho', () => {
    expect(hotkeyOwner('Ctrl+Alt+D', letters)).toBe('os preços')
    expect(hotkeyOwner('Ctrl+F', letters)).toBe('o jogo ou o Windows')
    expect(hotkeyOwner('F5', letters, DEFAULT_QUICK)).toBe('/hideout')
    expect(hotkeyOwner('F6', letters, DEFAULT_QUICK)).toContain('alcance')
    expect(hotkeyOwner('F8', letters, DEFAULT_QUICK)).toBeNull()
  })

  it('esconder os preços aceita uma tecla só, mas não a de outro atalho', () => {
    expect(['w', 'Shift+3', 'space', 'Ctrl+Espaço', 'f8'].map((k) => normalizeHotkey(k, true))).toEqual(['W', 'Shift+3', 'Espaço', 'Ctrl+Espaço', 'F8'])
    expect(hotkeyFromPress({ code: 'Space', ctrlKey: false, shiftKey: false, altKey: false }, true)).toBe('Espaço')
    expect(hotkeyFromPress({ code: 'Space', ctrlKey: false, shiftKey: false, altKey: false })).toBeNull()
    expect(['q', 'Ctrl+D', 'Ctrl+C', 'F5', 'Enter', 7, undefined].map((k) => sanitizeHideKey(k, letters, DEFAULT_QUICK))).toEqual(['Q', '', '', '', '', '', ''])
    expect(hotkeyOwner('F8', { ...letters, hideKey: 'F8' }, DEFAULT_QUICK)).toBe('esconder os preços')
  })

  it('arruma o que vem salvo: sem repetidos, reservados ou quebra de linha', () => {
    const q = sanitizeQuick({ chat: [{ text: '/hideout\n/exit', hotkey: 'f5' }, { text: '/kills', hotkey: 'F5' }, { text: '/deaths', hotkey: 'Ctrl+D' }, null], searches: 'x', item: { same: 'F6' } }, letters)
    expect(q.chat).toEqual([{ text: '/hideout /exit', hotkey: 'F5' }, { text: '/kills', hotkey: '' }, { text: '/deaths', hotkey: '' }])
    expect(q.searches).toEqual([])
    expect(q.item).toEqual({ same: 'F6', poe2db: '', wiki: '' })
    // Quem já usava F6 não perde o atalho quando o anel chega na atualização.
    expect(q.ring).toEqual({ toggle: '', adjust: 'Alt+F6' })
    expect(sanitizeQuick(undefined, letters)).toEqual(DEFAULT_QUICK)
    // A letra dos preços pode mudar depois para uma que um atalho usava.
    expect(sanitizeQuick(DEFAULT_QUICK, { priceKey: 'F', mapKey: 'M' }).item.same).toBe('')
  })

  it('cada atalho tem uma ação só', () => {
    const map = quickActions({ chat: [{ text: '', hotkey: 'F4' }, { text: '/hideout', hotkey: 'F5' }], searches: [{ name: 'a', text: 'b', hotkey: 'F5' }], item: { same: '', poe2db: 'F7', wiki: '' }, ring: { toggle: 'F7', adjust: '' } })
    expect([...map]).toEqual([['F5', { kind: 'chat', text: '/hideout' }], ['F7', { kind: 'item', action: 'poe2db' }]])
  })
})

describe('item sob o mouse', () => {
  const none = (): undefined => undefined
  const ring = item('Classe do Item: Anéis\nRaridade: Raro\nLaço Sombrio\nAnel de Safira\n--------\nNível do Item: 80')
  const boots = item('Item Class: Boots\nRarity: Rare\nX\nY Greaves\n--------\nArmour: 100\nEnergy Shield: 20\n--------\nItem Level: 80')
  const grief = item("Item Class: Quarterstaves\nRarity: Unique\nThe Sentry's Oath\nGothic Quarterstaff\n--------\nItem Level: 80")

  it('procura pelo nome, ou pela base quando o nome é sorteado', () => {
    expect(sameItemSearch(ring)).toBe('"Anel de Safira"')
    expect(sameItemSearch(grief)).toBe('"The Sentry\'s Oath"')
    expect(sameItemSearch(item('Item Class: Rings\nRarity: Magic\nBig Sapphire Ring of X\n--------\nItem Level: 80'))).toBeNull()
  })

  it('abre a página certa', () => {
    expect(itemPage('poe2db', ring, none)).toBe('https://poe2db.tw/pt/Rings#ModifiersCalc')
    expect(itemPage('poe2db', boots, none)).toBe('https://poe2db.tw/pt/Boots_str_int#ModifiersCalc')
    expect(itemPage('poe2db', grief, none)).toBe('https://poe2db.tw/pt/The_Sentrys_Oath')
    expect(itemPage('wiki', grief, none)).toBe("https://www.poe2wiki.net/wiki/The_Sentry's_Oath")
    expect(itemPage('wiki', ring, (n) => (n === 'Anel de Safira' ? 'Sapphire Ring' : undefined))).toBe('https://www.poe2wiki.net/wiki/Sapphire_Ring')
    expect(itemPage('wiki', ring, none)).toBeNull()
  })
})
