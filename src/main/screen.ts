import { BrowserWindow, desktopCapturer, nativeImage, screen, type NativeImage, type Rectangle } from 'electron'
import { join } from 'node:path'
import { cropName, findChoiceNames } from '../shared/choiceRows'
import { binarize, type Box } from '../shared/screenMatch'
import type { Img } from '../shared/stashTab'
import type { ScreenOverlayData } from '../shared/types'

/** Área lida em volta do mouse (em pixels da tela, antes da escala do Windows). */
const REGION = { width: 1100, height: 900 }

export interface Capture {
  /** Recorte em volta do mouse, para o OCR das telas de escolha. */
  crop: NativeImage
  /** A tela inteira, para achar a aba de moedas, e onde ela começa (DIP). */
  full: NativeImage
  origin: { x: number; y: number }
  /** Onde estava o mouse (DIP). */
  cursor: { x: number; y: number }
  /** Retângulo capturado, em coordenadas da tela (DIP). */
  region: Rectangle
  /** Pixels da imagem por DIP (escala do Windows). */
  scale: number
}

/** Preto e branco por contraste local, que separa o texto do painel do cenário do jogo. */
export function prepareForOcr(img: NativeImage): Buffer {
  const { width, height } = img.getSize()
  const bw = binarize(new Uint8Array(img.toBitmap()), 'bgra', width, height)
  return nativeImage.createFromBitmap(Buffer.from(bw), { width, height }).toPNG()
}

/** Os nomes da tela de combinações da Expedição, um recorte para cada; vazio nas outras telas. */
export function choiceNames(img: Img, scale: number): { png: Buffer; bbox: Box }[] {
  return findChoiceNames(img, scale).map((bbox) => {
    const { data, width, height } = cropName(img, bbox, scale)
    return { png: nativeImage.createFromBitmap(Buffer.from(data), { width, height }).toPNG(), bbox }
  })
}

export function toImg(img: NativeImage): Img {
  return { data: new Uint8Array(img.toBitmap()), ...img.getSize(), order: 'bgra' }
}

/** Um único print da tela onde está o mouse, recortado em volta dele. */
export async function captureAroundCursor(): Promise<Capture | null> {
  const cursor = screen.getCursorScreenPoint()
  const display = screen.getDisplayNearestPoint(cursor)
  const scale = display.scaleFactor
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: { width: Math.round(display.size.width * scale), height: Math.round(display.size.height * scale) }
  })
  const source = sources.find((s) => s.display_id === String(display.id)) ?? sources[0]
  if (!source || source.thumbnail.isEmpty()) return null

  const b = display.bounds
  const w = Math.min(REGION.width, b.width)
  const h = Math.min(REGION.height, b.height)
  const x = Math.min(Math.max(cursor.x - w / 2, b.x), b.x + b.width - w)
  const y = Math.min(Math.max(cursor.y - h / 2, b.y), b.y + b.height - h)
  const region = { x: Math.round(x), y: Math.round(y), width: Math.round(w), height: Math.round(h) }

  // A miniatura pode vir num tamanho um pouco diferente do pedido: usa a proporção real.
  const thumb = source.thumbnail.getSize()
  const sx = thumb.width / b.width
  const sy = thumb.height / b.height
  const crop = source.thumbnail.crop({
    x: Math.round((region.x - b.x) * sx),
    y: Math.round((region.y - b.y) * sy),
    width: Math.round(region.width * sx),
    height: Math.round(region.height * sy)
  })
  return { crop, full: source.thumbnail, origin: { x: b.x, y: b.y }, cursor, region, scale: sx }
}

/** Janela transparente do tamanho da tela, que só desenha as etiquetas de preço. */
export class ScreenOverlay {
  private win: BrowserWindow | null = null
  private ready: Promise<void> | null = null
  private hideTimer: NodeJS.Timeout | null = null

  private create(): Promise<void> {
    this.win = new BrowserWindow({
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      focusable: false,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      hasShadow: false,
      webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: false, contextIsolation: true }
    })
    this.win.setAlwaysOnTop(true, 'screen-saver')
    this.win.setIgnoreMouseEvents(true)
    this.win.on('closed', () => {
      this.win = null
      this.ready = null
    })
    const url = process.env['ELECTRON_RENDERER_URL']
    const load = url
      ? this.win.loadURL(`${url}#screen`)
      : this.win.loadFile(join(__dirname, '../renderer/index.html'), { hash: 'screen' })
    return load.then(() => undefined)
  }

  /** Mostra as etiquetas na tela onde está o mouse; as posições vêm em coordenadas da tela. */
  async show(data: ScreenOverlayData, seconds: number): Promise<void> {
    if (!this.win) this.ready = this.create()
    await this.ready
    const win = this.win!
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
    const b = display.bounds
    win.setBounds(b)
    // O desenho usa coordenadas da própria janela.
    win.webContents.send('screen:show', {
      ...data,
      region: data.region && { ...data.region, x: data.region.x - b.x, y: data.region.y - b.y },
      labels: data.labels.map((l) => ({ ...l, x: l.x - b.x, y: l.y - b.y })),
      views: data.views?.map((v) => ({
        summary: v.summary && { ...v.summary, area: { ...v.summary.area, x: v.summary.area.x - b.x, y: v.summary.area.y - b.y } },
        stacks: v.stacks.map((s) => ({ ...s, x: s.x - b.x, y: s.y - b.y }))
      }))
    })
    win.showInactive()
    if (this.hideTimer) clearTimeout(this.hideTimer)
    this.hideTimer = setTimeout(() => this.hide(), seconds * 1000)
  }

  get visible(): boolean {
    return this.win?.isVisible() ?? false
  }

  /** Imagem do que está desenhado (para o autoteste). */
  snapshot(): Promise<NativeImage> {
    return this.win!.webContents.capturePage()
  }

  hide(): void {
    if (this.hideTimer) clearTimeout(this.hideTimer)
    this.hideTimer = null
    this.win?.hide()
  }
}
