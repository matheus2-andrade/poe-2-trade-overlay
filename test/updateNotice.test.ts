import { expect, it } from 'vitest'
import { UpdateNotice, type NoticeMoment } from '../src/shared/updateNotice'

const at = (m: Partial<NoticeMoment> = {}): NoticeMoment => ({ playing: false, inApp: false, snoozed: false, ...m })

it('durante o jogo não avisa; ao sair dele, avisa uma vez só', () => {
  const n = new UpdateNotice()
  for (let i = 0; i < 100; i++) expect(n.look('1.0.0', at({ playing: true }))).toBe(false)
  expect([1, 2, 3, 4].map(() => n.look('1.0.0', at()))).toEqual([false, true, false, false])
})

it('quem só foi e voltou para o jogo não recebe o aviso', () => {
  const n = new UpdateNotice()
  for (let i = 0; i < 10; i++) {
    expect(n.look('1.0.0', at())).toBe(false)
    expect(n.look('1.0.0', at({ playing: true }))).toBe(false)
  }
})

it('com a janela do app na frente, as novidades aparecem nela, sem aviso do Windows depois', () => {
  const n = new UpdateNotice()
  expect(n.look('1.0.0', at({ inApp: true }))).toBe(false)
  expect([1, 2, 3].map(() => n.look('1.0.0', at()))).toEqual([false, false, false])
})

it('adiado, volta a avisar quando o prazo acaba', () => {
  const n = new UpdateNotice()
  n.look('1.0.0', at())
  expect(n.look('1.0.0', at())).toBe(true)
  expect([1, 2, 3].map(() => n.look('1.0.0', at({ snoozed: true })))).toEqual([false, false, false])
  expect([1, 2, 3].map(() => n.look('1.0.0', at()))).toEqual([false, true, false])
})
