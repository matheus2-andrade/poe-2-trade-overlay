import { contextBridge, ipcRenderer } from 'electron'
import type { AdjustData } from '../shared/adjust'
import type { FilterState } from '../shared/lootFilter'
import type { MapLog } from '../shared/mapSession'
import type { RingView } from '../shared/ring'
import type { OverlayApi, PopupData, PriceState, ScreenOverlayData, Settings, TabId, UpdateState } from '../shared/types'

function listen<T>(channel: string, cb: (v: T) => void): () => void {
  const listener = (_e: unknown, v: T): void => cb(v)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

const api: OverlayApi = {
  onOpenTab: (cb) => listen<TabId>('window:tab', cb),
  getMaps: () => ipcRenderer.invoke('maps:get'),
  changeMaps: (action) => ipcRenderer.invoke('maps:change', action),
  onMaps: (cb) => listen<MapLog>('maps:state', cb),
  getState: () => ipcRenderer.invoke('prices:get'),
  refresh: () => ipcRenderer.invoke('prices:refresh'),
  getNames: () => ipcRenderer.invoke('names:get'),
  onNames: (cb) => listen<Record<string, string>>('names:state', cb),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch: Partial<Settings>) => ipcRenderer.invoke('settings:set', patch),
  onState: (cb) => listen<PriceState>('prices:state', cb),
  version: () => ipcRenderer.invoke('app:version'),
  checkUpdates: () => ipcRenderer.invoke('update:check'),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  getUpdateState: () => ipcRenderer.invoke('update:get'),
  onUpdate: (cb) => listen<UpdateState>('update:state', cb),
  onAdjust: (cb) => listen<AdjustData>('adjust:show', cb),
  startAdjusted: (id) => ipcRenderer.invoke('adjust:start', id),
  searchAdjusted: (search) => ipcRenderer.invoke('adjust:search', search),
  searchUpgrade: (search) => ipcRenderer.invoke('adjust:upgrade', search),
  openAdjustSite: (mode) => ipcRenderer.invoke('adjust:site', mode),
  closeAdjust: () => ipcRenderer.invoke('adjust:close'),
  getFilter: () => ipcRenderer.invoke('filter:get'),
  createFilter: () => ipcRenderer.invoke('filter:create'),
  openFilterFolder: () => ipcRenderer.invoke('filter:folder'),
  onFilter: (cb) => listen<FilterState>('filter:state', cb),
  onPopup: (cb) => listen<PopupData>('popup:show', cb),
  onRing: (cb) => listen<RingView>('ring:show', cb),
  endRing: (ring) => ipcRenderer.invoke('ring:end', ring),
  onSettings: (cb) => listen<Settings>('settings:state', cb),
  onScreen: (cb) => listen<ScreenOverlayData>('screen:show', cb)
}

contextBridge.exposeInMainWorld('overlay', api)
