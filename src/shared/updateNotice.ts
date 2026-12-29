/** De quanto em quanto tempo o app procura versão nova. O Chrome espera 5 horas; aqui, menos, para caber numa tarde de jogo. */
export const CHECK_EVERY_MS = 3 * 60 * 60_000
/** Com uma versão pronta, de quanto em quanto tempo o app vê se o jogador saiu do jogo. Só lê o título da janela da frente. */
export const LOOK_EVERY_MS = 15_000
/** Olhadas seguidas fora do jogo antes de avisar: quem só foi e voltou não é interrompido. */
export const LOOKS_AWAY = 2

export interface NoticeMoment {
  /** O jogo, ou a janela de preço do app aberta sobre ele, está na frente. */
  playing: boolean
  /** A janela do app está na frente: ela mesma mostra as novidades. */
  inApp: boolean
  snoozed: boolean
}

/** Decide quando mostrar o aviso do Windows: uma vez por versão, e de novo só depois de adiado. */
export class UpdateNotice {
  private told = ''
  private away = 0

  /** Chamado a cada olhada enquanto há uma versão pronta. Devolve se é hora de avisar. */
  look(version: string, m: NoticeMoment): boolean {
    if (m.snoozed) {
      this.told = ''
      this.away = 0
      return false
    }
    if (this.told === version) return false
    if (m.inApp) {
      this.told = version
      return false
    }
    this.away = m.playing ? 0 : this.away + 1
    if (this.away < LOOKS_AWAY) return false
    this.told = version
    return true
  }
}
