import { contextBridge, ipcRenderer } from 'electron'
import type { OverlayApi, PriceState, Settings } from '../shared/types'

const api: OverlayApi = {
  getState: () => ipcRenderer.invoke('prices:get'),
  refresh: () => ipcRenderer.invoke('prices:refresh'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch: Partial<Settings>) => ipcRenderer.invoke('settings:set', patch),
  onState: (cb) => {
    const listener = (_e: unknown, s: PriceState): void => cb(s)
    ipcRenderer.on('prices:state', listener)
    return () => ipcRenderer.removeListener('prices:state', listener)
  }
}

contextBridge.exposeInMainWorld('overlay', api)
